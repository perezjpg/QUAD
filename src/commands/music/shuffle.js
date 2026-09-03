'use strict';

const { SlashCommandBuilder } = require('discord.js');
const embeds = require('../../core/embeds');
const { requireSharedPlayer, requireDJ } = require('../../music/manager');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('shuffle')
    .setDescription('Randomise the order of the queued tracks'),

  aliases: ['mix'],
  category: 'music',

  async execute(ctx) {
    const player = requireSharedPlayer(ctx);
    requireDJ(ctx, player);
    const count = player.shuffleQueue();

    return ctx.reply({ embeds: [embeds.music(`🔀 Shuffled **${count}** queued tracks.`)] });
  },
};
