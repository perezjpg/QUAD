'use strict';

const { SlashCommandBuilder, PermissionsBitField } = require('discord.js');
const embeds = require('../../core/embeds');
const { getWarnings } = require('../../services/moderation');
const { timestamp, truncate } = require('../../core/util');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('warnings')
    .setDescription('List the warnings on a member')
    .addUserOption((o) =>
      o.setName('member').setDescription('Whose warnings to show (defaults to you)'),
    ),

  aliases: ['warns', 'infractions'],
  category: 'moderation',

  async execute(ctx) {
    const target = ctx.getUser('member') ?? ctx.user;

    // Looking at someone else's record is a moderator action.
    if (
      target.id !== ctx.user.id &&
      !ctx.member.permissions.has(PermissionsBitField.Flags.ModerateMembers)
    ) {
      return ctx.reply({
        embeds: [embeds.error('You can only view your own warnings.')],
        ephemeral: true,
      });
    }

    const entries = getWarnings(ctx.guild.id, target.id);

    if (!entries.length) {
      return ctx.reply({
        embeds: [embeds.success(`**${target.tag}** has a clean record.`)],
      });
    }

    const recent = entries.slice(-15).reverse();
    const lines = recent.map(
      (e) =>
        `\`${e.id}\` — ${truncate(e.reason, 120)}\n` +
        `<@${e.moderatorId}> · ${timestamp(e.at)}`,
    );

    const embed = embeds
      .warning(lines.join('\n\n'), `Warnings for ${target.tag}`)
      .setThumbnail(target.displayAvatarURL())
      .setFooter({
        text:
          `${entries.length} total` +
          (entries.length > recent.length ? ` · showing the ${recent.length} most recent` : '') +
          ' · remove one with /clearwarnings',
      });

    return ctx.reply({ embeds: [embed] });
  },
};
