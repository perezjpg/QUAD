'use strict';

const { corpus } = require('../core/store');
const { pick } = require('../core/util');

/**
 * A Markov chain over what the server has actually said.
 *
 * Each word is chosen from the words that really followed the previous two, so
 * the output is novel but locally coherent — "random combinations that still
 * make sense". Order 2 with an order-1 fallback: order 1 alone is word salad,
 * order 3 mostly regurgitates whole sentences verbatim.
 */

/** Per guild. Old lines fall off the front once this is exceeded. */
const MAX_LINES = 5000;
/** Below this the chain has too little to splice and just parrots. */
const MIN_LINES = 10;
/** Messages shorter than this teach the chain nothing useful. */
const MIN_WORDS = 4;
const MAX_OUTPUT_WORDS = 40;
/** Writing 5000 lines on every message would be wasteful; batch instead. */
const PERSIST_EVERY = 25;

/** NUL cannot appear in message text, so two-word keys can never collide. */
const SEPARATOR = '\u0000';
const END = null;

/** guildId → [{ a: authorId, t: text }] */
const memory = new Map();
/** guildId → messages added since the last write */
const dirty = new Map();
/** guildId → { size, built } so a chain is not rebuilt for every mention */
const chains = new Map();

/**
 * Strip anything that must never come back out of the bot's mouth.
 * Mentions are removed on the way in, so the corpus is ping-free by
 * construction rather than relying on the reply to suppress them.
 */
