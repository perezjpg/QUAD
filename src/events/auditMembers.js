'use strict';

/**
 * Member, ban and voice logs: nickname and role changes, timeouts set from
 * Discord itself, bans not made through QUAD, and voice joins, leaves and moves.
 */
const { Events, AuditLogEvent, PermissionsBitField } = require('discord.js');
const config = require('../config');
const embeds = require('../core/embeds');
const { sendLog } = require('../services/modlog');
const { timestamp } = require('../core/util');

function who(member) {
  const user = member.user ?? member;
  return { name: user.tag ?? user.username, iconURL: user.displayAvatarURL() };
}

/** Who did a ban or unban, from the audit log. Null when unknown. */
async function executor(guild, type, targetId) {
  if (!guild.members.me.permissions.has(PermissionsBitField.Flags.ViewAuditLog)) return null;
  const logs = await guild.fetchAuditLogs({ type, limit: 5 }).catch(() => null);
  const hit = logs?.entries.find((e) => e.targetId === targetId && Date.now() - e.createdTimestamp < 15_000);
  return hit ? { user: hit.executor, reason: hit.reason } : null;
}

module.exports = [
  {
    name: Events.GuildMemberUpdate,
    execute(before, after) {
      if (before.partial) return null;
      const fields = [];

      if (before.nickname !== after.nickname) {
        fields.push({ name: 'Nickname', value: `${before.nickname ?? '_none_'} → ${after.nickname ?? '_none_'}` });
      }
      const added = after.roles.cache.filter((r) => !before.roles.cache.has(r.id));
      const removed = before.roles.cache.filter((r) => !after.roles.cache.has(r.id));
      if (added.size) fields.push({ name: 'Roles added', value: added.map((r) => `${r}`).join(' ').slice(0, 1024) });
      if (removed.size) fields.push({ name: 'Roles removed', value: removed.map((r) => `${r}`).join(' ').slice(0, 1024) });

      if (before.communicationDisabledUntilTimestamp !== after.communicationDisabledUntilTimestamp) {
        const until = after.communicationDisabledUntil;
        fields.push({ name: 'Timeout', value: until && until > new Date() ? `until ${timestamp(until)}` : 'lifted' });
      }
      if (!fields.length) return null;

      return sendLog(
        after.guild,
        embeds
          .blank(config.colors.primary)
          .setAuthor({ name: `Member updated · ${who(after).name}`, iconURL: who(after).iconURL })
          .setDescription(`${after}`)
          .addFields(fields)
          .setTimestamp(),
        'members',
      );
    },
  },
  {
    name: Events.GuildBanAdd,
    async execute(ban, client) {
      const by = await executor(ban.guild, AuditLogEvent.MemberBanAdd, ban.user.id);
      if (by?.user?.id === client.user.id) return null; // QUAD already logged its own bans
      return sendLog(
        ban.guild,
        embeds
          .blank(config.colors.error)
          .setAuthor({ name: `Banned · ${ban.user.tag}`, iconURL: ban.user.displayAvatarURL() })
          .addFields(
            { name: 'Member', value: `<@${ban.user.id}> · \`${ban.user.id}\``, inline: true },
            { name: 'Moderator', value: by?.user ? `${by.user}` : '_unknown_', inline: true },
            { name: 'Reason', value: by?.reason || ban.reason || 'No reason given' },
          )
          .setTimestamp(),
        'moderation',
      );
    },
  },
  {
    name: Events.GuildBanRemove,
    async execute(ban, client) {
      const by = await executor(ban.guild, AuditLogEvent.MemberBanRemove, ban.user.id);
      if (by?.user?.id === client.user.id) return null;
      return sendLog(
        ban.guild,
        embeds
          .blank(config.colors.success)
          .setAuthor({ name: `Unbanned · ${ban.user.tag}`, iconURL: ban.user.displayAvatarURL() })
          .addFields(
            { name: 'Member', value: `<@${ban.user.id}> · \`${ban.user.id}\``, inline: true },
            { name: 'Moderator', value: by?.user ? `${by.user}` : '_unknown_', inline: true },
          )
          .setTimestamp(),
        'moderation',
      );
    },
  },
  {
    name: Events.VoiceStateUpdate,
    execute(before, after) {
      if (before.channelId === after.channelId) return null; // mute, deafen, stream
      const member = after.member ?? before.member;
      if (!member || member.user.bot) return null;

      let line;
      let color = config.colors.primary;
      if (!before.channelId) {
        line = `joined ${after.channel}`;
        color = config.colors.success;
      } else if (!after.channelId) {
        line = `left ${before.channel}`;
        color = config.colors.warning;
      } else {
        line = `moved ${before.channel} → ${after.channel}`;
      }

      return sendLog(
        after.guild,
        embeds
          .blank(color)
          .setAuthor({ name: `Voice · ${who(member).name}`, iconURL: who(member).iconURL })
          .setDescription(`${member} ${line}`)
          .setTimestamp(),
        'voice',
      );
    },
  },
];
