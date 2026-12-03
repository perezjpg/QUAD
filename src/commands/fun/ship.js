'use strict';

const { SlashCommandBuilder } = require('discord.js');
const embeds = require('../../core/embeds');

const BAR_LENGTH = 14;

/**
 * A stable score for a pair. Deterministic on purpose — shipping the same two
 * people twice should not give a different answer, or the joke stops working.
 * Order-independent, so A+B matches B+A.
 */
function score(idA, idB) {
  const [low, high] = [idA, idB].sort();
  let hash = 0;
  for (const char of `${low}:${high}`) {
    hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  }
  return hash % 101;
}

/** First half of one name welded to the second half of the other. */
function shipName(a, b) {
  return a.slice(0, Math.ceil(a.length / 2)) + b.slice(Math.floor(b.length / 2));
}

function verdict(percent) {
  if (percent >= 90) return { emoji: '💞', text: 'Written in the stars.' };
  if (percent >= 70) return { emoji: '💖', text: 'Genuinely promising.' };
  if (percent >= 50) return { emoji: '💗', text: 'There is something here.' };
  if (percent >= 30) return { emoji: '💛', text: 'Better as friends.' };
  if (percent >= 10) return { emoji: '💔', text: 'Rocky, at best.' };
  return { emoji: '🖤', text: 'Absolutely not.' };
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('ship')
    .setDescription('Scientifically measure two people’s compatibility')
    .addUserOption((o) => o.setName('first').setDescription('First person').setRequired(true))
    .addUserOption((o) => o.setName('second').setDescription('Second person (default: you)')),

  category: 'fun',
  cooldown: 3,

  async execute(ctx) {
    const first = ctx.getUser('first', true);
    const second = ctx.getUser('second') ?? ctx.user;

    const percent = first.id === second.id ? 100 : score(first.id, second.id);
    const filled = Math.round((percent / 100) * BAR_LENGTH);
    const { emoji, text } = first.id === second.id
      ? { emoji: '🪞', text: 'Self-love is important.' }
      : verdict(percent);

    const embed = embeds
      .info(
        `**${first.username}** ${emoji} **${second.username}**\n\n` +
          `### ${percent}%\n\`${'█'.repeat(filled)}${'░'.repeat(BAR_LENGTH - filled)}\`\n\n${text}`,
        `💘 ${shipName(first.username, second.username)}`,
      )
      .setThumbnail(second.displayAvatarURL());

    return ctx.reply({ embeds: [embed] });
  },
};
