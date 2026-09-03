'use strict';

const { SlashCommandBuilder, PermissionsBitField } = require('discord.js');
const embeds = require('../../core/embeds');
const { resolveQuery } = require('../../music/resolver');
const { requireVoice } = require('../../music/manager');
const { formatDuration, truncate } = require('../../core/util');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('play')
    .setDescription('Play a track or playlist from YouTube, Spotify or SoundCloud')
    .addStringOption((o) =>
      o
        .setName('query')
        .setDescription('Song name, or a YouTube / Spotify / SoundCloud link')
        .setRequired(true),
    )
    .addBooleanOption((o) =>
      o.setName('next').setDescription('Put it at the front of the queue instead of the back'),
    ),

  aliases: ['p'],
  category: 'music',
  greedy: 'query',
  cooldown: 2,
  botPermissions: [PermissionsBitField.Flags.Connect, PermissionsBitField.Flags.Speak],

  async execute(ctx) {
    const voiceChannel = requireVoice(ctx);
    const query = ctx.getString('query', true);
    const playNext = ctx.getBoolean('next') ?? false;

    // Lookups hit the network, so buy ourselves more than the 3s interaction window.
    await ctx.deferReply();

    const { tracks, playlist, truncated } = await resolveQuery(query, ctx.user);
    const player = await ctx.client.music.getOrCreate(ctx.guild, voiceChannel, ctx.channel);

    const wasIdle = !player.current;
    player.add(tracks, { next: playNext });
    const position = playNext ? 1 : player.queue.length - tracks.length + 1;

    // Kick playback off before replying so failures surface in the same breath.
    await player.start();

    if (playlist) {
      const total = tracks.reduce((sum, t) => sum + (t.duration || 0), 0);
      const embed = embeds
        .music(
          `Queued **${tracks.length}** track${tracks.length === 1 ? '' : 's'} from [${truncate(
            playlist.name,
            70,
          )}](${playlist.url})`,
          `➕ ${playlist.source} playlist`,
        )
        .setFooter({
          text: [
            `Requested by ${ctx.user.username}`,
            total ? `${formatDuration(total)} total` : null,
            truncated ? `capped at ${truncated}` : null,
          ]
            .filter(Boolean)
            .join(' • '),
        });

      if (tracks[0]?.thumbnail) embed.setThumbnail(tracks[0].thumbnail);
      return ctx.editReply({ embeds: [embed] });
    }

    const [track] = tracks;
    const embed = wasIdle
      ? embeds.music(`Starting ${track.link}`, '▶️ Playing')
      : embeds.music(`Added ${track.link}`, '➕ Queued').setFooter({
          text: `Position ${position} • ${track.durationText} • Requested by ${ctx.user.username}`,
        });

    if (track.thumbnail) embed.setThumbnail(track.thumbnail);
    return ctx.editReply({ embeds: [embed] });
  },
};
