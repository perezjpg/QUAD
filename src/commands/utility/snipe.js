'use strict';

const { SlashCommandBuilder } = require('discord.js');
const config = require('../../config');
const embeds = require('../../core/embeds');
const snipes = require('../../core/snipes');
const { truncate } = require('../../core/util');
const { UserError } = require('../../core/errors');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('snipe')
    .setDescription('Show a recently deleted message from this channel')
    .addIntegerOption((o) =>
      o
        .setName('index')
        .setDescription('How far back to look (1 = most recent)')
        .setMinValue(1)
        .setMaxValue(5),
    ),

  category: 'utility',
  cooldown: 3,

  async execute(ctx) {
    const wanted = ctx.getInteger('index') ?? 1;
    const held = snipes.countDeleted(ctx.channel.id);
    const entry = snipes.getDeleted(ctx.channel.id, wanted - 1);

    if (!entry) {
      throw new UserError(
        held
          ? `I only have the last ${held} deletion${held === 1 ? '' : 's'} for this channel.`
          : 'Nothing to snipe here. Deletions are kept in memory only, for an hour.',
      );
    }

    const embed = embeds
      .blank(config.colors.error)
      .setAuthor({ name: entry.authorTag, iconURL: entry.authorAvatar })
      .setDescription(
        entry.content ? truncate(entry.content, 2000) : '_No text content — an embed or a file._',
      )
      .setFooter({ text: `Deleted message ${wanted} of ${held}` })
      .setTimestamp(entry.at);

    if (entry.attachments?.length) {
      embed.addFields({
        name: `Attachments (${entry.attachments.length})`,
        value: truncate(entry.attachments.join(', '), 500),
      });
    }

    return ctx.reply({ embeds: [embed] });
  },
};
