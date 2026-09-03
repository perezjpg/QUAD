'use strict';

const { SlashCommandBuilder } = require('discord.js');
const embeds = require('../../core/embeds');
const { requireSharedPlayer, requireDJ } = require('../../music/manager');

module.exports = {
  data: new SlashCommandBuilder().setName('pause').setDescription('Pause the current track'),

  category: 'music',

  async execute(ctx) {
    const player = requireSharedPlayer(ctx);
    requireDJ(ctx, player);
    player.pause();

    return ctx.reply({
      embeds: [embeds.music(`⏸️ Paused ${player.current.link}. Use \`/resume\` to continue.`)],
    });
  },
};
