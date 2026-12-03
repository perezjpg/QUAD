'use strict';

const { SlashCommandBuilder } = require('discord.js');
const embeds = require('../../core/embeds');
const { ROASTS } = require('../../data/social');
const { pick } = require('../../core/util');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('roast')
    .setDescription('Affectionately drag one of your friends')
    .addUserOption((o) =>
      o.setName('member').setDescription('Who is getting it (default: you, brave)'),
    ),

  aliases: ['drag'],
  category: 'social',
  cooldown: 5,

  async execute(ctx) {
    const target = ctx.getUser('member') ?? ctx.user;
    const name = target.id === ctx.client.user.id ? 'QUAD' : target.username;

    const embed = embeds
      .blank(0xff8a5c)
      .setDescription(`🔥 **${name}** ${pick(ROASTS)}`)
      .setFooter({
        text:
          target.id === ctx.user.id
            ? 'Self-roast. Respect.'
            : `Requested by ${ctx.member?.displayName ?? ctx.user.username} · it is all love`,
      });

    return ctx.reply({ embeds: [embed] });
  },
};
