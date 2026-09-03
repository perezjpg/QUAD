'use strict';

const { SlashCommandBuilder } = require('discord.js');
const embeds = require('../../core/embeds');
const { requireSharedPlayer, requireDJ } = require('../../music/manager');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('stop')
    .setDescription('Stop playback, clear the queue and leave the voice channel'),

  aliases: ['dc', 'disconnect', 'leave'],
  category: 'music',

  async execute(ctx) {
    const player = requireSharedPlayer(ctx);
    requireDJ(ctx, player);

    const channel = player.voiceChannel;
    player.destroy();

    return ctx.reply({
      embeds: [embeds.music(`⏹️ Stopped, cleared the queue and left ${channel}.`)],
    });
  },
};
