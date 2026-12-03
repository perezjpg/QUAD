'use strict';

const { levels } = require('../core/store');

/** XP earned per qualifying message, and how long before another one counts. */
const XP_MIN = 15;
const XP_MAX = 25;
const COOLDOWN_MS = 60_000;

const key = (guildId, userId) => `${guildId}:${userId}`;

/** XP needed to climb from `level` to the next one. */
function xpForLevel(level) {
  return 5 * level * level + 50 * level + 100;
}

/** Break a lifetime XP total into a level plus progress through it. */
function progress(totalXp) {
  let level = 0;
  let remaining = totalXp;

  while (remaining >= xpForLevel(level)) {
    remaining -= xpForLevel(level);
    level += 1;
  }

  const needed = xpForLevel(level);
  return { level, into: remaining, needed, percent: Math.floor((remaining / needed) * 100) };
}

function getStats(guildId, userId) {
  const record = levels.get(key(guildId, userId));
  return { ...record, ...progress(record.xp) };
}

/**
 * Award XP for a message. Returns the new level when the member just levelled
 * up, otherwise null — including while they are inside the cooldown, so spam
 * earns nothing.
 */
function awardMessageXp(guildId, userId) {
  const k = key(guildId, userId);
  const record = levels.get(k);
  const now = Date.now();

  if (now - record.lastAward < COOLDOWN_MS) {
    levels.set(k, { messages: record.messages + 1 });
    return null;
  }

  const gained = XP_MIN + Math.floor(Math.random() * (XP_MAX - XP_MIN + 1));
  const before = progress(record.xp).level;
  const after = progress(record.xp + gained).level;

  levels.set(k, {
    xp: record.xp + gained,
    level: after,
    messages: record.messages + 1,
    lastAward: now,
  });

  return after > before ? after : null;
}

/** Highest-XP members in a guild, best first. */
function leaderboard(guildId, limit = 10) {
  const prefix = `${guildId}:`;
  return levels
    .entries()
    .filter(([k]) => k.startsWith(prefix))
    .map(([k, record]) => ({
      userId: k.slice(prefix.length),
      xp: record.xp ?? 0,
      messages: record.messages ?? 0,
      ...progress(record.xp ?? 0),
    }))
    .sort((a, b) => b.xp - a.xp)
    .slice(0, limit);
}

module.exports = { awardMessageXp, getStats, leaderboard, progress, xpForLevel, COOLDOWN_MS };
