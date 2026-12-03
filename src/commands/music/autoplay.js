'use strict';

const { SlashCommandBuilder } = require('discord.js');
const embeds = require('../../core/embeds');
const { requireSharedPlayer, requireDJ } = require('../../music/manager');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('autoplay')
    .setDescription('Keep playing related tracks when the queue runs out')
    .addBooleanOption((o) => o.setName('enabled').setDescription('On or off (default: toggle)')),

  aliases: ['ap', 'radio'],
  category: 'music',
  cooldown: 5,

  async execute(ctx) {
    const player = requireSharedPlayer(ctx);
    requireDJ(ctx, player);

    const wanted = ctx.getBoolean('enabled') ?? !player.autoplay;
    player.autoplay = wanted;

    return ctx.reply({
      embeds: [
        embeds.music(
          wanted
            ? 'When the queue empties I will pull something similar from YouTube’s mix for the last track.'
            : 'Autoplay off — the queue will simply end.',
          wanted ? '🎲 Autoplay on' : '🎲 Autoplay off',
        ),
      ],
    });
  },
};
