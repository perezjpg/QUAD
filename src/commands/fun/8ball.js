'use strict';

const { SlashCommandBuilder } = require('discord.js');
const embeds = require('../../core/embeds');
const { pick, truncate } = require('../../core/util');

const ANSWERS = [
  // positive
  'It is certain.', 'Without a doubt.', 'Yes — definitely.', 'You may rely on it.',
  'As I see it, yes.', 'Most likely.', 'Outlook good.', 'Signs point to yes.',
  // non-committal
  'Reply hazy, try again.', 'Ask again later.', 'Better not tell you now.',
  'Cannot predict now.', 'Concentrate and ask again.',
  // negative
  'Don\'t count on it.', 'My reply is no.', 'My sources say no.',
  'Outlook not so good.', 'Very doubtful.',
];

module.exports = {
  data: new SlashCommandBuilder()
    .setName('8ball')
    .setDescription('Ask the magic 8-ball a yes/no question')
    .addStringOption((o) =>
      o.setName('question').setDescription('Your question').setRequired(true),
    ),

  aliases: ['8b', 'eightball'],
  category: 'fun',
  greedy: 'question',
  guildOnly: false,

  async execute(ctx) {
    const question = ctx.getString('question', true);

    return ctx.reply({
      embeds: [
        embeds
          .info(`🎱 ${pick(ANSWERS)}`, 'The magic 8-ball says…')
          .addFields({ name: 'You asked', value: truncate(question, 250) }),
      ],
    });
  },
};
