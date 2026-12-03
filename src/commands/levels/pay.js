'use strict';

const { SlashCommandBuilder } = require('discord.js');
const embeds = require('../../core/embeds');
const { getBalance, transfer } = require('../../services/economy');
const { UserError } = require('../../core/errors');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('pay')
    .setDescription('Send coins to someone else')
    .addUserOption((o) => o.setName('member').setDescription('Who to pay').setRequired(true))
    .addIntegerOption((o) =>
      o.setName('amount').setDescription('How many coins').setRequired(true).setMinValue(1),
    ),

  aliases: ['give', 'transfer'],
  category: 'levels',
  cooldown: 5,

  async execute(ctx) {
    const target = ctx.getUser('member', true);
    const amount = ctx.getInteger('amount', true);

    if (target.id === ctx.user.id) throw new UserError('You cannot pay yourself.');
    if (target.bot) throw new UserError('Bots have no use for coins.');

    const balance = getBalance(ctx.guild.id, ctx.user.id);
    if (balance < amount) {
      throw new UserError(
        `You only have **🪙 ${balance.toLocaleString()}** — that is ${(amount - balance).toLocaleString()} short.`,
      );
    }

    transfer(ctx.guild.id, ctx.user.id, target.id, amount);

    return ctx.reply({
      embeds: [
        embeds
          .success(`Sent **🪙 ${amount.toLocaleString()}** to ${target}.`)
          .addFields({
            name: 'Your balance',
            value: `\`🪙 ${getBalance(ctx.guild.id, ctx.user.id).toLocaleString()}\``,
          }),
      ],
    });
  },
};
