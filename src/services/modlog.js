'use strict';

const { PermissionsBitField } = require('discord.js');
const { guilds } = require('../core/store');
const logger = require('../core/logger');
const { isEnabled } = require('../core/modules');

/**
 * Send an embed to the guild's configured log channel.
 * Silently does nothing when logging is off or the channel has gone missing,
 * so callers never have to guard.
 */
async function sendLog(guild, embed) {
  if (!guild || !isEnabled(guild.id, 'shield')) return false;

  const { logChannel } = guilds.get(guild.id);
  if (!logChannel) return false;

  const channel = guild.channels.cache.get(logChannel)
    ?? (await guild.channels.fetch(logChannel).catch(() => null));

  if (!channel?.isTextBased()) {
    logger.debug(`[modlog:${guild.id}] log channel ${logChannel} is gone; clearing setting.`);
    guilds.set(guild.id, { logChannel: null });
    return false;
  }

  const me = guild.members.me;
  if (!channel.permissionsFor(me)?.has(PermissionsBitField.Flags.SendMessages)) return false;

  try {
    await channel.send({ embeds: [embed] });
    return true;
  } catch (err) {
    logger.debug(`[modlog:${guild.id}] failed to log: ${err.message}`);
    return false;
  }
}

module.exports = { sendLog };
