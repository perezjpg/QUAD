'use strict';

const { SlashCommandBuilder } = require('discord.js');
const embeds = require('../../core/embeds');
const { requireSharedPlayer, requireDJ } = require('../../music/manager');

const LABELS = {
  off: '➡️ Looping is **off** — the queue plays through once.',
  track: '🔂 Looping **the current track**.',
  queue: '🔁 Looping **the whole queue**.',
};

module.exports = {
  data: new SlashCommandBuilder()
    .setName('loop')
    .setDescription('Repeat the current track or the whole queue')
    .addStringOption((o) =>
      o
        .setName('mode')
        .setDescription('What to repeat (leave empty to cycle)')
        .addChoices(
          { name: 'Off', value: 'off' },
          { name: 'Current track', value: 'track' },
          { name: 'Whole queue', value: 'queue' },
        ),
    ),

  aliases: ['repeat'],
  category: 'music',

  async execute(ctx) {
    const player = requireSharedPlayer(ctx);
    requireDJ(ctx, player);

    const mode = ctx.getString('mode');
    const applied = mode ? player.setLoop(mode) : player.cycleLoop();

    return ctx.reply({ embeds: [embeds.music(LABELS[applied])] });
  },
};
