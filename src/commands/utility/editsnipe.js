'use strict';

const { SlashCommandBuilder } = require('discord.js');
const config = require('../../config');
const embeds = require('../../core/embeds');
const snipes = require('../../core/snipes');
const { truncate } = require('../../core/util');
const { UserError } = require('../../core/errors');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('editsnipe')
    .setDescription('Show what a recently edited message used to say')
    .addIntegerOption((o) =>
      o
        .setName('index')
        .setDescription('How far back to look (1 = most recent)')
        .setMinValue(1)
        .setMaxValue(5),
    ),

  aliases: ['esnipe'],
  category: 'utility',
  cooldown: 3,

  async execute(ctx) {
    const wanted = ctx.getInteger('index') ?? 1;
    const held = snipes.countEdited(ctx.channel.id);
    const entry = snipes.getEdited(ctx.channel.id, wanted - 1);

    if (!entry) {
      throw new UserError(
        held
          ? `I only have the last ${held} edit${held === 1 ? '' : 's'} for this channel.`
          : 'No edits to show. Edits are kept in memory only, for an hour.',
      );
    }

    const embed = embeds
      .blank(config.colors.warning)
      .setAuthor({ name: entry.authorTag, iconURL: entry.authorAvatar })
      .addFields(
        { name: 'Before', value: truncate(entry.before || '_empty_', 1000) },
        { name: 'After', value: truncate(entry.after || '_empty_', 1000) },
      )
      .setFooter({ text: `Edit ${wanted} of ${held}` })
      .setTimestamp(entry.at);

    if (entry.url) embed.setDescription(`[Jump to message](${entry.url})`);

    return ctx.reply({ embeds: [embed] });
  },
};
