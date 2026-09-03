'use strict';

const { SlashCommandBuilder, PermissionsBitField, ChannelType } = require('discord.js');
const embeds = require('../../core/embeds');
const { parseDuration, formatDuration } = require('../../core/util');
const { auditReason } = require('../../services/moderation');
const { UserError } = require('../../core/errors');

const MAX_SLOWMODE = 21_600; // 6 hours, Discord's limit

module.exports = {
  data: new SlashCommandBuilder()
    .setName('slowmode')
    .setDescription('Set how often members may post in a channel')
    .addStringOption((o) =>
      o
        .setName('duration')
        .setDescription('e.g. 10s, 2m, 1h — or "off" (max 6h)')
        .setRequired(true),
    )
    .addChannelOption((o) =>
      o
        .setName('channel')
        .setDescription('Which channel (defaults to this one)')
        .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement),
    ),

  aliases: ['sm'],
  category: 'moderation',
  userPermissions: [PermissionsBitField.Flags.ManageChannels],
  botPermissions: [PermissionsBitField.Flags.ManageChannels],

  async execute(ctx) {
    const input = ctx.getString('duration', true).trim().toLowerCase();
    const channel = ctx.getChannel('channel') ?? ctx.channel;

    const seconds = ['off', 'none', '0'].includes(input) ? 0 : parseDuration(input);

    if (seconds === null) {
      throw new UserError('I could not read that duration. Try `10s`, `2m`, `1h`, or `off`.');
    }
    if (seconds > MAX_SLOWMODE) {
      throw new UserError('Discord caps slowmode at **6 hours**.');
    }

    await channel.setRateLimitPerUser(seconds, auditReason(ctx, 'Slowmode change'));

    return ctx.reply({
      embeds: [
        embeds.success(
          seconds === 0
            ? `Slowmode is off in ${channel}.`
            : `Slowmode in ${channel} set to **one message per ${formatDuration(seconds)}**.`,
        ),
      ],
    });
  },
};
