'use strict';

const { ActivityType } = require('discord.js');
const config = require('../config');
const logger = require('./logger');

const ROTATE_EVERY_MS = 60_000;

/** The configured prefix, read late so a config reload is picked up. */
const prefix = () => config.defaultPrefix;

/**
 * Discord renders the activity type as a prefix — "Listening to …",
 * "Watching …", "Playing …" — so each tip is written to read as a sentence
 * once that word is in front of it.
 *
 * The voice here is the bot's voice: friendly, a bit dry, never shouty. This is
 * the line most people see most often, so it sets the tone for everything else.
 *
 * `when` marks a tip as conditional: it is only offered while it would say
 * something true.
 */
const TIPS = [
  // ── Music ──────────────────────────────────────────────────────────────────
  { type: ActivityType.Listening, text: () => '/play — a link, or just hum the name at me' },
  { type: ActivityType.Listening, text: () => 'whatever someone queued. No notes.' },
  { type: ActivityType.Playing, text: () => '/queue — see what is coming up' },
  { type: ActivityType.Playing, text: () => '/filter bassboost, because of course' },
  { type: ActivityType.Playing, text: () => '/shuffle when the queue gets predictable' },
  { type: ActivityType.Playing, text: () => '/playlist save — keep tonight for later' },
  { type: ActivityType.Playing, text: () => '/grab to DM yourself this song' },
  { type: ActivityType.Playing, text: () => '/autoplay so the music never stops' },
  { type: ActivityType.Listening, text: () => 'Spotify links — I find them on YouTube' },

  // ── Social ─────────────────────────────────────────────────────────────────
  { type: ActivityType.Watching, text: () => 'everyone /hug it out' },
  { type: ActivityType.Playing, text: () => '/highfive someone. Go on.' },
  { type: ActivityType.Watching, text: () => '/bonk being used responsibly. Mostly.' },
  { type: ActivityType.Watching, text: () => '/vibecheck — locked in for the day' },
  { type: ActivityType.Watching, text: () => '/compliment someone who needs it' },
  { type: ActivityType.Watching, text: () => '/quote the thing they just said' },
  { type: ActivityType.Watching, text: () => '/social to see who your person is' },
  { type: ActivityType.Playing, text: () => '/roast — affectionately, obviously' },

  // ── Games ──────────────────────────────────────────────────────────────────
  { type: ActivityType.Playing, text: () => '/dungeon — go deeper, or leave rich' },
  { type: ActivityType.Playing, text: () => '/trivia for coins and mild humiliation' },
  { type: ActivityType.Playing, text: () => '/tictactoe against a friend' },
  { type: ActivityType.Playing, text: () => '/hangman · /rps · /8ball' },
  { type: ActivityType.Competing, text: () => 'an argument settled by /coinflip' },

  // ── Levels & coins ─────────────────────────────────────────────────────────
  { type: ActivityType.Watching, text: () => '/rank — you are further along than you think' },
  { type: ActivityType.Watching, text: () => '/leaderboard, purely for bragging' },
  { type: ActivityType.Playing, text: () => '/daily — free coins, no strings' },

  // ── Utility ────────────────────────────────────────────────────────────────
  { type: ActivityType.Watching, text: () => '/help — everything I can do' },
  { type: ActivityType.Watching, text: () => '/snipe to catch what they deleted' },
  { type: ActivityType.Watching, text: () => '/remind me in 10m' },
  { type: ActivityType.Listening, text: () => `${prefix()}play works too` },

  // ── Live numbers ───────────────────────────────────────────────────────────
  {
    type: ActivityType.Watching,
    text: (client) => {
      const n = client.guilds.cache.size;
      return n === 1 ? 'over one very good server' : `over ${n} servers`;
    },
  },
  {
    type: ActivityType.Listening,
    when: (client) => (client.music?.players?.size ?? 0) > 0,
    text: (client) => {
      const n = client.music.players.size;
      return n === 1 ? 'music with you lot' : `music in ${n} servers at once`;
    },
  },
];

let timer = null;
let lastIndex = -1;

/** A random eligible tip that is not the one currently showing. */
function nextTip(client) {
  const eligible = TIPS.map((_, index) => index).filter((index) => {
    const { when } = TIPS[index];
    return index !== lastIndex && (!when || when(client));
  });

  // With a single eligible tip there is nothing to rotate to; repeat it.
  const pool = eligible.length ? eligible : TIPS.map((_, i) => i);
  const index = pool[Math.floor(Math.random() * pool.length)];

  lastIndex = index;
  return TIPS[index];
}

function apply(client) {
  try {
    const tip = nextTip(client);
    client.user.setPresence({
      activities: [{ name: tip.text(client), type: tip.type }],
      status: 'online',
    });
  } catch (err) {
    // A presence update can fail mid-reconnect; the next tick will retry.
    logger.debug('Could not update presence:', err.message);
  }
}

/** Show a tip now, then swap to another one every minute. */
function start(client) {
  stop();
  apply(client);
  timer = setInterval(() => apply(client), ROTATE_EVERY_MS);
  logger.debug(`Presence rotating across ${TIPS.length} tips every 60s.`);
}

function stop() {
  if (timer) clearInterval(timer);
  timer = null;
}

module.exports = { start, stop, TIPS, ROTATE_EVERY_MS };
