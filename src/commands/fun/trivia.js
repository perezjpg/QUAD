'use strict';

const {
  SlashCommandBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ComponentType,
} = require('discord.js');
const embeds = require('../../core/embeds');
const questions = require('../../data/trivia');
const { pick, shuffle } = require('../../core/util');
const { add } = require('../../services/economy');

const LETTERS = ['A', 'B', 'C', 'D'];
const ANSWER_TIME_MS = 25_000;
const REWARD = 50;

function buildRow(disabled, correctIndex = null, chosenIndex = null) {
  return new ActionRowBuilder().addComponents(
    LETTERS.map((letter, index) => {
      const button = new ButtonBuilder()
        .setCustomId(`trivia:${index}`)
        .setLabel(letter)
        .setDisabled(disabled)
        .setStyle(ButtonStyle.Secondary);

      // Once it is over, colour the right answer green and a wrong pick red.
      if (correctIndex !== null) {
        if (index === correctIndex) button.setStyle(ButtonStyle.Success);
        else if (index === chosenIndex) button.setStyle(ButtonStyle.Danger);
      }
      return button;
    }),
  );
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('trivia')
    .setDescription('A multiple-choice question — first correct answer wins coins'),

  aliases: ['quiz'],
  category: 'fun',
  cooldown: 10,

  async execute(ctx) {
    const question = pick(questions);

    // Shuffle so the right answer is not always in the same place, then find
    // where it landed.
    const correctText = question.answers[question.correct];
    const answers = shuffle([...question.answers]);
    const correctIndex = answers.indexOf(correctText);

    const embed = embeds
      .info(
        `**${question.question}**\n\n` +
          answers.map((answer, i) => `**${LETTERS[i]}.** ${answer}`).join('\n'),
        `🧠 ${question.category}`,
      )
      .setFooter({ text: `First correct answer wins 🪙 ${REWARD} · ${ANSWER_TIME_MS / 1000}s` });

    const message = await ctx.reply({ embeds: [embed], components: [buildRow(false)] });

    const collector = message.createMessageComponentCollector({
      componentType: ComponentType.Button,
      time: ANSWER_TIME_MS,
      filter: (i) => i.customId.startsWith('trivia:'),
    });

    let answered = false;

    collector.on('collect', async (interaction) => {
      const chosen = Number(interaction.customId.split(':')[1]);
      const right = chosen === correctIndex;

      // A wrong guess only knocks that person out; the round stays open.
      if (!right) {
        return interaction
          .reply({
            embeds: [embeds.error(`**${LETTERS[chosen]}** is not it. Someone else can still take it.`)],
            ephemeral: true,
          })
          .catch(() => {});
      }

      answered = true;
      collector.stop();

      const balance = ctx.guild ? add(ctx.guild.id, interaction.user.id, REWARD) : null;

      await interaction
        .update({
          embeds: [
            embeds
              .success(
                `${interaction.user} got it — **${correctText}**.`,
                `✅ ${question.category}`,
              )
              .setDescription(
                `**${question.question}**\n\n${interaction.user} answered **${LETTERS[correctIndex]}. ${correctText}**`,
              )
              .setFooter({
                text: balance === null
                  ? 'Well done.'
                  : `+🪙 ${REWARD} · balance ${balance.toLocaleString()}`,
              }),
          ],
          components: [buildRow(true, correctIndex, chosen)],
        })
        .catch(() => {});
    });

    collector.on('end', () => {
      if (answered) return;
      ctx
        .editReply({
          embeds: [
            embed
              .setDescription(
                `**${question.question}**\n\nNobody got it. The answer was **${LETTERS[correctIndex]}. ${correctText}**.`,
              )
              .setFooter({ text: 'Out of time.' }),
          ],
          components: [buildRow(true, correctIndex)],
        })
        .catch(() => {});
    });
  },
};
