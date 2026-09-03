'use strict';

const { SlashCommandBuilder } = require('discord.js');
const embeds = require('../../core/embeds');
const { requireSharedPlayer, requireDJ } = require('../../music/manager');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('remove')
    .setDescription('Remove one track from the queue')
    .addIntegerOption((o) =>
      o
        .setName('position')
        .setDescription('Queue position, as shown by /queue')
        .setRequired(true)
        .setMinValue(1),
    ),

  aliases: ['rm', 'delete'],
  category: 'music',

  async execute(ctx) {
    const player = requireSharedPlayer(ctx);
    requireDJ(ctx, player);

    const removed = player.remove(ctx.getInteger('position', true));

    return ctx.reply({ embeds: [embeds.music(`🗑️ Removed ${removed.link} from the queue.`)] });
  },
};
