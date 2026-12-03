'use strict';

const {
  SlashCommandBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ComponentType,
} = require('discord.js');
const embeds = require('../../core/embeds');
const { UserError } = require('../../core/errors');
const { add } = require('../../services/economy');

const MARKS = ['❌', '⭕'];
const TURN_STYLES = [ButtonStyle.Danger, ButtonStyle.Primary];
const GAME_TIME_MS = 300_000;
const REWARD = 40;

const LINES = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6],
];

/** The winning line, or null while the game is still open. */
function findWin(board) {
  return LINES.find(([a, b, c]) => board[a] !== null && board[a] === board[b] && board[b] === board[c]) ?? null;
}

function grid(board, disabled, winning = null) {
  return [0, 3, 6].map((start) =>
    new ActionRowBuilder().addComponents(
      [0, 1, 2].map((offset) => {
        const index = start + offset;
        const mark = board[index];
        const button = new ButtonBuilder()
          .setCustomId(`ttt:${index}`)
          .setDisabled(disabled || mark !== null)
          .setStyle(mark === null ? ButtonStyle.Secondary : TURN_STYLES[mark]);

        if (mark === null) button.setLabel('\u200b');
        else button.setEmoji(MARKS[mark]);

        // Highlight the line that ended it.
        if (winning?.includes(index)) button.setStyle(ButtonStyle.Success);
        return button;
      }),
    ),
  );
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('tictactoe')
    .setDescription('Challenge someone to noughts and crosses')
    .addUserOption((o) => o.setName('opponent').setDescription('Who to play').setRequired(true)),

  aliases: ['ttt'],
  category: 'fun',
  cooldown: 10,

  async execute(ctx) {
    const opponent = ctx.getUser('opponent', true);

    if (opponent.id === ctx.user.id) throw new UserError('You need someone else to play against.');
    if (opponent.bot) throw new UserError('Bots do not play. Pick a person.');

    const players = [ctx.user, opponent];
    const board = Array(9).fill(null);
    let turn = 0;

    const header = (note) =>
      embeds
        .info(
          `${MARKS[0]} ${players[0]} versus ${MARKS[1]} ${players[1]}\n\n${note}`,
          '⭕ Tic-tac-toe',
        )
        .setFooter({ text: 'Five minutes to finish.' });

    const message = await ctx.reply({
      embeds: [header(`${MARKS[turn]} ${players[turn]}, your move.`)],
      components: grid(board, false),
    });

    const collector = message.createMessageComponentCollector({
      componentType: ComponentType.Button,
      time: GAME_TIME_MS,
      filter: (i) => i.customId.startsWith('ttt:'),
    });

    collector.on('collect', async (interaction) => {
      if (interaction.user.id !== players[turn].id) {
        const theirs = players.some((p) => p.id === interaction.user.id);
        return interaction
          .reply({
            embeds: [
              embeds.error(theirs ? 'Not your turn yet.' : 'You are not in this game.'),
            ],
            ephemeral: true,
          })
          .catch(() => {});
      }

      const cell = Number(interaction.customId.split(':')[1]);
      if (board[cell] !== null) return interaction.deferUpdate().catch(() => {});

      board[cell] = turn;
      const winning = findWin(board);
      const full = board.every((c) => c !== null);

      if (winning || full) {
        collector.stop();

        let note;
        if (winning) {
          note = `${MARKS[turn]} ${players[turn]} wins.`;
          if (ctx.guild) {
            const balance = add(ctx.guild.id, players[turn].id, REWARD);
            note += `\n\n+🪙 ${REWARD} · balance ${balance.toLocaleString()}`;
          }
        } else {
          note = 'A draw. Nobody wins, everybody loses.';
        }

        return interaction
          .update({ embeds: [header(note)], components: grid(board, true, winning) })
          .catch(() => {});
      }

      turn = 1 - turn;
      await interaction
        .update({
          embeds: [header(`${MARKS[turn]} ${players[turn]}, your move.`)],
          components: grid(board, false),
        })
        .catch(() => {});
    });

    collector.on('end', (_collected, reason) => {
      if (reason !== 'time') return;
      ctx
        .editReply({
          embeds: [header('Nobody finished in time.')],
          components: grid(board, true),
        })
        .catch(() => {});
    });
  },
};
