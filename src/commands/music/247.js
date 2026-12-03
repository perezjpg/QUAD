'use strict';

const { SlashCommandBuilder } = require('discord.js');
const embeds = require('../../core/embeds');
const { requireSharedPlayer, requireDJ } = require('../../music/manager');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('247')
    .setDescription('Keep me in the voice channel instead of leaving when idle')
    .addBooleanOption((o) => o.setName('enabled').setDescription('On or off (default: toggle)')),

  aliases: ['24-7', 'stay'],
  category: 'music',
  cooldown: 5,

  async execute(ctx) {
    const player = requireSharedPlayer(ctx);
    requireDJ(ctx, player);

    const wanted = ctx.getBoolean('enabled') ?? !player.stayConnected;
    player.stayConnected = wanted;

    // Turning it off mid-silence should start the countdown immediately, and
    // turning it on should cancel one already running.
    player.onVoiceMembersChanged();

    return ctx.reply({
      embeds: [
        embeds.music(
          wanted
            ? 'I will stay in the voice channel even with nothing playing.'
            : 'Back to normal — I will leave after a spell of silence.',
          wanted ? '📌 24/7 on' : '📌 24/7 off',
        ),
      ],
    });
  },
};