function sanitize(content) {
  return content
    .replace(/<@[!&]?\d+>/g, '')
    .replace(/<#\d+>/g, '')
    .replace(/@(everyone|here)/g, '')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/```[\s\S]*?```/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

const words = (text) => text.split(' ').filter(Boolean);

/**
 * Words too common to be worth latching onto — starting from "the" tells you
 * nothing about what someone was talking about.
 */
const STOPWORDS = new Set([
  'the', 'a', 'an', 'and', 'or', 'but', 'if', 'is', 'am', 'are', 'was', 'were',
  'be', 'been', 'to', 'of', 'in', 'on', 'at', 'it', 'its', 'this', 'that',
  'i', 'you', 'he', 'she', 'we', 'they', 'me', 'my', 'your', 'do', 'does',
  'did', 'so', 'no', 'not', 'for', 'with', 'as', 'by', 'from', 'can', 'will',
  'el', 'la', 'los', 'las', 'un', 'una', 'de', 'del', 'y', 'o', 'que', 'es',
  'en', 'por', 'para', 'con', 'se', 'lo', 'al', 'su', 'sus', 'no', 'si',
]);

/** Content words worth trying to answer on, longest first. */
function keywords(text) {
  return words(sanitize(text).toLowerCase())
    .filter((w) => w.length > 2 && !STOPWORDS.has(w))
    .sort((a, b) => b.length - a.length);
}

function load(guildId) {
  if (memory.has(guildId)) return memory.get(guildId);
  const stored = corpus.get(guildId).lines ?? [];
  memory.set(guildId, stored);
  return stored;
}

function persist(guildId) {
  corpus.replace(guildId, { lines: memory.get(guildId) ?? [] });
  dirty.set(guildId, 0);
}

/** Flush every guild — called on shutdown so nothing recent is lost. */
function flush() {
  for (const guildId of memory.keys()) persist(guildId);
}

/**
 * Learn from a message. Returns false when the message was not worth keeping,
 * which is most of them.
 */
function remember(guildId, authorId, content) {
  const text = sanitize(content);
  if (words(text).length < MIN_WORDS) return false;
  if (!/[a-zA-ZÀ-ɏ]/.test(text)) return false;

  const lines = load(guildId);
  lines.push({ a: authorId, t: text });
  if (lines.length > MAX_LINES) lines.splice(0, lines.length - MAX_LINES);

  const pending = (dirty.get(guildId) ?? 0) + 1;
  if (pending >= PERSIST_EVERY) persist(guildId);
  else dirty.set(guildId, pending);

  // Any new line invalidates the cached chain.
  chains.delete(guildId);
  return true;
}

function buildChain(lines) {
  const starts = [];
  const pairs = new Map();
  const singles = new Map();
  /** lowercased word -> start pairs containing it, for seeded replies */
  const byWord = new Map();

  const push = (map, key, value) => {
    const list = map.get(key);
    if (list) list.push(value);
    else map.set(key, [value]);
  };

  for (const { t } of lines) {
    const w = words(t);
    if (w.length < MIN_WORDS) continue;

    starts.push([w[0], w[1]]);

    // Any adjacent pair is a legitimate entry point when answering someone.
    for (let i = 0; i < w.length - 1; i += 1) {
      const entry = [w[i], w[i + 1]];
      push(byWord, w[i].toLowerCase(), entry);
      push(byWord, w[i + 1].toLowerCase(), entry);
    }

    for (let i = 0; i < w.length - 1; i += 1) {
      const next = i + 2 < w.length ? w[i + 2] : END;
      push(pairs, `${w[i]}${SEPARATOR}${w[i + 1]}`, next);
      push(singles, w[i], w[i + 1]);
    }
    // The final word must be able to end a sentence.
    push(singles, w[w.length - 1], END);
  }

  return { starts, pairs, singles, byWord };
}

/** Cached per guild, rebuilt only when the corpus has changed. */
function chainFor(guildId, lines) {
  const cached = chains.get(guildId);
  if (cached && cached.size === lines.length) return cached.built;

  const built = buildChain(lines);
  chains.set(guildId, { size: lines.length, built });
  return built;
}

function walk(built, from = null) {
  const seed = from ?? pick(built.starts);
  if (!seed) return '';

  const out = [seed[0], seed[1]];
  let [w1, w2] = seed;

  while (out.length < MAX_OUTPUT_WORDS) {
    const options = built.pairs.get(`${w1}${SEPARATOR}${w2}`) ?? built.singles.get(w2);
    if (!options?.length) break;

    const next = pick(options);
    if (next === END) break;

    out.push(next);
    w1 = w2;
    w2 = next;
  }

  return out.join(' ');
}

const normalise = (s) => s.toLowerCase().replace(/[^a-z0-9 ]/g, '').trim();

/**
 * Places in the chain worth starting from when answering someone, drawn from
 * the content words they actually used. This is what makes a reply feel like a
 * reply rather than a non-sequitur.
 */
function entryPoints(built, seed) {
  if (!seed) return [];

  const found = [];
  for (const word of keywords(seed)) {
    const pairs = built.byWord.get(word);
    if (pairs?.length) found.push(...pairs);
    if (found.length > 60) break; // plenty of variety already
  }
  return found;
}

/**
 * Generate a line. Returns null when there is not enough material.
 *
 * A `seed` is whatever was said to the bot: the walk starts from one of those
 * words where possible, so the answer stays on topic. The last few attempts
 * drop the seed so there is always something to say.
 *
 * Retries because a sparse chain often reproduces a source message word for
 * word, which is both dull and a good way to repeat something awkward back at
 * whoever said it.
 */
function generate(guildId, { authorId = null, seed = null, attempts = 14 } = {}) {
  const all = load(guildId);
  const lines = authorId ? all.filter((l) => l.a === authorId) : all;
  if (lines.length < MIN_LINES) return null;

  const built = chainFor(authorId ? `${guildId}:${authorId}` : guildId, lines);
  const sources = new Set(lines.map((l) => normalise(l.t)));
  const entries = entryPoints(built, seed);

  let fallback = null;

  for (let i = 0; i < attempts; i += 1) {
    // Answer on their words first; give up on the seed near the end so a
    // message with nothing familiar in it still gets a reply.
    const from = entries.length && i < attempts - 4 ? pick(entries) : null;
    const text = walk(built, from);
    const w = words(text);
    if (w.length < MIN_WORDS) continue;

    // Keep the first plausible attempt in case every try is a copy.
    fallback ??= text;
    if (!sources.has(normalise(text))) return text;
  }

  return fallback;
}

function stats(guildId, authorId = null) {
  const all = load(guildId);
  const lines = authorId ? all.filter((l) => l.a === authorId) : all;
  const wordCount = lines.reduce((sum, l) => sum + words(l.t).length, 0);
  return { lines: lines.length, words: wordCount, capacity: MAX_LINES };
}

/** Forget everything for a guild, or for one person in it. */
function forget(guildId, authorId = null) {
  const all = load(guildId);
  const kept = authorId ? all.filter((l) => l.a !== authorId) : [];
  const removed = all.length - kept.length;

  memory.set(guildId, kept);
  persist(guildId);
  chains.delete(guildId);
  chains.delete(`${guildId}:${authorId}`);
  return removed;
}

module.exports = {
  remember,
  generate,
  stats,
  forget,
  flush,
  sanitize,
  MIN_WORDS,
  MIN_LINES,
  MAX_LINES,
};
