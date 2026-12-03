'use strict';

const { SlashCommandBuilder } = require('discord.js');
const embeds = require('../../core/embeds');
const afkService = require('../../services/afk');
const { truncate } = require('../../core/util');

const MAX_REASON = 200;

module.exports = {
  data: new SlashCommandBuilder()
    .setName('afk')
    .setDescription('Mark yourself away, so anyone who pings you gets told')
    .addStringOption((o) =>
      o.setName('reason').setDescription('What you are off doing').setMaxLength(MAX_REASON),
    ),

  category: 'utility',
  cooldown: 5,

  async execute(ctx) {
    const reason = ctx.getString('reason');
    afkService.set(ctx.guild.id, ctx.user.id, reason ? truncate(reason, MAX_REASON) : null);

    return ctx.reply({
      embeds: [
        embeds.success(
          reason
            ? `You are now AFK: ${truncate(reason, MAX_REASON)}`
            : 'You are now AFK. Send a message here and I will take it off again.',
        ),
      ],
      ephemeral: true,
    });
  },
};
