'use strict';

const { SlashCommandBuilder } = require('discord.js');
const embeds = require('../../core/embeds');
const { VIBES } = require('../../data/social');

const BAR_LENGTH = 14;

/**
 * Stable for a given person on a given day, so re-rolling does not work and
 * everyone can compare readings without arguing about it. Rolls over at
 * midnight in whatever timezone the bot is running in.
 */
function readingFor(userId) {
  const today = new Date().toISOString().slice(0, 10);
  let hash = 0;
  for (const char of `${userId}:${today}`) {
    hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  }
  return hash % 101;
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('vibecheck')
    .setDescription('Run today’s official vibe diagnostics on someone')
    .addUserOption((o) => o.setName('member').setDescription('Who to scan (default: you)')),

  aliases: ['vibe'],
  category: 'social',
  cooldown: 3,

  async execute(ctx) {
    const target = ctx.getUser('member') ?? ctx.user;
    const score = readingFor(target.id);
    const band = VIBES.find((v) => score <= v.max) ?? VIBES[VIBES.length - 1];
    const filled = Math.round((score / 100) * BAR_LENGTH);

    const embed = embeds
      .blank(0xb8a5ff)
      .setTitle(`${band.emoji} ${band.label}`)
      .setDescription(
        `**${target.username}** is running at **${score}%** today.\n\n` +
          `\`${'█'.repeat(filled)}${'░'.repeat(BAR_LENGTH - filled)}\`\n\n${band.note}`,
      )
      .setThumbnail(target.displayAvatarURL())
      .setFooter({ text: 'Readings are locked in for the day. No re-rolling.' });

    return ctx.reply({ embeds: [embed] });
  },
};
