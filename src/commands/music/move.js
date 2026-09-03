'use strict';

const { SlashCommandBuilder } = require('discord.js');
const embeds = require('../../core/embeds');
const { requireSharedPlayer, requireDJ } = require('../../music/manager');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('move')
    .setDescription('Move a queued track to a different position')
    .addIntegerOption((o) =>
      o.setName('from').setDescription('Current position').setRequired(true).setMinValue(1),
    )
    .addIntegerOption((o) =>
      o.setName('to').setDescription('New position').setRequired(true).setMinValue(1),
    ),

  aliases: ['mv'],
  category: 'music',

  async execute(ctx) {
    const player = requireSharedPlayer(ctx);
    requireDJ(ctx, player);

    const from = ctx.getInteger('from', true);
    const to = ctx.getInteger('to', true);
    const track = player.move(from, to);

    return ctx.reply({
      embeds: [embeds.music(`↕️ Moved ${track.link} from position **${from}** to **${to}**.`)],
    });
  },
};
