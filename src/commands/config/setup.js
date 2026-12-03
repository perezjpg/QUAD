'use strict';

const { SlashCommandBuilder, PermissionsBitField } = require('discord.js');
const dashboard = require('../../services/dashboard');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('setup')
    .setDescription('Set QUAD up in under a minute: quadrants, logs, welcome and autorole'),

  category: 'config',
  userPermissions: [PermissionsBitField.Flags.ManageGuild],

  async execute(ctx) {
    return dashboard.open(ctx, 'quick');
  },
};
