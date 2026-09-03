'use strict';

const { SlashCommandBuilder } = require('discord.js');
const embeds = require('../../core/embeds');
const { requireSharedPlayer, requireDJ } = require('../../music/manager');
const { parseDuration, formatDuration } = require('../../core/util');
const { UserError } = require('../../core/errors');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('seek')
    .setDescription('Jump to a position in the current track')
    .addStringOption((o) =>
      o
        .setName('position')
        .setDescription('e.g. 1:30, 90, 2m10s, or +30 / -15 to move relatively')
        .setRequired(true),
    ),

  aliases: ['goto'],
  category: 'music',
  cooldown: 3,

  async execute(ctx) {
    const player = requireSharedPlayer(ctx);
    requireDJ(ctx, player);

    const input = ctx.getString('position', true).trim();
    const relative = /^[+-]/.test(input);
    const seconds = parseDuration(input.replace(/^[+-]/, ''));

    if (seconds === null) {
      throw new UserError(
        'I could not read that position. Try `1:30`, `90`, `2m10s`, or `+30` to jump forward.',
      );
    }

    const target = relative
      ? player.position + (input.startsWith('-') ? -seconds : seconds)
      : seconds;

    if (!player.current.isStream && target >= player.current.duration) {
      throw new UserError(
        `That is past the end of the track (${player.current.durationText}). Use \`/skip\` instead.`,
      );
    }

    await ctx.deferReply();
    const applied = await player.seek(target);

    return ctx.editReply({
      embeds: [
        embeds.music(
          `⏩ Jumped to \`${formatDuration(applied)}\` in ${player.current.link}.`,
        ),
      ],
    });
  },
};
