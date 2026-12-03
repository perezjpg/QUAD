'use strict';

/**
 * SHIELD settings for one server, stored under guilds[guildId].shield.
 * Reads always merge over DEFAULTS, so a server that never touched a setting
 * gets the default and new settings appear without a migration.
 */
const { guilds } = require('../core/store');

const FILTERS = ['spam', 'duplicates', 'links', 'invites', 'words', 'mentions'];

const DEFAULTS = {
  automod: {
    spam: { on: false, messages: 6, seconds: 5 }, // more than N messages in S seconds
    duplicates: { on: false, repeats: 3 }, // the same text N times in a row
    links: { on: false, allow: [] }, // any link except these domains
    invites: { on: false }, // discord.gg invites to other servers
    words: { on: false, list: [] },
    mentions: { on: false, max: 5 }, // more than N mentions in one message
    action: 'delete', // delete | warn | timeout
    timeoutMinutes: 10,
    ignoredChannels: [],
    ignoredRoles: [],
  },
  raid: { on: false, joins: 8, seconds: 15, action: 'alert' }, // alert | kick
  escalation: [], // [{ warns, action: timeout|kick|ban, minutes }]
  verification: { channelId: null, roleId: null, captcha: true, minAccountDays: 0 },
  logs: {}, // { messages, members, moderation, server, voice, automod } → channel ID
};

const LOG_TYPES = {
  messages: 'Edited and deleted messages',
  members: 'Joins, leaves, nicknames and roles',
  moderation: 'Bans, kicks, timeouts, warns and purges',
  server: 'Role and channel changes',
  voice: 'Voice joins, leaves and moves',
  automod: 'AutoMod and raid alerts',
};

function isPlainObject(v) {
  return v && typeof v === 'object' && !Array.isArray(v);
}

function merge(base, over) {
  if (!isPlainObject(base) || !isPlainObject(over)) return over === undefined ? structuredClone(base) : over;
  const out = structuredClone(base);
  for (const [k, v] of Object.entries(over)) out[k] = isPlainObject(base[k]) ? merge(base[k], v) : v;
  return out;
}

function get(guildId) {
  return merge(DEFAULTS, guilds.get(guildId).shield ?? {});
}

/** Change settings with a function that edits a full copy. */
function update(guildId, edit) {
  const next = get(guildId);
  edit(next);
  guilds.set(guildId, { shield: next });
  return next;
}

module.exports = { get, update, DEFAULTS, FILTERS, LOG_TYPES };
