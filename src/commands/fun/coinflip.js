'use strict';

const { SlashCommandBuilder } = require('discord.js');
const embeds = require('../../core/embeds');
const { randomInt } = require('../../core/util');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('coinflip')
    .setDescription('Flip a coin')
    .addIntegerOption((o) =>
      o
        .setName('count')
        .setDescription('Flip several at once (up to 100)')
        .setMinValue(1)
        .setMaxValue(100),
    ),

  aliases: ['flip', 'coin'],
  category: 'fun',
  guildOnly: false,

  async execute(ctx) {
    const count = ctx.getInteger('count') ?? 1;

    if (count === 1) {
      const heads = randomInt(0, 1) === 0;
      return ctx.reply({
        embeds: [embeds.info(`🪙 It landed on **${heads ? 'heads' : 'tails'}**.`)],
      });
    }

    let heads = 0;
    for (let i = 0; i < count; i++) if (randomInt(0, 1) === 0) heads += 1;
    const tails = count - heads;

    return ctx.reply({
      embeds: [
        embeds
          .info(`🪙 **${heads}** heads · **${tails}** tails`, `${count} coin flips`)
          .setFooter({ text: `${((heads / count) * 100).toFixed(0)}% heads` }),
      ],
    });
  },
};
