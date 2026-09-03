'use strict';

const { SlashCommandBuilder, version: djsVersion } = require('discord.js');
const embeds = require('../../core/embeds');
const { formatDuration } = require('../../core/util');

function quality(ms) {
  if (ms < 0) return '⚪ starting up';
  if (ms < 100) return '🟢 excellent';
  if (ms < 250) return '🟡 fine';
  if (ms < 500) return '🟠 sluggish';
  return '🔴 poor';
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('ping')
    .setDescription('Check that the bot is alive and how fast it is responding'),

  aliases: ['latency', 'status'],
  category: 'utility',
  guildOnly: false,

  async execute(ctx) {
    const started = Date.now();
    await ctx.deferReply();
    const roundTrip = Date.now() - started;
    const gateway = Math.round(ctx.client.ws.ping);

    const memory = process.memoryUsage().rss / 1024 / 1024;
    const uptime = formatDuration(Math.floor(process.uptime()));
    const players = ctx.client.music.players.size;

    const embed = embeds
      .info('', '🏓 Pong')
      .addFields(
        { name: 'Round trip', value: `\`${roundTrip}ms\` ${quality(roundTrip)}`, inline: true },
        {
          name: 'Gateway',
          value: gateway < 0 ? '`measuring…`' : `\`${gateway}ms\` ${quality(gateway)}`,
          inline: true,
        },
        { name: 'Uptime', value: `\`${uptime}\``, inline: true },
        { name: 'Memory', value: `\`${memory.toFixed(0)} MB\``, inline: true },
        { name: 'Servers', value: `\`${ctx.client.guilds.cache.size}\``, inline: true },
        { name: 'Active players', value: `\`${players}\``, inline: true },
      )
      .setFooter({ text: `discord.js v${djsVersion} · Node ${process.version}` });

    return ctx.editReply({ embeds: [embed] });
  },
};
