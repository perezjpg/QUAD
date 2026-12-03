'use strict';

const { SlashCommandBuilder, PermissionsBitField } = require('discord.js');
const config = require('../../config');
const embeds = require('../../core/embeds');
const { assertActionable, auditReason, notifyTarget, logAction } = require('../../services/moderation');
const tempbans = require('../../services/tempbans');
const { parseDuration, formatDuration, timestamp } = require('../../core/util');
const { UserError } = require('../../core/errors');

const MAX_SECONDS = 365 * 24 * 60 * 60;

module.exports = {
  data: new SlashCommandBuilder()
    .setName('tempban')
    .setDescription('Ban a member for a set time, then unban them automatically')
    .addUserOption((o) => o.setName('member').setDescription('Who to ban').setRequired(true))
    .addStringOption((o) =>
      o.setName('duration').setDescription('e.g. 12h, 3d, 14d (max 365d)').setRequired(true),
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
    const seconds = parseDuration(ctx.getString('duration', true).trim().toLowerCase());

    if (!seconds || seconds <= 0) throw new UserError('I could not read that duration. Try `12h`, `3d` or `14d`.');
    if (seconds > MAX_SECONDS) throw new UserError('Tempbans can last at most **365 days**. Use `/ban` for permanent.');
    if (await ctx.guild.bans.fetch(user.id).catch(() => null)) {
      throw new UserError(`**${user.tag}** is already banned.`);
    }

    const until = Date.now() + seconds * 1000;
    let notified = false;
    if (member) {
      assertActionable(ctx, member, 'ban');
      notified = await notifyTarget(member, {
        guild: ctx.guild,
        action: `banned for ${formatDuration(seconds)}`,
        reason,
        extra: [{ name: 'Unbanned', value: timestamp(new Date(until)) }],
      });
    }

    await ctx.guild.bans.create(user.id, { reason: auditReason(ctx, `[${formatDuration(seconds)}] ${reason}`) });
    tempbans.schedule(ctx.guild.id, user, until, reason);

    await logAction(ctx, {
      action: 'Tempbanned',
      target: member ?? user,
      reason,
      color: config.colors.error,
      extra: [
        { name: 'Duration', value: formatDuration(seconds), inline: true },
        { name: 'Unbanned', value: timestamp(new Date(until)), inline: true },
      ],
    });

    return ctx.reply({
      embeds: [
        embeds
          .success(`Banned **${user.tag}** for **${formatDuration(seconds)}**.`)
          .addFields(
            { name: 'Unbanned', value: timestamp(new Date(until)), inline: true },
            { name: 'Reason', value: reason },
          )
          .setFooter({ text: member ? (notified ? 'They were sent a DM.' : 'Their DMs are closed.') : 'They were not in the server.' }),
      ],
    });
  },
};
