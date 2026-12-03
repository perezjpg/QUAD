'use strict';

const { SlashCommandBuilder, ChannelType } = require('discord.js');
const embeds = require('../../core/embeds');
const { truncate, timestamp, formatDuration } = require('../../core/util');

const TYPE_NAMES = {
  [ChannelType.GuildText]: 'Text',
  [ChannelType.GuildVoice]: 'Voice',
  [ChannelType.GuildCategory]: 'Category',
  [ChannelType.GuildAnnouncement]: 'Announcement',
  [ChannelType.GuildStageVoice]: 'Stage',
  [ChannelType.GuildForum]: 'Forum',
  [ChannelType.PublicThread]: 'Thread',
  [ChannelType.PrivateThread]: 'Private thread',
};

module.exports = {
  data: new SlashCommandBuilder()
    .setName('channelinfo')
    .setDescription('Details about a channel')
    .addChannelOption((o) => o.setName('channel').setDescription('Which channel (default: here)')),

  category: 'utility',

  async execute(ctx) {
    const channel = ctx.getChannel('channel') ?? ctx.channel;

    const embed = embeds
      .info(null, `# ${channel.name}`)
      .addFields(
        { name: 'Type', value: TYPE_NAMES[channel.type] ?? `\`${channel.type}\``, inline: true },
        { name: 'Category', value: channel.parent?.name ?? '_None_', inline: true },
        { name: 'Position', value: `\`${channel.position ?? 0}\``, inline: true },
        { name: 'Created', value: timestamp(channel.createdTimestamp, 'D'), inline: true },
        { name: 'ID', value: `\`${channel.id}\``, inline: true },
        { name: 'NSFW', value: channel.nsfw ? 'Yes' : 'No', inline: true },
      );

    if (channel.rateLimitPerUser) {
      embed.addFields({
        name: 'Slowmode',
        value: `\`${formatDuration(channel.rateLimitPerUser)}\``,
        inline: true,
      });
    }
    if (channel.bitrate) {
      embed.addFields(
        { name: 'Bitrate', value: `\`${Math.round(channel.bitrate / 1000)} kbps\``, inline: true },
        { name: 'User limit', value: channel.userLimit ? `\`${channel.userLimit}\`` : 'Unlimited', inline: true },
      );
    }
    if (channel.topic) {
      embed.addFields({ name: 'Topic', value: truncate(channel.topic, 1000) });
    }

    return ctx.reply({ embeds: [embed] });
  },
};
