'use strict';

const { SlashCommandBuilder } = require('discord.js');
const embeds = require('../../core/embeds');
const { requireSharedPlayer, requireDJ } = require('../../music/manager');
const { FILTERS } = require('../../music/player');

const LABELS = {
  bassboost: 'Bass boost',
  nightcore: 'Nightcore',
  vaporwave: 'Vaporwave',
  '8d': '8D',
  treble: 'Treble',
  karaoke: 'Karaoke',
  earrape: 'Earrape',
};

module.exports = {
  data: new SlashCommandBuilder()
    .setName('filter')
    .setDescription('Apply an audio effect to playback')
    .addStringOption((o) =>
      o
        .setName('effect')
        .setDescription('Which effect, or "off" to clear it')
        .addChoices(
          { name: 'Off', value: 'off' },
          ...Object.keys(FILTERS).map((key) => ({ name: LABELS[key] ?? key, value: key })),
        ),
    ),

  aliases: ['fx', 'effect'],
  category: 'music',
  cooldown: 5,

  async execute(ctx) {
    const player = requireSharedPlayer(ctx);
    requireDJ(ctx, player);

    const choice = ctx.getString('effect');

    // No argument just reports what is on.
    if (!choice) {
      return ctx.reply({
        embeds: [
          embeds.music(
            player.filter
              ? `**${LABELS[player.filter] ?? player.filter}** is active. Use \`/filter off\` to clear it.`
              : `No effect is active. Available: ${Object.keys(FILTERS).join(', ')}.`,
            '🎛️ Filter',
          ),
        ],
      });
    }

    // Rebuilding the stream takes a moment, so do not sit on the 3s window.
    await ctx.deferReply();
    await player.setFilter(choice === 'off' ? null : choice);

    return ctx.editReply({
      embeds: [
        embeds.music(
          player.filter
            ? `**${LABELS[player.filter] ?? player.filter}** applied — the track restarted where it left off.`
            : 'Effects cleared.',
          '🎛️ Filter',
        ),
      ],
    });
  },
};
