'use strict';

const config = require('../config');
const ytdlp = require('./ytdlp');
const spotify = require('./spotify');
const { Track } = require('./track');
const { UserError } = require('../core/errors');

function isUrl(input) {
  return /^https?:\/\//i.test(String(input).trim());
}

/**
 * Should this URL be expanded into many tracks?
 * A `watch?v=…&list=…` link is treated as the single video the user clicked,
 * which is almost always what they meant when they copied it from the player.
 */
function looksLikePlaylist(url) {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.replace(/^www\./, '');

    if (/(youtube\.com|youtube-nocookie\.com|music\.youtube\.com)$/.test(host)) {
      if (parsed.pathname === '/playlist' && parsed.searchParams.has('list')) return true;
      return false;
    }
    if (host.endsWith('soundcloud.com')) {
      return parsed.pathname.includes('/sets/');
    }
    if (host.endsWith('bandcamp.com')) {
      return parsed.pathname.includes('/album/');
    }
    return false;
  } catch {
    return false;
  }
}

/**
 * Turn whatever the user typed into tracks.
 *
 * @param {string} query    URL or free-text search
 * @param {object} requester Discord user who asked
 * @returns {Promise<{tracks: Track[], playlist: {name: string, url: string}|null, truncated: number}>}
 */
async function resolveQuery(query, requester) {
  const input = String(query || '').trim();
  if (!input) throw new UserError('Give me something to play — a song name or a link.');

  const limit = config.music.maxPlaylistSize;

  // ── Spotify ────────────────────────────────────────────────────────────────
  if (spotify.isSpotifyUrl(input)) {
    const result = await spotify.resolve(input, limit);
    if (!result.seeds.length) throw new UserError('That Spotify link has no playable tracks.');

    const tracks = result.seeds.map((seed) => Track.fromSpotifySeed(seed, requester));
    return {
      tracks,
      playlist:
        result.type === 'track' ? null : { name: result.name, url: result.url, source: 'Spotify' },
      truncated: 0,
    };
  }

  // ── Any other link: yt-dlp handles YouTube, SoundCloud and friends ─────────
  if (isUrl(input)) {
    if (looksLikePlaylist(input)) {
      const playlist = await ytdlp.getPlaylist(input, limit);
      if (!playlist.entries.length) throw new UserError('That playlist is empty or private.');

      return {
        tracks: playlist.entries.map((e) => Track.fromYtdlp(e, requester)),
        playlist: {
          name: playlist.title,
          url: playlist.url,
          source: ytdlp.detectSource(input) === 'soundcloud' ? 'SoundCloud' : 'YouTube',
        },
        truncated: playlist.entries.length >= limit ? limit : 0,
      };
    }

    const info = await ytdlp.getInfo(input);
    return { tracks: [Track.fromYtdlp(info, requester)], playlist: null, truncated: 0 };
  }

  // ── Free-text search ───────────────────────────────────────────────────────
  const [first] = await ytdlp.search(input, 1);
  if (!first) throw new UserError(`No results for **${input}**.`);
  return { tracks: [Track.fromYtdlp(first, requester)], playlist: null, truncated: 0 };
}

/** Multiple candidates, for the /search picker. */
async function searchMany(query, count = 8, requester = null) {
  const results = await ytdlp.search(query, count);
  if (!results.length) throw new UserError(`No results for **${query}**.`);
  return results.map((r) => Track.fromYtdlp(r, requester));
}

module.exports = { resolveQuery, searchMany, isUrl, looksLikePlaylist };
