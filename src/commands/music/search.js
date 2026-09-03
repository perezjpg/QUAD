'use strict';

const {
  SlashCommandBuilder,
  ActionRowBuilder,
  StringSelectMenuBuilder,
  PermissionsBitField,
  ComponentType,
} = require('discord.js');
const embeds = require('../../core/embeds');
const { searchMany } = require('../../music/resolver');
const { requireVoice } = require('../../music/manager');
const { truncate } = require('../../core/util');

const RESULT_COUNT = 8;
const PICK_TIMEOUT = 45_000;

module.exports = {
  data: new SlashCommandBuilder()
    .setName('search')
    .setDescription('Search YouTube and pick which result to play')
    .addStringOption((o) =>
      o.setName('query').setDescription('What to search for').setRequired(true),
    ),

  aliases: ['find', 'sr'],
  category: 'music',
  greedy: 'query',
  cooldown: 4,
  botPermissions: [PermissionsBitField.Flags.Connect, PermissionsBitField.Flags.Speak],

  async execute(ctx) {
    const voiceChannel = requireVoice(ctx);
    const query = ctx.getString('query', true);

    await ctx.deferReply();

    const results = await searchMany(query, RESULT_COUNT, ctx.user);

    const menu = new StringSelectMenuBuilder()
      .setCustomId('search:pick')
      .setPlaceholder('Pick a track to play')
      .addOptions(
        results.map((track, i) => ({
          label: truncate(track.title, 90),
          description: truncate(`${track.author} · ${track.durationText}`, 90),
          value: String(i),
        })),
      );

    const listing = results
      .map((t, i) => `\`${i + 1}.\` ${t.link} \`${t.durationText}\``)
      .join('\n');

    const message = await ctx.editReply({
      embeds: [
        embeds
          .music(listing, `🔎 Results for "${truncate(query, 60)}"`)
          .setFooter({ text: 'Pick one below — this menu expires in 45 seconds.' }),
      ],
      components: [new ActionRowBuilder().addComponents(menu)],
    });

    let collector;
    try {
      collector = message.createMessageComponentCollector({
        componentType: ComponentType.StringSelect,
        time: PICK_TIMEOUT,
        max: 1,
        filter: (i) => i.user.id === ctx.user.id,
      });
    } catch {
      return; // message vanished
    }

    collector.on('collect', async (interaction) => {
      const track = results[Number(interaction.values[0])];
      await interaction.deferUpdate().catch(() => {});

      try {
        const player = await ctx.client.music.getOrCreate(ctx.guild, voiceChannel, ctx.channel);
        const wasIdle = !player.current;
        player.add(track);
        await player.start();

        const embed = embeds
          .music(
            `${wasIdle ? 'Starting' : 'Added'} ${track.link}`,
            wasIdle ? '▶️ Playing' : '➕ Queued',
          )
          .setFooter({ text: `Requested by ${ctx.user.username}` });
        if (track.thumbnail) embed.setThumbnail(track.thumbnail);

        await ctx.editReply({ embeds: [embed], components: [] });
      } catch (err) {
        await ctx
          .editReply({
            embeds: [embeds.error(err.message || 'Could not play that result.')],
            components: [],
          })
          .catch(() => {});
      }
    });

    collector.on('end', (collected) => {
      if (collected.size) return;
      ctx
        .editReply({
          embeds: [embeds.warning('Search timed out — nothing was picked.')],
          components: [],
        })
        .catch(() => {});
    });
  },
};
