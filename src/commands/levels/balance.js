'use strict';

const { SlashCommandBuilder } = require('discord.js');
const embeds = require('../../core/embeds');
const { getAccount, richest } = require('../../services/economy');
const { timestamp } = require('../../core/util');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('balance')
    .setDescription('How many coins you have, or someone else')
    .addUserOption((o) => o.setName('member').setDescription('Whose balance (default: yours)')),

  aliases: ['bal', 'coins'],
  category: 'levels',

  async execute(ctx) {
    const user = ctx.getUser('member') ?? ctx.user;
    const account = getAccount(ctx.guild.id, user.id);
    const board = richest(ctx.guild.id, Number.MAX_SAFE_INTEGER);
    const position = board.findIndex((row) => row.userId === user.id) + 1;

    const embed = embeds
      .info(null, `🪙 ${user.username}`)
      .setThumbnail(user.displayAvatarURL())
      .addFields(
        { name: 'Balance', value: `\`${account.balance.toLocaleString()}\``, inline: true },
        { name: 'Rank', value: position ? `\`#${position}\`` : '_Unranked_', inline: true },
        { name: 'Daily streak', value: `\`${account.streak}\``, inline: true },
      );

    if (account.lastDaily) {
      embed.addFields({ name: 'Last daily', value: timestamp(account.lastDaily, 'R') });
    } else {
      embed.setFooter({ text: 'Never claimed a daily — /daily is free coins.' });
    }

    return ctx.reply({ embeds: [embed] });
  },
};
