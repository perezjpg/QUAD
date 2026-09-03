'use strict';

const { SlashCommandBuilder } = require('discord.js');
const embeds = require('../../core/embeds');
const { requireSharedPlayer, requireDJ } = require('../../music/manager');
const { UserError } = require('../../core/errors');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('clear')
    .setDescription('Empty the queue without stopping the current track'),

  aliases: ['clearqueue', 'cq'],
  category: 'music',

  async execute(ctx) {
    const player = requireSharedPlayer(ctx);
    requireDJ(ctx, player);

    const count = player.clearQueue();
    if (!count) throw new UserError('The queue is already empty.');

    return ctx.reply({
      embeds: [
        embeds.music(
          `🧹 Cleared **${count}** track${count === 1 ? '' : 's'}. The current one keeps playing.`,
        ),
      ],
    });
  },
};
