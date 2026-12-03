'use strict';

const { SlashCommandBuilder, PermissionsBitField } = require('discord.js');
const config = require('../../config');
const embeds = require('../../core/embeds');
const {
  assertActionable,
  notifyTarget,
  logAction,
  addWarning,
  getWarnings,
  escalate,
} = require('../../services/moderation');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('warn')
    .setDescription('Record a warning against a member')
    .addUserOption((o) => o.setName('member').setDescription('Who to warn').setRequired(true))
    .addStringOption((o) => o.setName('reason').setDescription('What they did')),

  category: 'moderation',
  greedy: 'reason',
  userPermissions: [PermissionsBitField.Flags.ModerateMembers],

  async execute(ctx) {
    const target = ctx.getMember('member');
    const reason = ctx.getString('reason') || 'No reason given';

    assertActionable(ctx, target, 'warn');

    const entry = addWarning(ctx.guild.id, target.id, {
      moderatorId: ctx.user.id,
      reason,
    });
    const total = getWarnings(ctx.guild.id, target.id).length;

    const notified = await notifyTarget(target, {
      guild: ctx.guild,
      action: 'warned',
      reason,
      extra: [{ name: 'Total warnings', value: String(total) }],
    });

    await logAction(ctx, {
      action: 'Warned',
      target,
      reason,
      color: config.colors.warning,
      extra: [
        { name: 'Warning ID', value: `\`${entry.id}\``, inline: true },
        { name: 'Total', value: String(total), inline: true },
      ],
    });

    const escalated = await escalate(ctx.guild, target, total, ctx.user);

    const embed = embeds
      .success(`Warned **${target.user.tag}** — they now have **${total}** warning${total === 1 ? '' : 's'}.`)
      .addFields(
        { name: 'Reason', value: reason },
        { name: 'Warning ID', value: `\`${entry.id}\``, inline: true },
      )
      .setFooter({ text: notified ? 'They were sent a DM.' : 'Their DMs are closed.' });
    if (escalated) embed.addFields({ name: 'Automatic action', value: escalated, inline: true });

    return ctx.reply({ embeds: [embed] });
  },
};
