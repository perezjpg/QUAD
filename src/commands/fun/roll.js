'use strict';

const { SlashCommandBuilder } = require('discord.js');
const embeds = require('../../core/embeds');
const { randomInt, truncate } = require('../../core/util');
const { UserError } = require('../../core/errors');

const DICE_PATTERN = /^(\d{0,3})d(\d{1,4})([+-]\d{1,4})?$/i;
const MAX_DICE = 100;

module.exports = {
  data: new SlashCommandBuilder()
    .setName('roll')
    .setDescription('Roll dice in standard notation, e.g. 2d20+3')
    .addStringOption((o) =>
      o.setName('dice').setDescription('e.g. d20, 2d6, 4d8+2 (default 1d6)'),
    ),

  aliases: ['dice', 'r'],
  category: 'fun',
  guildOnly: false,

  async execute(ctx) {
    const input = (ctx.getString('dice') ?? '1d6').trim().replace(/\s+/g, '');
    const match = input.match(DICE_PATTERN);

    if (!match) {
      throw new UserError('Use dice notation like `d20`, `2d6` or `4d8+2`.');
    }

    const count = Number(match[1] || 1);
    const sides = Number(match[2]);
    const modifier = Number(match[3] || 0);

    if (count < 1 || count > MAX_DICE) {
      throw new UserError(`Roll between 1 and ${MAX_DICE} dice at a time.`);
    }
    if (sides < 2) throw new UserError('A die needs at least 2 sides.');

    const rolls = Array.from({ length: count }, () => randomInt(1, sides));
    const sum = rolls.reduce((a, b) => a + b, 0) + modifier;

    const embed = embeds.info(`# ${sum}`, `🎲 ${count}d${sides}${match[3] ?? ''}`);

    if (count > 1 || modifier) {
      embed.addFields({
        name: 'Rolls',
        value: truncate(
          rolls.join(' + ') + (modifier ? ` ${modifier > 0 ? '+' : '−'} ${Math.abs(modifier)}` : ''),
          1000,
        ),
      });
    }
    if (count === 1 && sides === 20) {
      if (rolls[0] === 20) embed.setFooter({ text: 'Natural 20!' });
      else if (rolls[0] === 1) embed.setFooter({ text: 'Critical fail…' });
    }

    return ctx.reply({ embeds: [embed] });
  },
};
