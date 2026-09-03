'use strict';

const { SlashCommandBuilder } = require('discord.js');
const embeds = require('../../core/embeds');
const { requirePlayer, requireSharedPlayer, requireDJ } = require('../../music/manager');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('volume')
    .setDescription('Show or change the playback volume')
    .addIntegerOption((o) =>
      o
        .setName('level')
        .setDescription('0-200 percent (100 is normal)')
        .setMinValue(0)
        .setMaxValue(200),
    ),

  aliases: ['vol', 'v'],
  category: 'music',

  async execute(ctx) {
    const level = ctx.getInteger('level');

    if (level === null) {
      const player = requirePlayer(ctx);
      return ctx.reply({ embeds: [embeds.music(`🔊 Volume is **${player.volume}%**.`)] });
    }

    const player = requireSharedPlayer(ctx);
    requireDJ(ctx, player);
    const applied = player.setVolume(level);

    const icon = applied === 0 ? '🔇' : applied < 50 ? '🔈' : applied <= 100 ? '🔉' : '🔊';
    const warning = applied > 150 ? '\n_Above 150% can clip and distort._' : '';

    return ctx.reply({ embeds: [embeds.music(`${icon} Volume set to **${applied}%**.${warning}`)] });
  },
};
