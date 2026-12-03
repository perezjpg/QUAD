'use strict';

const { SlashCommandBuilder } = require('discord.js');
const { TABLES } = require('../../services/interactions');
const { findCommand } = require('../../handlers/commands');
const { UserError } = require('../../core/errors');

// Every social action (hug, pat, bonk...) as one slash command, so they do not
// each use up one of Discord's 100 slash slots. !hug and friends still work.
const ACTIONS = Object.keys(TABLES.en);

module.exports = {
  data: new SlashCommandBuilder()
    .setName('interact')
    .setDescription('Hug, pat, bonk, high five and more')
    .addStringOption((o) =>
      o
        .setName('action')
        .setDescription('What to do')
        .setRequired(true)
        .addChoices(...ACTIONS.map((a) => ({ name: a, value: a }))),
    )
    .addUserOption((o) => o.setName('member').setDescription('Who to do it to').setRequired(true)),

  aliases: ['act'],
  category: 'social',
  cooldown: 3,

  async execute(ctx) {
    const action = ctx.getString('action', true);
    const command = findCommand(ctx.client, action);
    if (!command?.interaction) throw new UserError(`Unknown action \`${action}\`.`);
    return command.execute(ctx);
  },
};
