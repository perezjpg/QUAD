'use strict';

const { SlashCommandBuilder } = require('discord.js');
const embeds = require('../../core/embeds');
const { UserError } = require('../../core/errors');
const { truncate, timestamp } = require('../../core/util');

const LINK = /channels\/(\d{17,20})\/(\d{17,20})\/(\d{17,20})/;
const RAW_ID = /^\d{17,20}$/;

/**
 * Accept either a full message link or a bare id from the current channel,
 * because people paste whichever is closer to hand.
 */
async function findMessage(ctx, input) {
  const link = input.match(LINK);

  if (link) {
    const [, guildId, channelId, messageId] = link;
    if (guildId !== ctx.guild.id) {
      throw new UserError('That message is from another server, so I cannot reach it.');
    }
    const channel = await ctx.guild.channels.fetch(channelId).catch(() => null);
    if (!channel?.isTextBased()) throw new UserError('I cannot read that channel.');
    return channel.messages.fetch(messageId).catch(() => null);
  }

  if (RAW_ID.test(input.trim())) {
    return ctx.channel.messages.fetch(input.trim()).catch(() => null);
  }

  throw new UserError(
    'Give me a message link, or a message ID from this channel. Right-click a message → Copy Message Link.',
  );
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('quote')
    .setDescription('Immortalise something someone said')
    .addStringOption((o) =>
      o
        .setName('message')
        .setDescription('A message link, or an ID from this channel')
        .setRequired(true),
    ),

  aliases: ['qt'],
  category: 'social',
  cooldown: 5,

  async execute(ctx) {
    const target = await findMessage(ctx, ctx.getString('message', true));

    if (!target) {
      throw new UserError('I could not find that message. It may have been deleted.');
    }
    if (!target.content && !target.attachments.size) {
      throw new UserError('There is nothing quotable in that message.');
    }

    const author = target.member?.displayName ?? target.author.username;

    const embed = embeds
      .blank(0xf2d7a0)
      .setAuthor({ name: author, iconURL: target.author.displayAvatarURL() })
      .setDescription(
        target.content
          ? `> ${truncate(target.content, 1000).replaceAll('\n', '\n> ')}`
          : '_(no text — see the attachment)_',
      )
      .addFields({
        name: '​',
        value: `— **${author}**, ${timestamp(target.createdTimestamp, 'D')} · [jump](${target.url})`,
      })
      .setFooter({ text: `Quoted by ${ctx.member?.displayName ?? ctx.user.username}` });

    // Carry the image through when there is one, since that is often the joke.
    const image = target.attachments.find((a) => a.contentType?.startsWith('image/'));
    if (image) embed.setImage(image.url);

    return ctx.reply({ embeds: [embed] });
  },
};
