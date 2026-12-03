'use strict';

const { PermissionsBitField } = require('discord.js');
const { guilds } = require('../core/store');
const logger = require('../core/logger');
const { isEnabled } = require('../core/modules');
const shield = require('./shield');

/**
 * Where a log of this type goes: its own channel if one is set, otherwise the
 * single shared log channel.
 */
function channelFor(guildId, type) {
  const own = type ? shield.get(guildId).logs[type] : null;
  if (own === 'off') return { id: null, own: true }; // this type switched off on purpose
  return { id: own || guilds.get(guildId).logChannel, own: Boolean(own) };
}

/**
 * Send an embed to the guild's log channel for `type`
 * (messages, members, moderation, server, voice, automod).
 * Silently does nothing when logging is off or the channel has gone missing,
 * so callers never have to guard.
 */
async function sendLog(guild, embed, type = 'moderation') {
  if (!guild || !isEnabled(guild.id, 'shield')) return false;

  const target = channelFor(guild.id, type);
  if (!target.id) return false;

  const channel = guild.channels.cache.get(target.id)
    ?? (await guild.channels.fetch(target.id).catch(() => null));

  if (!channel?.isTextBased()) {
    logger.debug(`[modlog:${guild.id}] log channel ${target.id} is gone; clearing setting.`);
    if (target.own) shield.update(guild.id, (s) => delete s.logs[type]);
    else guilds.set(guild.id, { logChannel: null });
    return false;
  }

  const me = guild.members.me;
  if (!channel.permissionsFor(me)?.has(PermissionsBitField.Flags.SendMessages)) return false;

  try {
    await channel.send({ embeds: [embed], allowedMentions: { parse: [] } });
    return true;
  } catch (err) {
    logger.debug(`[modlog:${guild.id}] failed to log: ${err.message}`);
    return false;
  }
}

module.exports = { sendLog, channelFor };
