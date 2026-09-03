'use strict';

const { SlashCommandBuilder, PermissionsBitField } = require('discord.js');
const config = require('../../config');
const embeds = require('../../core/embeds');
const { removeWarning, clearWarnings, getWarnings, logAction } = require('../../services/moderation');
const { UserError } = require('../../core/errors');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('clearwarnings')
    .setDescription('Remove one warning, or all of them, from a member')
    .addUserOption((o) => o.setName('member').setDescription('Whose record').setRequired(true))
    .addStringOption((o) =>
      o.setName('id').setDescription('A single warning ID (omit to clear every warning)'),
    ),

  aliases: ['unwarn', 'delwarn'],
  category: 'moderation',
  userPermissions: [PermissionsBitField.Flags.ModerateMembers],

  async execute(ctx) {
    const target = ctx.getUser('member', true);
    const id = ctx.getString('id');

    if (id) {
      if (!removeWarning(ctx.guild.id, target.id, id)) {
        throw new UserError(
          `No warning with ID \`${id}\` on **${target.tag}**. Check \`/warnings\` for the IDs.`,
        );
      }
      const left = getWarnings(ctx.guild.id, target.id).length;

      await logAction(ctx, {
        action: 'Warning removed',
        target,
        reason: `Warning \`${id}\` removed`,
        color: config.colors.success,
      });

      return ctx.reply({
        embeds: [
          embeds.success(
            `Removed warning \`${id}\` from **${target.tag}** — **${left}** remaining.`,
          ),
        ],
      });
    }

    const count = clearWarnings(ctx.guild.id, target.id);
    if (!count) throw new UserError(`**${target.tag}** has no warnings to clear.`);

    await logAction(ctx, {
      action: 'Warnings cleared',
      target,
      reason: `All ${count} warning(s) cleared`,
      color: config.colors.success,
    });

    return ctx.reply({
      embeds: [
        embeds.success(`Cleared all **${count}** warning${count === 1 ? '' : 's'} from **${target.tag}**.`),
      ],
    });
  },
};
