'use strict';

const { SlashCommandBuilder, PermissionsBitField, ChannelType } = require('discord.js');
const embeds = require('../../core/embeds');
const { auditReason } = require('../../services/moderation');
const { UserError } = require('../../core/errors');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('lock')
    .setDescription('Stop or allow @everyone posting in a channel')
    .addStringOption((o) =>
      o
        .setName('state')
        .setDescription('Lock or unlock (defaults to lock)')
        .addChoices({ name: 'Lock', value: 'lock' }, { name: 'Unlock', value: 'unlock' }),
    )
    .addChannelOption((o) =>
      o
        .setName('channel')
        .setDescription('Which channel (defaults to this one)')
        .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement),
    )
    .addStringOption((o) => o.setName('reason').setDescription('Why')),

  aliases: ['unlock'],
  category: 'moderation',
  greedy: 'reason',
  userPermissions: [PermissionsBitField.Flags.ManageChannels],
  botPermissions: [PermissionsBitField.Flags.ManageRoles],

  async execute(ctx) {
    const channel = ctx.getChannel('channel') ?? ctx.channel;
    const reason = ctx.getString('reason') || 'No reason given';

    // `!unlock` is an alias of this command and should default to unlocking.
    const state = ctx.getString('state') ?? (ctx.invokedAs === 'unlock' ? 'unlock' : 'lock');

    const everyone = ctx.guild.roles.everyone;
    const current = channel.permissionOverwrites.cache.get(everyone.id);
    const alreadyLocked = current?.deny.has(PermissionsBitField.Flags.SendMessages);

    if (state === 'lock' && alreadyLocked) {
      throw new UserError(`${channel} is already locked.`);
    }
    if (state === 'unlock' && !alreadyLocked) {
      throw new UserError(`${channel} is not locked.`);
    }

    await channel.permissionOverwrites.edit(
      everyone,
      { SendMessages: state === 'lock' ? false : null },
      { reason: auditReason(ctx, reason) },
    );

    return ctx.reply({
      embeds: [
        state === 'lock'
          ? embeds
              .success(`🔒 Locked ${channel} — @everyone can no longer post.`)
              .addFields({ name: 'Reason', value: reason })
          : embeds.success(`🔓 Unlocked ${channel} — @everyone can post again.`),
      ],
    });
  },
};
