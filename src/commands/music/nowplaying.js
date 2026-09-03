'use strict';

const { SlashCommandBuilder } = require('discord.js');
const { requirePlayer } = require('../../music/manager');
const { formatDuration, progressBar } = require('../../core/util');
const { UserError } = require('../../core/errors');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('nowplaying')
    .setDescription('Show the track that is playing right now'),

  aliases: ['np', 'current'],
  category: 'music',

  async execute(ctx) {
    const player = requirePlayer(ctx);
    if (!player.current) throw new UserError('Nothing is playing right now.');

    const track = player.current;
    const embed = player.nowPlayingEmbed();

    if (!track.isStream) {
      embed.addFields({
        name: 'Progress',
        value: `\`${formatDuration(player.position)}\` ${progressBar(
          player.position,
          track.duration,
        )} \`${track.durationText}\``,
      });
    }
    if (player.paused) embed.setTitle('⏸️ Paused');

    return ctx.reply({ embeds: [embed] });
  },
};
