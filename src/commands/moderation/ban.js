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
const { UserError } = require('../../core/errors');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('ban')
    .setDescription('Ban a member from the server')
    .addUserOption((o) => o.setName('member').setDescription('Who to ban').setRequired(true))
    .addIntegerOption((o) =>
      o
        .setName('delete_days')
        .setDescription('Delete their messages from the last N days (0-7)')
        .setMinValue(0)
        .setMaxValue(7),
    )
    .addStringOption((o) => o.setName('reason').setDescription('Why')),

  category: 'moderation',
  greedy: 'reason',
  userPermissions: [PermissionsBitField.Flags.BanMembers],
  botPermissions: [PermissionsBitField.Flags.BanMembers],

  async execute(ctx) {
    const user = ctx.getUser('member', true);
    const member = ctx.getMember('member');
    const reason = ctx.getString('reason') || 'No reason given';
    const deleteDays = ctx.getInteger('delete_days') ?? 0;

    const existing = await ctx.guild.bans.fetch(user.id).catch(() => null);
    if (existing) throw new UserError(`**${user.tag}** is already banned.`);

    // A member object only exists if they are still in the server; banning by ID
    // (hackban) is valid too, and skips the hierarchy check because there is no
    // role to compare against.
    let notified = false;
    if (member) {
      assertActionable(ctx, member, 'ban');
      notified = await notifyTarget(member, { guild: ctx.guild, action: 'banned', reason });
    }

    await ctx.guild.bans.create(user.id, {
      reason: auditReason(ctx, reason),
      deleteMessageSeconds: deleteDays * 86_400,
    });

    await logAction(ctx, {
      action: 'Banned',
      target: member ?? user,
      reason,
      color: config.colors.error,
      extra: deleteDays
        ? [{ name: 'Messages purged', value: `Last ${deleteDays} day(s)`, inline: true }]
        : [],
    });

    const embed = embeds
      .success(`Banned **${user.tag}**.`)
      .addFields({ name: 'Reason', value: reason });

    if (deleteDays) {
      embed.addFields({ name: 'Messages deleted', value: `Last ${deleteDays} day(s)`, inline: true });
    }
    if (member) {
      embed.setFooter({ text: notified ? 'They were sent a DM.' : 'Their DMs are closed.' });
    } else {
      embed.setFooter({ text: 'They were not in the server (pre-emptive ban).' });
    }

    return ctx.reply({ embeds: [embed] });
  },
};
