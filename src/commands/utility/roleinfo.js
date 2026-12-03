'use strict';

const { SlashCommandBuilder, PermissionsBitField } = require('discord.js');
const embeds = require('../../core/embeds');
const { truncate, timestamp } = require('../../core/util');

/** The permissions worth calling out; the full list is noise. */
const NOTABLE = [
  'Administrator',
  'ManageGuild',
  'ManageRoles',
  'ManageChannels',
  'ManageMessages',
  'BanMembers',
  'KickMembers',
  'ModerateMembers',
  'MentionEveryone',
];

module.exports = {
  data: new SlashCommandBuilder()
    .setName('roleinfo')
    .setDescription('Details about a role')
    .addRoleOption((o) => o.setName('role').setDescription('Which role').setRequired(true)),

  category: 'utility',

  async execute(ctx) {
    const role = ctx.getRole('role', true);
    const notable = NOTABLE.filter((flag) => role.permissions.has(PermissionsBitField.Flags[flag]));

    const embed = embeds
      .blank(role.color || undefined)
      .setTitle(`🎭 ${role.name}`)
      .addFields(
        { name: 'Members', value: `\`${role.members.size}\``, inline: true },
        { name: 'Colour', value: `\`${role.hexColor}\``, inline: true },
        { name: 'Position', value: `\`${role.position}\``, inline: true },
        { name: 'Mentionable', value: role.mentionable ? 'Yes' : 'No', inline: true },
        { name: 'Displayed separately', value: role.hoist ? 'Yes' : 'No', inline: true },
        { name: 'Managed by an app', value: role.managed ? 'Yes' : 'No', inline: true },
        { name: 'Created', value: timestamp(role.createdTimestamp, 'D'), inline: true },
        { name: 'ID', value: `\`${role.id}\``, inline: true },
      );

    embed.addFields({
      name: 'Notable permissions',
      value: notable.length
        ? truncate(notable.map((p) => `\`${p}\``).join(', '), 1000)
        : '_None beyond the basics._',
    });

    if (role.icon) embed.setThumbnail(role.iconURL());

    return ctx.reply({ embeds: [embed] });
  },
};
