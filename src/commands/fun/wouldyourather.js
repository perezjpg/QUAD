'use strict';

const {
  SlashCommandBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ComponentType,
} = require('discord.js');
const embeds = require('../../core/embeds');
const prompts = require('../../data/wyr');
const { pick } = require('../../core/util');

const VOTE_TIME_MS = 60_000;
const BAR_LENGTH = 12;

function bar(share) {
  const filled = Math.round(share * BAR_LENGTH);
  return '█'.repeat(filled) + '░'.repeat(BAR_LENGTH - filled);
}

function scoreboard(options, votes) {
  const counts = [0, 0];
  for (const choice of votes.values()) counts[choice] += 1;
  const total = counts[0] + counts[1];

  const lines = options.map((option, index) => {
    const share = total ? counts[index] / total : 0;
    return `**${index === 0 ? '🅰️' : '🅱️'} ${option}**\n\`${bar(share)}\` ${counts[index]} · ${Math.round(share * 100)}%`;
  });

  return { text: lines.join('\n\n'), total };
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('wouldyourather')
    .setDescription('An impossible choice, put to the server'),

  aliases: ['wyr'],
  category: 'fun',
  cooldown: 10,

  async execute(ctx) {
    const options = pick(prompts);
    /** userId → 0 or 1, so nobody can stuff the ballot. */
    const votes = new Map();

    const row = (disabled) =>
      new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId('wyr:0')
          .setLabel('A')
          .setEmoji('🅰️')
          .setStyle(ButtonStyle.Primary)
          .setDisabled(disabled),
        new ButtonBuilder()
          .setCustomId('wyr:1')
          .setLabel('B')
          .setEmoji('🅱️')
          .setStyle(ButtonStyle.Secondary)
          .setDisabled(disabled),
      );

    const render = (closed) => {
      const { text, total } = scoreboard(options, votes);
      return embeds
        .info(text, '🤔 Would you rather…')
        .setFooter({
          text: closed
            ? `Final — ${total} vote${total === 1 ? '' : 's'}`
            : `${total} vote${total === 1 ? '' : 's'} · ${VOTE_TIME_MS / 1000}s to choose`,
        });
    };

    const message = await ctx.reply({ embeds: [render(false)], components: [row(false)] });

    const collector = message.createMessageComponentCollector({
      componentType: ComponentType.Button,
      time: VOTE_TIME_MS,
      filter: (i) => i.customId.startsWith('wyr:'),
    });

    collector.on('collect', async (interaction) => {
      votes.set(interaction.user.id, Number(interaction.customId.split(':')[1]));
      await interaction.update({ embeds: [render(false)], components: [row(false)] }).catch(() => {});
    });

    collector.on('end', () => {
      ctx.editReply({ embeds: [render(true)], components: [row(true)] }).catch(() => {});
    });
  },
};
