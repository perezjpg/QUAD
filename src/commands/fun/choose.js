'use strict';

const { SlashCommandBuilder } = require('discord.js');
const embeds = require('../../core/embeds');
const { pick, truncate } = require('../../core/util');
const { UserError } = require('../../core/errors');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('choose')
    .setDescription('Let the bot pick one of your options')
    .addStringOption((o) =>
      o
        .setName('options')
        .setDescription('Your choices, separated by | or commas')
        .setRequired(true),
    ),

  aliases: ['pick', 'decide'],
  category: 'fun',
  greedy: 'options',
  guildOnly: false,

  async execute(ctx) {
    const raw = ctx.getString('options', true);
    const separator = raw.includes('|') ? '|' : ',';

    const options = raw
      .split(separator)
      .map((s) => s.trim())
      .filter(Boolean);

    if (options.length < 2) {
      throw new UserError('Give me at least two options, separated by `|` or commas.');
    }

    return ctx.reply({
      embeds: [
        embeds
          .info(`I pick **${truncate(pick(options), 200)}**`, '🤔 Decision made')
          .setFooter({ text: `Chosen from ${options.length} options` }),
      ],
    });
  },
};
