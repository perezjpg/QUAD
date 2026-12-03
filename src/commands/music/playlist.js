'use strict';

const { SlashCommandBuilder, PermissionsBitField } = require('discord.js');
const embeds = require('../../core/embeds');
const { playlists } = require('../../core/store');
const { requireVoice } = require('../../music/manager');
const { Track } = require('../../music/track');
const { UserError } = require('../../core/errors');
const { truncate, formatDuration, timestamp } = require('../../core/util');

const MAX_PER_GUILD = 25;
const MAX_TRACKS = 100;
const SHOWN = 15;
const NAME_RULE = /^[\w -]{1,32}$/;

const key = (guildId, name) => `${guildId}:${name.toLowerCase()}`;
const plural = (n) => (n === 1 ? '' : 's');

/** Only the fields needed to rebuild a Track — a resolved URL makes load instant. */
const serialize = (track) => ({
  title: track.title,
  url: track.url,
  duration: track.duration,
  thumbnail: track.thumbnail,
  author: track.author,
  source: track.source,
  isStream: track.isStream,
});

function requireSaved(ctx, name) {
  const record = playlists.get(key(ctx.guild.id, name));
  if (!record?.tracks?.length) throw new UserError(`No playlist called **${name}** here.`);
  return record;
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('playlist')
    .setDescription('Save and reload queues')
    .addSubcommand((s) =>
      s
        .setName('save')
        .setDescription('Save what is playing and queued under a name')
        .addStringOption((o) => o.setName('name').setDescription('A name for it').setRequired(true)),
    )
    .addSubcommand((s) =>
      s
        .setName('load')
        .setDescription('Queue a saved playlist')
        .addStringOption((o) => o.setName('name').setDescription('Which one').setRequired(true)),
    )
    .addSubcommand((s) => s.setName('list').setDescription('Every playlist saved here'))
    .addSubcommand((s) =>
      s
        .setName('show')
        .setDescription('What is inside a playlist')
        .addStringOption((o) => o.setName('name').setDescription('Which one').setRequired(true)),
    )
    .addSubcommand((s) =>
      s
        .setName('delete')
        .setDescription('Delete a saved playlist')
        .addStringOption((o) => o.setName('name').setDescription('Which one').setRequired(true)),
    ),

  aliases: ['pl'],
  category: 'music',
  cooldown: 5,

  async execute(ctx) {
    const name = ctx.getString('name');

    switch (ctx.getSubcommand()) {
      // ── save ────────────────────────────────────────────────────────────────
      case 'save': {
        if (!NAME_RULE.test(name)) {
          throw new UserError('Names can be 1-32 characters: letters, numbers, spaces, - or _.');
        }

        const player = ctx.client.music.get(ctx.guild.id);
        const queued = player ? [player.current, ...player.queue].filter(Boolean) : [];
        // Unresolved Spotify entries have no URL yet, so they cannot be rebuilt.
        const saveable = queued.filter((track) => track.url);

        if (!saveable.length) {
          throw new UserError(
            queued.length
              ? 'Those tracks have not been resolved yet. Give them a moment and try again.'
              : 'Nothing is playing or queued to save.',
          );
        }

        const owned = playlists.keys().filter((k) => k.startsWith(`${ctx.guild.id}:`));
        if (!playlists.has(key(ctx.guild.id, name)) && owned.length >= MAX_PER_GUILD) {
          throw new UserError(
            `This server already has ${MAX_PER_GUILD} playlists. Delete one first.`,
          );
        }

        const tracks = saveable.slice(0, MAX_TRACKS).map(serialize);
        playlists.replace(key(ctx.guild.id, name), {
          name,
          ownerId: ctx.user.id,
          createdAt: Date.now(),
          tracks,
        });

        const capped = saveable.length > MAX_TRACKS ? `\n_Capped at ${MAX_TRACKS} tracks._` : '';
        return ctx.reply({
          embeds: [
            embeds.success(
              `Saved **${tracks.length}** track${plural(tracks.length)} as **${name}**.${capped}`,
              '💾 Playlist saved',
            ),
          ],
        });
      }

      // ── load ────────────────────────────────────────────────────────────────
      case 'load': {
        const record = requireSaved(ctx, name);
        const voiceChannel = requireVoice(ctx);

        await ctx.deferReply();

        const tracks = record.tracks.map((data) => new Track({ ...data, requester: ctx.user }));
        const player = await ctx.client.music.getOrCreate(ctx.guild, voiceChannel, ctx.channel);
        player.add(tracks);
        await player.start();

        const total = tracks.reduce((sum, track) => sum + (track.duration || 0), 0);
        return ctx.editReply({
          embeds: [
            embeds
              .music(
                `Queued **${tracks.length}** track${plural(tracks.length)} from **${record.name}**.`,
                '📂 Playlist loaded',
              )
              .setFooter({ text: total ? `${formatDuration(total)} total` : 'Ready' }),
          ],
        });
      }

      // ── show ────────────────────────────────────────────────────────────────
      case 'show': {
        const record = requireSaved(ctx, name);
        const lines = record.tracks
          .slice(0, SHOWN)
          .map((track, i) => `\`${String(i + 1).padStart(2, ' ')}.\` ${truncate(track.title, 55)}`);

        const more = record.tracks.length > SHOWN ? ` · showing first ${SHOWN}` : '';
        return ctx.reply({
          embeds: [
            embeds.music(lines.join('\n'), `📂 ${record.name}`).setFooter({
              text: `${record.tracks.length} track${plural(record.tracks.length)}${more}`,
            }),
          ],
        });
      }

      // ── delete ──────────────────────────────────────────────────────────────
      case 'delete': {
        const record = requireSaved(ctx, name);
        const isOwner = record.ownerId === ctx.user.id;
        const canManage = ctx.member.permissions.has(PermissionsBitField.Flags.ManageGuild);

        if (!isOwner && !canManage) {
          throw new UserError(
            'Only whoever saved it, or someone with Manage Server, can delete it.',
          );
        }

        playlists.delete(key(ctx.guild.id, name));
        return ctx.reply({ embeds: [embeds.success(`Deleted **${record.name}**.`)] });
      }

      // ── list ────────────────────────────────────────────────────────────────
      default: {
        const rows = playlists
          .entries()
          .filter(([k]) => k.startsWith(`${ctx.guild.id}:`))
          .map(([, record]) => record)
          .filter((record) => record?.tracks?.length)
          .sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0));

        if (!rows.length) {
          throw new UserError(
            'No playlists saved here yet. Queue something and run `/playlist save`.',
          );
        }

        const lines = rows
          .slice(0, MAX_PER_GUILD)
          .map(
            (record) =>
              `**${record.name}** — ${record.tracks.length} track${plural(record.tracks.length)} · saved ${timestamp(record.createdAt ?? Date.now(), 'R')}`,
          );

        return ctx.reply({
          embeds: [
            embeds.music(lines.join('\n'), '📂 Saved playlists').setFooter({
              text: `${rows.length} of ${MAX_PER_GUILD} · /playlist load <name>`,
            }),
          ],
        });
      }
    }
  },
};
