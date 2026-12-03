'use strict';

const { SlashCommandBuilder } = require('discord.js');
const embeds = require('../../core/embeds');
const { claimDaily, DAILY_MAX_STREAK } = require('../../services/economy');
const { formatDuration } = require('../../core/util');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('daily')
    .setDescription('Claim your daily coins'),

  category: 'levels',
  cooldown: 3,

  async execute(ctx) {
    const result = claimDaily(ctx.guild.id, ctx.user.id);

    if (!result.claimed) {
      return ctx.reply({
        embeds: [
          embeds.warning(
            `Already claimed. Come back in **${formatDuration(Math.ceil(result.waitMs / 1000))}**.`,
          ),
        ],
        ephemeral: true,
      });
    }

    const embed = embeds
      .success(`You collected **🪙 ${result.amount.toLocaleString()}**.`, '🎁 Daily reward')
      .addFields(
        { name: 'Streak', value: `\`${result.streak} day${result.streak === 1 ? '' : 's'}\``, inline: true },
        { name: 'Balance', value: `\`🪙 ${result.balance.toLocaleString()}\``, inline: true },
      );

    if (result.streak < DAILY_MAX_STREAK) {
      embed.setFooter({ text: `Keep it going — the bonus grows until day ${DAILY_MAX_STREAK}.` });
    } else {
      embed.setFooter({ text: 'Maximum streak bonus. Nicely done.' });
    }

    return ctx.reply({ embeds: [embed] });
  },
};
