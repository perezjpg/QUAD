'use strict';

const {
  SlashCommandBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ComponentType,
} = require('discord.js');
const embeds = require('../../core/embeds');
const { requirePlayer } = require('../../music/manager');
const { formatDuration, progressBar, chunk } = require('../../core/util');

const PER_PAGE = 10;
const PAGE_TIMEOUT = 120_000;

function buildPage(player, pages, index) {
  const embed = embeds.music(null, '📜 Queue');
  const lines = [];

  if (player.current) {
    const bar = player.current.isStream
      ? '🔴 LIVE'
      : `${formatDuration(player.position)} ${progressBar(
          player.position,
          player.current.duration,
        )} ${player.current.durationText}`;

    lines.push(
      `**Now playing**`,
      `${player.current.link}`,
      bar,
      player.current.requester ? `Requested by <@${player.current.requester.id}>` : '',
      '',
    );
  }

  if (!pages.length) {
    lines.push('_Nothing queued. Add something with `/play`._');
  } else {
    lines.push('**Up next**');
    const offset = index * PER_PAGE;
    lines.push(
      ...pages[index].map(
        (t, i) =>
          `\`${offset + i + 1}.\` ${t.link} \`${t.durationText}\`` +
          (t.requester ? ` — <@${t.requester.id}>` : ''),
      ),
    );
  }

  embed.setDescription(lines.filter((l) => l !== '').join('\n') || '_Empty._');

  const footer = [
    `${player.queue.length} queued`,
    player.queueDuration ? `${formatDuration(player.queueDuration)} remaining` : null,
    `Volume ${player.volume}%`,
    player.loop !== 'off' ? `Loop: ${player.loop}` : null,
    pages.length > 1 ? `Page ${index + 1}/${pages.length}` : null,
  ].filter(Boolean);

  embed.setFooter({ text: footer.join(' • ') });
  return embed;
}

function navRow(index, total) {
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('queue:prev')
      .setEmoji('◀️')
      .setStyle(ButtonStyle.Secondary)
      .setDisabled(index === 0),
    new ButtonBuilder()
      .setCustomId('queue:next')
      .setEmoji('▶️')
      .setStyle(ButtonStyle.Secondary)
      .setDisabled(index >= total - 1),
  );
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('queue')
    .setDescription('Show what is playing and what is coming up')
    .addIntegerOption((o) =>
      o.setName('page').setDescription('Jump straight to a page').setMinValue(1),
    ),

  aliases: ['q', 'list'],
  category: 'music',

  async execute(ctx) {
    const player = requirePlayer(ctx);
    const pages = chunk(player.queue, PER_PAGE);
    const total = Math.max(1, pages.length);

    let index = Math.min(Math.max((ctx.getInteger('page') ?? 1) - 1, 0), total - 1);

    const payload = {
      embeds: [buildPage(player, pages, index)],
      components: pages.length > 1 ? [navRow(index, total)] : [],
    };

    const message = await ctx.reply(payload);
    if (pages.length <= 1) return;

    const collector = message.createMessageComponentCollector({
      componentType: ComponentType.Button,
      time: PAGE_TIMEOUT,
      filter: (i) => i.customId.startsWith('queue:') && i.user.id === ctx.user.id,
    });

    collector.on('collect', async (interaction) => {
      index += interaction.customId === 'queue:next' ? 1 : -1;
      index = Math.min(Math.max(index, 0), total - 1);

      // Re-chunk: the queue may have moved on since the message was posted.
      const fresh = chunk(player.queue, PER_PAGE);
      await interaction
        .update({
          embeds: [buildPage(player, fresh, Math.min(index, Math.max(0, fresh.length - 1)))],
          components: [navRow(index, Math.max(1, fresh.length))],
        })
        .catch(() => {});
    });

    collector.on('end', () => {
      ctx.editReply({ components: [] }).catch(() => {});
    });
  },
};
