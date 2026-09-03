'use strict';

const { SlashCommandBuilder } = require('discord.js');
const embeds = require('../../core/embeds');
const { requireSharedPlayer, requireDJ } = require('../../music/manager');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('skip')
    .setDescription('Skip the current track')
    .addIntegerOption((o) =>
      o
        .setName('count')
        .setDescription('How many tracks to skip (default 1)')
        .setMinValue(1)
        .setMaxValue(100),
    ),

  aliases: ['s', 'next'],
  category: 'music',

  async execute(ctx) {
    const player = requireSharedPlayer(ctx);
    requireDJ(ctx, player);

    const count = ctx.getInteger('count') ?? 1;
    const skipped = player.skip(count);

    const suffix = count > 1 ? ` and ${count - 1} more` : '';
    return ctx.reply({
      embeds: [embeds.music(`⏭️ Skipped ${skipped.link}${suffix}.`)],
    });
  },
};
