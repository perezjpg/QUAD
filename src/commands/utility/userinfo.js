'use strict';

const { SlashCommandBuilder } = require('discord.js');
const embeds = require('../../core/embeds');
const { timestamp, truncate } = require('../../core/util');
const { getWarnings } = require('../../services/moderation');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('userinfo')
    .setDescription('Show details about a member')
    .addUserOption((o) => o.setName('member').setDescription('Who (defaults to you)')),

  aliases: ['user', 'whois', 'ui'],
  category: 'utility',

  async execute(ctx) {
    const user = ctx.getUser('member') ?? ctx.user;
    const member =
      ctx.getMember('member') ??
      (user.id === ctx.user.id
        ? ctx.member
        : await ctx.guild.members.fetch(user.id).catch(() => null));

    const embed = embeds
      .info('', user.tag)
      .setThumbnail(user.displayAvatarURL({ size: 256 }))
      .addFields(
        { name: 'User ID', value: `\`${user.id}\``, inline: true },
        { name: 'Account created', value: timestamp(user.createdAt, 'D'), inline: true },
        { name: 'Bot', value: user.bot ? 'Yes' : 'No', inline: true },
      );

    if (member) {
      const roles = member.roles.cache
        .filter((r) => r.id !== ctx.guild.id)
        .sort((a, b) => b.position - a.position)
        .map((r) => `${r}`);

      embed.addFields(
        {
          name: 'Joined server',
          value: member.joinedAt ? timestamp(member.joinedAt, 'D') : 'Unknown',
          inline: true,
        },
        { name: 'Nickname', value: member.nickname || '_none_', inline: true },
        {
          name: 'Highest role',
          value: member.roles.highest.id === ctx.guild.id ? '_none_' : `${member.roles.highest}`,
          inline: true,
        },
        {
          name: `Roles (${roles.length})`,
          value: roles.length ? truncate(roles.join(' '), 1000) : '_none_',
        },
      );

      if (member.isCommunicationDisabled()) {
        embed.addFields({
          name: '🔇 Timed out until',
          value: timestamp(member.communicationDisabledUntil),
        });
      }

      const warnCount = getWarnings(ctx.guild.id, user.id).length;
      if (warnCount) {
        embed.addFields({ name: 'Warnings', value: `${warnCount}`, inline: true });
      }

      if (member.displayHexColor !== '#000000') embed.setColor(member.displayColor);
    } else {
      embed.setFooter({ text: 'This user is not in the server.' });
    }

    return ctx.reply({ embeds: [embed] });
  },
};
