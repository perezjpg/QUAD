'use strict';

const { SlashCommandBuilder, version: djsVersion } = require('discord.js');
const embeds = require('../../core/embeds');
const { formatDuration } = require('../../core/util');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('botinfo')
    .setDescription('Stats about the bot itself'),

  aliases: ['about', 'stats'],
  category: 'utility',
  guildOnly: false,

  async execute(ctx) {
    const { client } = ctx;
    const members = client.guilds.cache.reduce((sum, g) => sum + (g.memberCount || 0), 0);
    const memory = process.memoryUsage().rss / 1024 / 1024;

    const embed = embeds
      .info(null, `🤖 ${client.user.username}`)
      .setThumbnail(client.user.displayAvatarURL())
      .addFields(
        { name: 'Servers', value: `\`${client.guilds.cache.size}\``, inline: true },
        { name: 'Members', value: `\`~${members}\``, inline: true },
        { name: 'Commands', value: `\`${client.commands.size}\``, inline: true },
        { name: 'Uptime', value: `\`${formatDuration(Math.floor(process.uptime()))}\``, inline: true },
        { name: 'Memory', value: `\`${memory.toFixed(0)} MB\``, inline: true },
        { name: 'Gateway', value: `\`${Math.max(0, Math.round(client.ws.ping))}ms\``, inline: true },
        {
          name: 'Active players',
          value: `\`${client.music.players.size}\``,
          inline: true,
        },
        { name: 'Node', value: `\`${process.version}\``, inline: true },
        { name: 'discord.js', value: `\`v${djsVersion}\``, inline: true },
      )
      .setFooter({ text: 'Self-hosted · /help for the command list' });

    return ctx.reply({ embeds: [embed] });
  },
};
