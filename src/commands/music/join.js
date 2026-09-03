'use strict';

const { SlashCommandBuilder, PermissionsBitField, ChannelType } = require('discord.js');
const embeds = require('../../core/embeds');
const { requireVoice } = require('../../music/manager');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('join')
    .setDescription('Bring the bot into a voice channel')
    .addChannelOption((o) =>
      o
        .setName('channel')
        .setDescription('Which channel (defaults to yours)')
        .addChannelTypes(ChannelType.GuildVoice, ChannelType.GuildStageVoice),
    ),

  aliases: ['summon', 'connect'],
  category: 'music',
  botPermissions: [PermissionsBitField.Flags.Connect, PermissionsBitField.Flags.Speak],

  async execute(ctx) {
    const target = ctx.getChannel('channel') ?? requireVoice(ctx);

    const existing = ctx.client.music.get(ctx.guild.id);
    if (existing && !existing.destroyed) {
      await existing.connect(target);
      existing.textChannel = ctx.channel;
      return ctx.reply({ embeds: [embeds.music(`📡 Moved to ${target}.`)] });
    }

    await ctx.client.music.getOrCreate(ctx.guild, target, ctx.channel);

    return ctx.reply({
      embeds: [embeds.music(`👋 Joined ${target}. Queue something with \`/play\`.`)],
    });
  },
};
