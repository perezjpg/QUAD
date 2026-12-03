'use strict';

const { SlashCommandBuilder } = require('discord.js');
const embeds = require('../../core/embeds');
const { COMPLIMENTS } = require('../../data/social');
const { pick } = require('../../core/util');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('compliment')
    .setDescription('Say something genuinely nice about someone')
    .addUserOption((o) => o.setName('member').setDescription('Who deserves it')),

  aliases: ['praise', 'nice'],
  category: 'social',
  cooldown: 5,

  async execute(ctx) {
    const target = ctx.getUser('member') ?? ctx.user;
    const name = target.id === ctx.client.user.id ? 'QUAD' : target.username;

    const embed = embeds
      .blank(0x9be8a0)
      .setDescription(`💚 **${name}** ${pick(COMPLIMENTS)}`)
      .setFooter({
        text:
          target.id === ctx.user.id
            ? 'Complimenting yourself is allowed here.'
            : `From ${ctx.member?.displayName ?? ctx.user.username}`,
      });

    return ctx.reply({ embeds: [embed] });
  },
};
