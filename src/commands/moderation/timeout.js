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
const { parseDuration, formatDuration, timestamp } = require('../../core/util');
const { UserError } = require('../../core/errors');

const MAX_TIMEOUT_SECONDS = 28 * 24 * 60 * 60; // Discord's hard limit

module.exports = {
  data: new SlashCommandBuilder()
    .setName('timeout')
    .setDescription('Mute a member for a while (Discord timeout)')
    .addUserOption((o) => o.setName('member').setDescription('Who to time out').setRequired(true))
    .addStringOption((o) =>
      o
        .setName('duration')
        .setDescription('e.g. 10m, 2h, 1d — or "off" to lift it (max 28d)')
        .setRequired(true),
    )
    .addStringOption((o) => o.setName('reason').setDescription('Why')),

  aliases: ['mute'],
  category: 'moderation',
  greedy: 'reason',
  userPermissions: [PermissionsBitField.Flags.ModerateMembers],
  botPermissions: [PermissionsBitField.Flags.ModerateMembers],

  async execute(ctx) {
    const target = ctx.getMember('member');
    const durationInput = ctx.getString('duration', true).trim().toLowerCase();
    const reason = ctx.getString('reason') || 'No reason given';

    assertActionable(ctx, target, 'time out');

    // ── Lifting an existing timeout ──────────────────────────────────────────
    if (['off', 'none', 'remove', '0'].includes(durationInput)) {
      if (!target.isCommunicationDisabled()) {
        throw new UserError(`**${target.user.tag}** is not timed out.`);
      }
      await target.timeout(null, auditReason(ctx, reason));
      await logAction(ctx, {
        action: 'Timeout lifted',
        target,
        reason,
        color: config.colors.success,
      });
      return ctx.reply({ embeds: [embeds.success(`Timeout lifted for **${target.user.tag}**.`)] });
    }

    // ── Applying one ─────────────────────────────────────────────────────────
    const seconds = parseDuration(durationInput);
    if (!seconds || seconds <= 0) {
      throw new UserError('I could not read that duration. Try `10m`, `2h` or `1d`.');
    }
    if (seconds > MAX_TIMEOUT_SECONDS) {
      throw new UserError('Discord caps timeouts at **28 days**. Use `/ban` for anything longer.');
    }

    const until = new Date(Date.now() + seconds * 1000);
    const notified = await notifyTarget(target, {
      guild: ctx.guild,
      action: `timed out for ${formatDuration(seconds)}`,
      reason,
      extra: [{ name: 'Expires', value: timestamp(until) }],
    });

    await target.timeout(seconds * 1000, auditReason(ctx, reason));
    await logAction(ctx, {
      action: 'Timed out',
      target,
      reason,
      color: config.colors.warning,
      extra: [{ name: 'Duration', value: formatDuration(seconds), inline: true }],
    });

    return ctx.reply({
      embeds: [
        embeds
          .success(`Timed out **${target.user.tag}** for **${formatDuration(seconds)}**.`)
          .addFields(
            { name: 'Expires', value: timestamp(until), inline: true },
            { name: 'Reason', value: reason },
          )
          .setFooter({ text: notified ? 'They were sent a DM.' : 'Their DMs are closed.' }),
      ],
    });
  },
};
