'use strict';

const { SlashCommandBuilder, PermissionsBitField, ChannelType } = require('discord.js');
const embeds = require('../../core/embeds');
const { UserError } = require('../../core/errors');
const shield = require('../../services/shield');
const verification = require('../../services/verification');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('verify')
    .setDescription('A verify button that gives new members access')
    .addSubcommand((s) =>
      s
        .setName('setup')
        .setDescription('Post the verify panel')
        .addChannelOption((o) =>
          o
            .setName('channel')
            .setDescription('Where to post it')
            .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
            .setRequired(true),
        )
        .addRoleOption((o) => o.setName('role').setDescription('Role members get when verified').setRequired(true))
        .addBooleanOption((o) => o.setName('captcha').setDescription('Ask a quick math question (default: yes)'))
        .addIntegerOption((o) =>
          o.setName('min_account_days').setDescription('Refuse accounts younger than this (default: 0)').setMinValue(0).setMaxValue(365),
        )
        .addStringOption((o) => o.setName('message').setDescription('Your own text for the panel')),
    )
    .addSubcommand((s) => s.setName('off').setDescription('Stop verifying (the panel button stops working)')),

  category: 'moderation',
  greedy: { setup: 'message' },
  userPermissions: [PermissionsBitField.Flags.ManageGuild],
  botPermissions: [PermissionsBitField.Flags.ManageRoles],

  async execute(ctx) {
    if (ctx.getSubcommand() === 'off') {
      shield.update(ctx.guild.id, (s) => {
        s.verification.roleId = null;
        s.verification.channelId = null;
      });
      return ctx.reply({ embeds: [embeds.success('Verification is off. You can delete the old panel message.')] });
    }

    const channel = ctx.getChannel('channel', true);
    const role = ctx.getRole('role', true);
    const problem = verification.roleProblem(ctx.guild, role);
    if (problem) throw new UserError(problem);
    if (role.id === ctx.guild.id) throw new UserError('Pick a real role, not @everyone.');
    if (!channel.permissionsFor(ctx.guild.members.me)?.has(PermissionsBitField.Flags.SendMessages)) {
      throw new UserError(`I cannot post in ${channel}.`);
    }

    const settings = shield.update(ctx.guild.id, (s) => {
      s.verification.channelId = channel.id;
      s.verification.roleId = role.id;
      s.verification.captcha = ctx.getBoolean('captcha') ?? true;
      s.verification.minAccountDays = ctx.getInteger('min_account_days') ?? 0;
    }).verification;

    await channel.send(verification.panel(ctx.guild, { text: ctx.getString('message') }));

    return ctx.reply({
      embeds: [
        embeds
          .success(`Verify panel posted in ${channel}. Verified members get ${role}.`)
          .addFields(
            { name: 'Captcha', value: settings.captcha ? 'On' : 'Off', inline: true },
            { name: 'Minimum account age', value: `${settings.minAccountDays} days`, inline: true },
            {
              name: 'Next step',
              value:
                'Hide your other channels from **@everyone** and allow them for ' +
                `${role}, so only verified members can see them.`,
            },
          ),
      ],
    });
  },
};
