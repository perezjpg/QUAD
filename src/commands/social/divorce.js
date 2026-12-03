'use strict';

const { SlashCommandBuilder } = require('discord.js');
const embeds = require('../../core/embeds');
const { marriages } = require('../../core/store');
const { UserError } = require('../../core/errors');
const { timestamp } = require('../../core/util');

const key = (guildId, userId) => `${guildId}:${userId}`;

module.exports = {
  data: new SlashCommandBuilder()
    .setName('divorce')
    .setDescription('End a server marriage. No lawyers involved.'),

  category: 'social',
  cooldown: 15,

  async execute(ctx) {
    const record = marriages.get(key(ctx.guild.id, ctx.user.id));
    const partnerId = record.partnerId;

    if (!partnerId) throw new UserError('You are not married to anyone here.');

    // Clear both sides, or the other person stays married to a ghost.
    marriages.delete(key(ctx.guild.id, ctx.user.id));
    marriages.delete(key(ctx.guild.id, partnerId));

    const embed = embeds
      .blank(0x9aa0a6)
      .setTitle('💔 Divorced')
      .setDescription(
        `**${ctx.member?.displayName ?? ctx.user.username}** and <@${partnerId}> have gone their separate ways.`,
      );

    if (record.since) {
      embed.setFooter({ text: 'It lasted a while, at least.' });
      embed.addFields({ name: 'Married', value: timestamp(record.since, 'R') });
    }

    return ctx.reply({ embeds: [embed] });
  },
};
