'use strict';

const { SlashCommandBuilder, version: djsVersion } = require('discord.js');
const embeds = require('../../core/embeds');
const { formatDuration } = require('../../core/util');

function quality(ms) {
  if (ms < 100) return '🟢 excellent';
  if (ms < 250) return '🟡 fine';
  if (ms < 500) return '🟠 sluggish';
  return '🔴 poor';
}

function render(ctx, gateway, roundTrip) {
  const memory = process.memoryUsage().rss / 1024 / 1024;
  const uptime = formatDuration(Math.floor(process.uptime()));

  return embeds
    .info(null, '🏓 Pong')
    .addFields(
      {
        name: 'Round trip',
        value: roundTrip === null ? '`measuring…`' : `\`${roundTrip}ms\` ${quality(roundTrip)}`,
        inline: true,
      },
      {
        name: 'Gateway',
        value: gateway < 0 ? '`measuring…`' : `\`${gateway}ms\` ${quality(gateway)}`,
        inline: true,
      },
      { name: 'Uptime', value: `\`${uptime}\``, inline: true },
      { name: 'Memory', value: `\`${memory.toFixed(0)} MB\``, inline: true },
      { name: 'Servers', value: `\`${ctx.client.guilds.cache.size}\``, inline: true },
      { name: 'Active players', value: `\`${ctx.client.music.players.size}\``, inline: true },
    )
    .setFooter({ text: `discord.js v${djsVersion} · Node ${process.version}` });
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('ping')
    .setDescription('Check that the bot is alive and how fast it is responding'),

  aliases: ['latency', 'status'],
  category: 'utility',
  guildOnly: false,

  async execute(ctx) {
    const gateway = Math.round(ctx.client.ws.ping);

    // Reply straight away rather than deferring, so the answer appears after a
    // single round trip. Timing that same call gives the latency figure, and
    // because both readings come off one monotonic clock, a system clock that
    // disagrees with Discord's cannot distort it.
    const started = performance.now();
    await ctx.reply({ embeds: [render(ctx, gateway, null)] });
    const roundTrip = Math.round(performance.now() - started);

    return ctx.editReply({ embeds: [render(ctx, gateway, roundTrip)] });
  },
};
