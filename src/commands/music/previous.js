'use strict';

const { SlashCommandBuilder } = require('discord.js');
const embeds = require('../../core/embeds');
const { requireSharedPlayer, requireDJ } = require('../../music/manager');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('previous')
    .setDescription('Go back to the track that played before this one'),

  aliases: ['prev', 'back'],
  category: 'music',

  async execute(ctx) {
    const player = requireSharedPlayer(ctx);
    requireDJ(ctx, player);

    const track = await player.previous();

    return ctx.reply({ embeds: [embeds.music(`⏮️ Going back to ${track.link}.`)] });
  },
};
