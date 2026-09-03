'use strict';

const { SlashCommandBuilder } = require('discord.js');
const config = require('../../config');
const embeds = require('../../core/embeds');
const { pick } = require('../../core/util');

const MOVES = ['rock', 'paper', 'scissors'];
const EMOJI = { rock: '🪨', paper: '📄', scissors: '✂️' };
const BEATS = { rock: 'scissors', paper: 'rock', scissors: 'paper' };

module.exports = {
  data: new SlashCommandBuilder()
    .setName('rps')
    .setDescription('Play rock, paper, scissors against the bot')
    .addStringOption((o) =>
      o
        .setName('move')
        .setDescription('Your move')
        .setRequired(true)
        .addChoices(
          { name: 'Rock', value: 'rock' },
          { name: 'Paper', value: 'paper' },
          { name: 'Scissors', value: 'scissors' },
        ),
    ),

  aliases: ['rockpaperscissors'],
  category: 'fun',
  guildOnly: false,

  async execute(ctx) {
    const player = ctx.getString('move', true);
    const bot = pick(MOVES);

    const outcome =
      player === bot ? 'draw' : BEATS[player] === bot ? 'win' : 'loss';

    const text = {
      draw: 'We tied.',
      win: 'You win!',
      loss: 'I win!',
    }[outcome];

    const color = {
      draw: config.colors.warning,
      win: config.colors.success,
      loss: config.colors.error,
    }[outcome];

    return ctx.reply({
      embeds: [
        embeds
          .blank(color)
          .setTitle(text)
          .setDescription(
            `You played ${EMOJI[player]} **${player}**\nI played ${EMOJI[bot]} **${bot}**`,
          ),
      ],
    });
  },
};
