'use strict';

const { SlashCommandBuilder } = require('discord.js');
const embeds = require('../../core/embeds');
const { getBalance, add } = require('../../services/economy');
const { UserError } = require('../../core/errors');
const { randomInt } = require('../../core/util');

const MIN_BET = 10;
/** The house wins slightly more often than it loses, so coins stay worth having. */
const WIN_CHANCE = 45;

module.exports = {
  data: new SlashCommandBuilder()
    .setName('gamble')
    .setDescription('Bet coins on a coin flip — win double, or lose the lot')
    .addIntegerOption((o) =>
      o
        .setName('amount')
        .setDescription(`How many coins (minimum ${MIN_BET}, or "all")`)
        .setMinValue(MIN_BET),
    )
    .addBooleanOption((o) => o.setName('all').setDescription('Bet everything you have')),

  aliases: ['bet'],
  category: 'levels',
  cooldown: 5,

  async execute(ctx) {
    const balance = getBalance(ctx.guild.id, ctx.user.id);
    const betAll = ctx.getBoolean('all');
    const amount = betAll ? balance : ctx.getInteger('amount');

    if (balance < MIN_BET) {
      throw new UserError(`You need at least **🪙 ${MIN_BET}** to play. Try \`/daily\`.`);
    }
    if (!amount) throw new UserError('Say how much to bet, or pass `all: true`.');
    if (amount < MIN_BET) throw new UserError(`The minimum bet is **🪙 ${MIN_BET}**.`);
    if (amount > balance) {
      throw new UserError(`You only have **🪙 ${balance.toLocaleString()}**.`);
    }

    const won = randomInt(1, 100) <= WIN_CHANCE;
    const after = add(ctx.guild.id, ctx.user.id, won ? amount : -amount);

    const embed = won
      ? embeds.success(
          `You won **🪙 ${amount.toLocaleString()}**.`,
          '🎰 Heads — you win',
        )
      : embeds.error(
          `You lost **🪙 ${amount.toLocaleString()}**.`,
          '🎰 Tails — house wins',
        );

    embed.addFields({ name: 'Balance', value: `\`🪙 ${after.toLocaleString()}\`` });
    if (!after) embed.setFooter({ text: 'Cleaned out. /daily resets you tomorrow.' });

    return ctx.reply({ embeds: [embed] });
  },
};
