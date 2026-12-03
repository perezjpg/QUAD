'use strict';

/**
 * Server change logs: roles and channels created, deleted or changed.
 * One file registers several events, each feeding the "server" log.
 */
const { Events, ChannelType } = require('discord.js');
const config = require('../config');
const embeds = require('../core/embeds');
const { sendLog } = require('../services/modlog');

const KIND = {
  [ChannelType.GuildText]: 'Text channel',
  [ChannelType.GuildVoice]: 'Voice channel',
  [ChannelType.GuildCategory]: 'Category',
  [ChannelType.GuildAnnouncement]: 'Announcement channel',
  [ChannelType.GuildStageVoice]: 'Stage',
  [ChannelType.GuildForum]: 'Forum',
};

const hex = (n) => `#${n.toString(16).padStart(6, '0')}`;

function entry(color, title, description, fields = []) {
  return embeds.blank(color).setAuthor({ name: title }).setDescription(description).addFields(fields).setTimestamp();
}

/** "old → new" lines for whichever of these keys changed. */
function diff(before, after, keys) {
  return keys
    .filter(([key]) => before[key] !== after[key])
    .map(([key, label, show = (v) => (v === null || v === '' ? '_none_' : String(v))]) => ({
      name: label,
      value: `${show(before[key])} → ${show(after[key])}`.slice(0, 1024),
    }));
}

const roleEvents = [
  {
    name: Events.GuildRoleCreate,
    execute: (role) =>
      sendLog(role.guild, entry(config.colors.success, 'Role created', `${role} · \`${role.name}\``), 'server'),
  },
  {
    name: Events.GuildRoleDelete,
    execute: (role) =>
      sendLog(role.guild, entry(config.colors.error, 'Role deleted', `\`${role.name}\` · \`${role.id}\``), 'server'),
  },
  {
    name: Events.GuildRoleUpdate,
    execute(before, after) {
      const fields = diff(before, after, [
        ['name', 'Name'],
        ['color', 'Color', hex],
        ['hoist', 'Shown separately'],
        ['mentionable', 'Mentionable'],
      ]);
      if (before.permissions.bitfield !== after.permissions.bitfield) {
        const added = after.permissions.toArray().filter((p) => !before.permissions.has(p));
        const removed = before.permissions.toArray().filter((p) => !after.permissions.has(p));
        if (added.length) fields.push({ name: 'Permissions added', value: added.join(', ').slice(0, 1024) });
        if (removed.length) fields.push({ name: 'Permissions removed', value: removed.join(', ').slice(0, 1024) });
      }
      if (!fields.length) return null; // position shuffles and other noise
      return sendLog(after.guild, entry(config.colors.warning, 'Role changed', `${after}`, fields), 'server');
    },
  },
];

const channelEvents = [
  {
    name: Events.ChannelCreate,
    execute(channel) {
      if (!channel.guild) return null;
      return sendLog(
        channel.guild,
        entry(config.colors.success, `${KIND[channel.type] ?? 'Channel'} created`, `${channel} · \`${channel.name}\``),
        'server',
      );
    },
  },
  {
    name: Events.ChannelDelete,
    execute(channel) {
      if (!channel.guild) return null;
      return sendLog(
        channel.guild,
        entry(config.colors.error, `${KIND[channel.type] ?? 'Channel'} deleted`, `\`#${channel.name}\` · \`${channel.id}\``),
        'server',
      );
    },
  },
  {
    name: Events.ChannelUpdate,
    execute(before, after) {
      if (!after.guild) return null;
      const fields = diff(before, after, [
        ['name', 'Name'],
        ['topic', 'Topic'],
        ['nsfw', 'Age restricted'],
        ['rateLimitPerUser', 'Slowmode (seconds)'],
        ['parentId', 'Category', (id) => (id ? `<#${id}>` : '_none_')],
      ]);
      const permsChanged =
        before.permissionOverwrites?.cache &&
        JSON.stringify([...before.permissionOverwrites.cache.values()].map((o) => [o.id, o.allow.bitfield.toString(), o.deny.bitfield.toString()])) !==
          JSON.stringify([...after.permissionOverwrites.cache.values()].map((o) => [o.id, o.allow.bitfield.toString(), o.deny.bitfield.toString()]));
      if (permsChanged) fields.push({ name: 'Permissions', value: 'Channel permission overrides changed' });
      if (!fields.length) return null;
      return sendLog(after.guild, entry(config.colors.warning, 'Channel changed', `${after}`, fields), 'server');
    },
  },
];

// The loader expects one event per module, so this file exports an array and
// handlers/events.js registers each one.
module.exports = [...roleEvents, ...channelEvents];
