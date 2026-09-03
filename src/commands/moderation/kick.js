'use strict';

const { SlashCommandBuilder, PermissionsBitField } = require('discord.js');
const config = require('../../config');
const embeds = require('../../core/embeds');
const {
  assertActionable,
  auditReason,
  notifyTarget,
  logAction,
} = require('../../services/moderation');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('kick')
    .setDescription('Remove a member from the server')
    .addUserOption((o) => o.setName('member').setDescription('Who to kick').setRequired(true))
    .addStringOption((o) => o.setName('reason').setDescription('Why')),

  category: 'moderation',
  greedy: 'reason',
  userPermissions: [PermissionsBitField.Flags.KickMembers],
  botPermissions: [PermissionsBitField.Flags.KickMembers],

  async execute(ctx) {
    const target = ctx.getMember('member');
    const reason = ctx.getString('reason') || 'No reason given';

    assertActionable(ctx, target, 'kick');

    // DM before the kick — afterwards we may share no server with them.
    const notified = await notifyTarget(target, {
      guild: ctx.guild,
      action: 'kicked',
      reason,
    });

    await target.kick(auditReason(ctx, reason));
    await logAction(ctx, { action: 'Kicked', target, reason, color: config.colors.warning });

    return ctx.reply({
      embeds: [
        embeds
          .success(`Kicked **${target.user.tag}**.`)
          .addFields({ name: 'Reason', value: reason })
          .setFooter({ text: notified ? 'They were sent a DM.' : 'Their DMs are closed.' }),
      ],
    });
  },
};
