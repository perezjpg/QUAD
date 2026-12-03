'use strict';

const fs = require('node:fs');
const path = require('node:path');
const config = require('../config');
const logger = require('./logger');

/**
 * A tiny JSON-file collection. One file per collection under data/.
 * Writes are debounced and go through a temp file so a crash mid-write cannot
 * truncate the real one. Plenty for a self-hosted bot; swap for a real database
 * if you ever outgrow it.
 */
class Store {
  constructor(name, defaults = {}) {
    this.name = name;
    this.file = path.join(config.dataDir, `${name}.json`);
    this.defaults = defaults;
    this.data = this.#load();
    this.timer = null;
  }

  #load() {
    try {
      fs.mkdirSync(config.dataDir, { recursive: true });
      if (!fs.existsSync(this.file)) return {};
      const raw = fs.readFileSync(this.file, 'utf8').trim();
      return raw ? JSON.parse(raw) : {};
    } catch (err) {
      logger.error(`Could not read data/${this.name}.json, starting empty:`, err.message);
      return {};
    }
  }

  /**
   * Whole record for a key, merged over the collection defaults.
   * The defaults are cloned so callers can never mutate an array or object that
   * every other absent key is also handing out.
   */
  get(key) {
    return { ...structuredClone(this.defaults), ...(this.data[key] || {}) };
  }

  /** Merge a patch into a record. */
  set(key, patch) {
    this.data[key] = { ...(this.data[key] || {}), ...patch };
    this.save();
    return this.data[key];
  }

  /** Replace a record outright. */
  replace(key, value) {
    this.data[key] = value;
    this.save();
    return value;
  }

  delete(key) {
    delete this.data[key];
    this.save();
  }

  has(key) {
    return Object.hasOwn(this.data, key);
  }

  keys() {
    return Object.keys(this.data);
  }

  entries() {
    return Object.entries(this.data);
  }

  /** Debounced write. Call save({ immediate: true }) on shutdown. */
  save({ immediate = false } = {}) {
    if (immediate) {
      clearTimeout(this.timer);
      this.timer = null;
      this.#write();
      return;
    }
    if (this.timer) return;
    this.timer = setTimeout(() => {
      this.timer = null;
      this.#write();
    }, 500);
    this.timer.unref?.();
  }

  #write() {
    try {
      fs.mkdirSync(config.dataDir, { recursive: true });
      const tmp = `${this.file}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(this.data, null, 2));
      fs.renameSync(tmp, this.file);
    } catch (err) {
      logger.error(`Failed to write data/${this.name}.json:`, err.message);
    }
  }
}

// ─── Collections ─────────────────────────────────────────────────────────────

/** Per-guild settings, keyed by guild ID. */
const guilds = new Store('guilds', {
  prefix: null, // null = use DEFAULT_PREFIX
  welcomeChannel: null,
  welcomeMessage: 'Welcome to {server}, {user}! 🎉',
  goodbyeChannel: null,
  goodbyeMessage: '{tag} just left {server}. 👋',
  autoRole: null,
  logChannel: null,
  djRole: null, // when set, only members with it may use disruptive music commands
  levelUps: true, // announce when someone gains a level
  locale: null, // null = English; see src/locales/
  markov: true, // learn from chat and answer a bare mention
});

/** Warnings, keyed by `${guildId}:${userId}` → { entries: [...] }. */
const warnings = new Store('warnings', { entries: [] });

/** Reaction-role bindings, keyed by messageId → { guildId, channelId, roles: {emoji: roleId} }. */
const reactionRoles = new Store('reactionroles', {});

/** Pending reminders, keyed by reminder ID. */
const reminders = new Store('reminders', {});

/** Chat XP, keyed by `${guildId}:${userId}` → { xp, level, messages, lastAward }. */
const levels = new Store('levels', { xp: 0, level: 0, messages: 0, lastAward: 0 });

/** Coins, keyed by `${guildId}:${userId}` → { balance, lastDaily, streak }. */
const economy = new Store('economy', { balance: 0, lastDaily: 0, streak: 0 });

/** AFK notes, keyed by `${guildId}:${userId}` → { reason, since }. */
const afk = new Store('afk', {});

/** Saved queues, keyed by `${guildId}:${name}` → { name, ownerId, tracks, createdAt }. */
const playlists = new Store('playlists', { tracks: [] });

/** Markov corpus, keyed by guild ID → { lines: [{ a: authorId, t: text }] }. */
const corpus = new Store('corpus', { lines: [] });

/** Roguelike runs, keyed by `${guildId}:${userId}` → run state. */
const dungeon = new Store('dungeon', {});

/** Social tallies, keyed by `${guildId}:${userId}` → { given, received, pairs }. */
const interactions = new Store('interactions', { given: {}, received: {}, pairs: {} });

/** Server marriages, keyed by `${guildId}:${userId}` → { partnerId, since }. */
const marriages = new Store('marriages', {});

/** Custom text commands, keyed by guild ID → { commands: { name: { response, createdBy, createdAt } } }. */
const customCommands = new Store('customcommands', { commands: {} });

const stores = {
  guilds,
  customCommands,
  warnings,
  reactionRoles,
  reminders,
  levels,
  economy,
  afk,
  playlists,
  dungeon,
  interactions,
  marriages,
  corpus,
};

/** Flush everything to disk (used on shutdown). */
function flushAll() {
  for (const store of Object.values(stores)) store.save({ immediate: true });
}

module.exports = { Store, ...stores, stores, flushAll };
