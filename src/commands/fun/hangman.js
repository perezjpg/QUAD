'use strict';

const { SlashCommandBuilder } = require('discord.js');
const embeds = require('../../core/embeds');
const words = require('../../data/words');
const { pick } = require('../../core/util');
const { add } = require('../../services/economy');
const { UserError } = require('../../core/errors');

const MAX_WRONG = 6;
const ROUND_TIME_MS = 180_000;
const REWARD = 75;

/** One frame per wrong guess, from empty gallows to a finished figure. */
const STAGES = [
  '  +---+\n      |\n      |\n      |\n     ===',
  '  +---+\n  O   |\n      |\n      |\n     ===',
  '  +---+\n  O   |\n  |   |\n      |\n     ===',
  '  +---+\n  O   |\n /|   |\n      |\n     ===',
  '  +---+\n  O   |\n /|\  |\n      |\n     ===',
  '  +---+\n  O   |\n /|\  |\n /    |\n     ===',
  '  +---+\n  O   |\n /|\  |\n / \  |\n     ===',
];

/** The word with unguessed letters hidden. */
const mask = (word, guessed) =>
  word
    .split('')
    .map((letter) => (guessed.has(letter) ? letter.toUpperCase() : '\_'))
    .join(' ');

function board(word, guessed, wrong, category) {
  const missed = [...guessed].filter((l) => !word.includes(l)).sort();

  return embeds
    .info(
      `\`\`\`\n${STAGES[wrong]}\n\`\`\`\n### ${mask(word, guessed)}`,
      `🪢 Hangman · ${category}`,
    )
    .addFields(
      { name: 'Lives', value: '❤️'.repeat(MAX_WRONG - wrong) || '_none left_', inline: true },
      { name: 'Missed', value: missed.length ? missed.join(', ').toUpperCase() : '_none_', inline: true },
    )
    .setFooter({ text: 'Type a letter, or the whole word, in this channel.' });
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('hangman')
    .setDescription('Guess the word one letter at a time')
    .addStringOption((o) =>
      o
        .setName('category')
        .setDescription('Pick a theme (default: random)')
        .addChoices(...Object.keys(words).map((c) => ({ name: c, value: c }))),
    ),

  category: 'fun',
  cooldown: 10,

  async execute(ctx) {
    const category = ctx.getString('category') ?? pick(Object.keys(words));
    const word = pick(words[category]);

    if (ctx.client.hangmanChannels?.has(ctx.channel.id)) {
      throw new UserError('A game is already running in this channel.');
    }
    ctx.client.hangmanChannels ??= new Set();
    ctx.client.hangmanChannels.add(ctx.channel.id);

    const guessed = new Set();
    let wrong = 0;

    const message = await ctx.reply({ embeds: [board(word, guessed, wrong, category)] });

    const collector = ctx.channel.createMessageCollector({
      time: ROUND_TIME_MS,
      filter: (m) => !m.author.bot && /^[a-z]+$/i.test(m.content.trim()),
    });

    const finish = async (won, byUser) => {
      collector.stop();
      const reveal = won
        ? embeds.success(
            `The word was **${word.toUpperCase()}**.`,
            byUser ? `🎉 ${byUser.username} got it` : '🎉 Solved',
          )
        : embeds.error(`Out of lives. The word was **${word.toUpperCase()}**.`, '💀 Hangman');

      if (won && byUser && ctx.guild) {
        const balance = add(ctx.guild.id, byUser.id, REWARD);
        reveal.setFooter({ text: `+🪙 ${REWARD} · balance ${balance.toLocaleString()}` });
      }
      await message.edit({ embeds: [reveal] }).catch(() => {});
    };

    collector.on('collect', async (guess) => {
      const text = guess.content.trim().toLowerCase();

      // A word-length guess is treated as a solve attempt, not a letter.
      if (text.length > 1) {
        if (text === word) return finish(true, guess.author);
        if (text.length === word.length) {
          wrong += 1;
          if (wrong >= MAX_WRONG) return finish(false);
          await message.edit({ embeds: [board(word, guessed, wrong, category)] }).catch(() => {});
        }
        return;
      }

      if (guessed.has(text)) return;
      guessed.add(text);

      if (!word.includes(text)) wrong += 1;

      const solved = word.split('').every((letter) => guessed.has(letter));
      if (solved) return finish(true, guess.author);
      if (wrong >= MAX_WRONG) return finish(false);

      await message.edit({ embeds: [board(word, guessed, wrong, category)] }).catch(() => {});
    });

    collector.on('end', (_collected, reason) => {
      ctx.client.hangmanChannels?.delete(ctx.channel.id);
      if (reason === 'time') {
        message
          .edit({
            embeds: [embeds.warning(`Nobody finished in time. The word was **${word.toUpperCase()}**.`)],
          })
          .catch(() => {});
      }
    });
  },
};
