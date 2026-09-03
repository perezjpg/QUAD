'use strict';

const { SlashCommandBuilder } = require('discord.js');
const embeds = require('../../core/embeds');
const { requireSharedPlayer, requireDJ } = require('../../music/manager');

module.exports = {
  data: new SlashCommandBuilder().setName('resume').setDescription('Resume a paused track'),

  aliases: ['unpause'],
  category: 'music',

  async execute(ctx) {
    const player = requireSharedPlayer(ctx);
    requireDJ(ctx, player);
    player.resume();

    return ctx.reply({ embeds: [embeds.music(`▶️ Resumed ${player.current.link}.`)] });
  },
};
