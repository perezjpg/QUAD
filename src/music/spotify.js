'use strict';

const config = require('../config');
const logger = require('../core/logger');
const { UserError } = require('../core/errors');

const API = 'https://api.spotify.com/v1';
const TOKEN_URL = 'https://accounts.spotify.com/api/token';

let token = null;
let tokenExpiresAt = 0;
let inflight = null;

/**
 * Spotify does not serve playable audio to third parties, so QUAD only reads
 * metadata here (title + artist) and finds the matching audio on YouTube when
 * the track actually reaches the front of the queue.
 */

const URL_PATTERN =
  /(?:open\.spotify\.com\/(?:intl-[a-z-]+\/)?(track|album|playlist|artist)\/([A-Za-z0-9]+))|(?:spotify:(track|album|playlist|artist):([A-Za-z0-9]+))/i;

function parseUrl(input) {
  const match = String(input).match(URL_PATTERN);
  if (!match) return null;
  return {
    type: (match[1] || match[3]).toLowerCase(),
    id: match[2] || match[4],
  };
}

function isSpotifyUrl(input) {
  return /(?:open\.spotify\.com|spotify:)/i.test(String(input));
}

async function getToken() {
  if (token && Date.now() < tokenExpiresAt - 30_000) return token;
  if (inflight) return inflight;

  inflight = (async () => {
    const basic = Buffer.from(
      `${config.spotify.clientId}:${config.spotify.clientSecret}`,
    ).toString('base64');

    const res = await fetch(TOKEN_URL, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${basic}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: 'grant_type=client_credentials',
      signal: AbortSignal.timeout(15_000),
    });

    if (!res.ok) {
      logger.error('Spotify auth failed:', res.status, await res.text().catch(() => ''));
      throw new UserError(
        'Spotify credentials were rejected. Check `SPOTIFY_CLIENT_ID` and `SPOTIFY_CLIENT_SECRET` in your .env.',
      );
    }

    const body = await res.json();
    token = body.access_token;
    tokenExpiresAt = Date.now() + body.expires_in * 1000;
    return token;
  })().finally(() => {
    inflight = null;
  });

  return inflight;
}

async function api(path) {
  const accessToken = await getToken();
  const res = await fetch(`${API}${path}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
    signal: AbortSignal.timeout(20_000),
  });

  if (res.status === 404) throw new UserError('That Spotify link does not exist or is private.');
  if (res.status === 429) throw new UserError('Spotify is rate-limiting us. Try again shortly.');
  if (!res.ok) {
    logger.error('Spotify API error:', res.status, path);
    throw new UserError(`Spotify returned an error (${res.status}).`);
  }
  return res.json();
}

/** Walk `next` links, capped so a 10k-track playlist cannot hang the bot. */
async function paginate(path, limit) {
  const items = [];
  let next = path;

  while (next && items.length < limit) {
    const page = await api(next);
    items.push(...(page.items || []));
    next = page.next ? page.next.replace(API, '') : null;
  }
  return items.slice(0, limit);
}

function toSeed(track, fallbackArt = null) {
  if (!track || !track.name) return null;
  const artists = (track.artists || []).map((a) => a.name).filter(Boolean);
  return {
    title: track.name,
    artist: artists.join(', ') || 'Unknown artist',
    // What we hand to YouTube search.
    query: `${artists[0] ? `${artists[0]} - ` : ''}${track.name}`,
    duration: track.duration_ms ? Math.round(track.duration_ms / 1000) : 0,
    thumbnail: track.album?.images?.[0]?.url ?? fallbackArt,
  };
}

/**
 * Resolve any Spotify URL to search seeds.
 * @returns {Promise<{type: string, name: string, url: string, seeds: object[]}>}
 */
async function resolve(input, limit = config.music.maxPlaylistSize) {
  if (!config.spotify.enabled) {
    throw new UserError(
      'Spotify support is off. Add `SPOTIFY_CLIENT_ID` and `SPOTIFY_CLIENT_SECRET` to your .env, then restart the bot.',
    );
  }

  const parsed = parseUrl(input);
  if (!parsed) throw new UserError('That does not look like a Spotify track, album, playlist or artist link.');

  const { type, id } = parsed;

  if (type === 'track') {
    const track = await api(`/tracks/${id}`);
    const seed = toSeed(track);
    if (!seed) throw new UserError('Could not read that Spotify track.');
    return { type, name: seed.title, url: track.external_urls?.spotify ?? input, seeds: [seed] };
  }

  if (type === 'album') {
    const album = await api(`/albums/${id}`);
    const art = album.images?.[0]?.url ?? null;
    const items = await paginate(`/albums/${id}/tracks?limit=50`, limit);
    const seeds = items.map((t) => toSeed(t, art)).filter(Boolean);
    return { type, name: album.name, url: album.external_urls?.spotify ?? input, seeds };
  }

  if (type === 'playlist') {
    const playlist = await api(`/playlists/${id}?fields=name,external_urls,images`);
    const art = playlist.images?.[0]?.url ?? null;
    const items = await paginate(
      `/playlists/${id}/tracks?limit=100&fields=next,items(track(name,duration_ms,artists(name),album(images)))`,
      limit,
    );
    const seeds = items.map((i) => toSeed(i.track, art)).filter(Boolean);
    return { type, name: playlist.name, url: playlist.external_urls?.spotify ?? input, seeds };
  }

  // artist
  const artist = await api(`/artists/${id}`);
  const top = await api(`/artists/${id}/top-tracks?market=US`);
  const seeds = (top.tracks || []).map((t) => toSeed(t)).filter(Boolean);
  return {
    type,
    name: `${artist.name} — top tracks`,
    url: artist.external_urls?.spotify ?? input,
    seeds,
  };
}

module.exports = { isSpotifyUrl, parseUrl, resolve };
