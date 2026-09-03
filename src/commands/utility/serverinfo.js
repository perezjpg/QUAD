'use strict';

const { SlashCommandBuilder, ChannelType, GuildVerificationLevel } = require('discord.js');
const embeds = require('../../core/embeds');
const { timestamp, truncate } = require('../../core/util');

const VERIFICATION = {
  [GuildVerificationLevel.None]: 'None',
  [GuildVerificationLevel.Low]: 'Low — verified email',
  [GuildVerificationLevel.Medium]: 'Medium — registered 5+ minutes',
  [GuildVerificationLevel.High]: 'High — member for 10+ minutes',
  [GuildVerificationLevel.VeryHigh]: 'Highest — verified phone',
};

module.exports = {
  data: new SlashCommandBuilder()
    .setName('serverinfo')
    .setDescription('Show details about this server'),

  aliases: ['server', 'guildinfo', 'si'],
  category: 'utility',

  async execute(ctx) {
    const guild = ctx.guild;
    await ctx.deferReply();

    const owner = await guild.fetchOwner().catch(() => null);
    const channels = guild.channels.cache;

    const counts = {
      text: channels.filter((c) => c.type === ChannelType.GuildText).size,
      voice: channels.filter(
        (c) => c.type === ChannelType.GuildVoice || c.type === ChannelType.GuildStageVoice,
      ).size,
      category: channels.filter((c) => c.type === ChannelType.GuildCategory).size,
    };

    const embed = embeds
      .info('', guild.name)
      .addFields(
        { name: 'Owner', value: owner ? `${owner.user.tag}` : 'Unknown', inline: true },
        { name: 'Created', value: timestamp(guild.createdAt, 'D'), inline: true },
        { name: 'Server ID', value: `\`${guild.id}\``, inline: true },

        { name: 'Members', value: `${guild.memberCount}`, inline: true },
        { name: 'Roles', value: `${guild.roles.cache.size - 1}`, inline: true },
        { name: 'Emoji', value: `${guild.emojis.cache.size}`, inline: true },

        {
          name: 'Channels',
          value: `${counts.text} text · ${counts.voice} voice · ${counts.category} categories`,
          inline: true,
        },
        {
          name: 'Boosts',
          value: `Tier ${guild.premiumTier} · ${guild.premiumSubscriptionCount ?? 0} boosts`,
          inline: true,
        },
        {
          name: 'Verification',
          value: VERIFICATION[guild.verificationLevel] ?? 'Unknown',
          inline: true,
        },
      )
      .setFooter({ text: `Requested by ${ctx.user.tag}` })
      .setTimestamp();

    if (guild.iconURL()) embed.setThumbnail(guild.iconURL({ size: 256 }));
    if (guild.bannerURL()) embed.setImage(guild.bannerURL({ size: 512 }));
    if (guild.description) embed.setDescription(truncate(guild.description, 400));

    return ctx.editReply({ embeds: [embed] });
  },
};
