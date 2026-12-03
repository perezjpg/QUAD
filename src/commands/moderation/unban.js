'use strict';

const { SlashCommandBuilder, PermissionsBitField } = require('discord.js');
const config = require('../../config');
const embeds = require('../../core/embeds');
const { auditReason, logAction } = require('../../services/moderation');
const tempbans = require('../../services/tempbans');
const { UserError } = require('../../core/errors');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('unban')
    .setDescription('Lift a ban')
    .addStringOption((o) =>
      o
        .setName('user_id')
        .setDescription('The banned user\'s ID (or their tag, if the ban list is small)')
        .setRequired(true),
    )
    .addStringOption((o) => o.setName('reason').setDescription('Why')),

  category: 'moderation',
  greedy: 'reason',
  userPermissions: [PermissionsBitField.Flags.BanMembers],
  botPermissions: [PermissionsBitField.Flags.BanMembers],

  async execute(ctx) {
    const query = ctx.getString('user_id', true).trim().replace(/^<@!?|>$/g, '');
    const reason = ctx.getString('reason') || 'No reason given';

    await ctx.deferReply();

    const bans = await ctx.guild.bans.fetch();
    const ban =
      bans.get(query) ??
      bans.find((b) => b.user.tag.toLowerCase() === query.toLowerCase()) ??
      bans.find((b) => b.user.username.toLowerCase() === query.toLowerCase());

    if (!ban) {
      throw new UserError(
        `No ban found for \`${query}\`. Check the ID in Server Settings → Bans.`,
      );
    }

    await ctx.guild.bans.remove(ban.user.id, auditReason(ctx, reason));
    tempbans.cancel(ctx.guild.id, ban.user.id);
    await logAction(ctx, {
      action: 'Unbanned',
      target: ban.user,
      reason,
      color: config.colors.success,
    });

    return ctx.editReply({
      embeds: [
        embeds
          .success(`Unbanned **${ban.user.tag}**.`)
          .addFields({ name: 'Reason', value: reason }),
      ],
    });
  },
};
