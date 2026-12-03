'use strict';

const { SlashCommandBuilder, PermissionsBitField, ChannelType } = require('discord.js');
const embeds = require('../../core/embeds');
const { UserError } = require('../../core/errors');
const { guilds } = require('../../core/store');
const shield = require('../../services/shield');

const TYPE_CHOICES = [
  { name: 'All logs (one shared channel)', value: 'all' },
  ...Object.entries(shield.LOG_TYPES).map(([value, name]) => ({ name, value })),
];

function viewEmbed(guildId) {
  const shared = guilds.get(guildId).logChannel;
  const own = shield.get(guildId).logs;
  const lines = Object.entries(shield.LOG_TYPES).map(([type, label]) => {
    if (own[type] === 'off') return `**${label}** → \`off\``;
    const id = own[type] || shared;
    return `**${label}** → ${id ? `<#${id}>` : '`off`'}${own[type] ? '' : shared ? ' _(shared)_' : ''}`;
  });
  return embeds
    .info(lines.join('\n'), '📜 Audit logs')
    .setFooter({ text: 'Set one shared channel, then move any type to its own channel' });
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('logs')
    .setDescription('Choose where each kind of log goes')
    .addSubcommand((s) => s.setName('view').setDescription('Show where every log goes'))
    .addSubcommand((s) =>
      s
        .setName('set')
        .setDescription('Send a kind of log to a channel')
        .addStringOption((o) => o.setName('type').setDescription('Which logs').setRequired(true).addChoices(...TYPE_CHOICES))
        .addChannelOption((o) =>
          o
            .setName('channel')
            .setDescription('Where they go')
            .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
            .setRequired(true),
        ),
    )
    .addSubcommand((s) =>
      s
        .setName('off')
        .setDescription('Stop a kind of log (or all of them)')
        .addStringOption((o) => o.setName('type').setDescription('Which logs').setRequired(true).addChoices(...TYPE_CHOICES)),
    ),

  category: 'moderation',
  userPermissions: [PermissionsBitField.Flags.ManageGuild],

  async execute(ctx) {
    const sub = ctx.getSubcommand();
    const guildId = ctx.guild.id;

    if (sub === 'set') {
      const type = ctx.getString('type', true);
      const channel = ctx.getChannel('channel', true);
      if (!channel.permissionsFor(ctx.guild.members.me)?.has(PermissionsBitField.Flags.SendMessages)) {
        throw new UserError(`I cannot post in ${channel}.`);
      }
      if (type === 'all') guilds.set(guildId, { logChannel: channel.id });
      else shield.update(guildId, (s) => (s.logs[type] = channel.id));
    }

    if (sub === 'off') {
      const type = ctx.getString('type', true);
      if (type === 'all') {
        guilds.set(guildId, { logChannel: null });
        shield.update(guildId, (s) => (s.logs = {}));
      } else {
        shield.update(guildId, (s) => (s.logs[type] = 'off'));
      }
    }

    return ctx.reply({ embeds: [viewEmbed(guildId)] });
  },
};
