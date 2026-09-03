'use strict';

const { spawn } = require('node:child_process');
const config = require('../config');
const logger = require('../core/logger');
const { UserError } = require('../core/errors');

const BASE_ARGS = [
  '--no-warnings',
  '--no-check-certificate',
  '--ignore-config', // never read the user's global yt-dlp config
  '--geo-bypass',
];

function withCookies(args) {
  return config.bin.cookies ? [...args, '--cookies', config.bin.cookies] : args;
}

/** Pull the useful line out of yt-dlp's stderr noise. */
function cleanError(stderr) {
  const lines = String(stderr || '')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  // Prefer yt-dlp's own ERROR line; otherwise show whatever it last said, so a
  // bad flag or a missing binary doesn't get reported as a generic failure.
  const line = lines.filter((l) => l.startsWith('ERROR:')).pop() ?? lines.pop();
  if (!line) return 'yt-dlp could not process that link.';

  return line
    .replace(/^ERROR:\s*/, '')
    .replace(/\[[^\]]+\]\s*[\w-]+:\s*/, '')
    .replace(/;\s*please report this issue.*/is, '')
    .trim();
}

/** Run yt-dlp and resolve with stdout. Rejects with a UserError on failure. */
function run(args, { timeout = 45_000 } = {}) {
  return new Promise((resolve, reject) => {
    const finalArgs = withCookies([...BASE_ARGS, ...args]);
    logger.debug('yt-dlp', finalArgs.join(' '));

    const child = spawn(config.bin.ytdlp, finalArgs, {
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    let stdout = '';
    let stderr = '';
    let settled = false;

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      child.kill('SIGKILL');
      reject(new UserError('That lookup took too long. Try again, or use a direct link.'));
    }, timeout);

    child.stdout.on('data', (d) => {
      stdout += d;
    });
    child.stderr.on('data', (d) => {
      stderr += d;
    });

    child.on('error', (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(
        err.code === 'ENOENT'
          ? new UserError(
              'yt-dlp is missing. Run `npm install` again, or set `YTDLP_PATH` in your .env.',
            )
          : err,
      );
    });

    child.on('close', (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (code === 0 && stdout.trim()) return resolve(stdout);
      if (code === 0) return reject(new UserError('No results found.'));
      logger.debug('yt-dlp failed:', stderr.slice(0, 500));
      reject(new UserError(cleanError(stderr)));
    });
  });
}

/** One JSON object (single video / whole playlist). */
async function dumpSingleJson(target, extra = []) {
  const out = await run(['--dump-single-json', ...extra, target]);
  return JSON.parse(out);
}

/** One JSON object per line (search results, flat playlists). */
async function dumpJsonLines(target, extra = []) {
  const out = await run(['--dump-json', ...extra, target]);
  return out
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => {
      try {
        return JSON.parse(l);
      } catch {
        return null;
      }
    })
    .filter(Boolean);
}

function bestThumbnail(info) {
  if (info.thumbnail) return info.thumbnail;
  if (Array.isArray(info.thumbnails) && info.thumbnails.length) {
    return info.thumbnails[info.thumbnails.length - 1]?.url ?? null;
  }
  if (info.id && (info.ie_key === 'Youtube' || info.extractor_key === 'Youtube')) {
    return `https://i.ytimg.com/vi/${info.id}/hqdefault.jpg`;
  }
  return null;
}

/** yt-dlp JSON → the shape Track wants. */
function toTrackData(info) {
  const url =
    info.webpage_url ||
    info.original_url ||
    (info.id && info.ie_key === 'Youtube' ? `https://www.youtube.com/watch?v=${info.id}` : null) ||
    info.url;

  return {
    title: info.title || info.fulltitle || 'Unknown title',
    url,
    duration: Number.isFinite(info.duration) ? info.duration : 0,
    thumbnail: bestThumbnail(info),
    author: info.uploader || info.channel || info.artist || info.uploader_id || 'Unknown',
    isStream: Boolean(info.is_live || info.live_status === 'is_live'),
    source: detectSource(info.extractor_key || info.ie_key || url || ''),
  };
}

function detectSource(hint) {
  const text = String(hint).toLowerCase();
  if (text.includes('soundcloud')) return 'soundcloud';
  if (text.includes('youtube') || text.includes('youtu.be')) return 'youtube';
  if (text.includes('bandcamp')) return 'bandcamp';
  if (text.includes('twitch')) return 'twitch';
  if (text.includes('vimeo')) return 'vimeo';
  return 'direct';
}

/** Search YouTube and return lightweight metadata. */
async function search(query, limit = 1) {
  const entries = await dumpJsonLines(`ytsearch${limit}:${query}`, ['--flat-playlist']);
  return entries.map(toTrackData);
}

/** Full metadata for one URL (no playlist expansion). */
async function getInfo(url) {
  const info = await dumpSingleJson(url, ['--no-playlist']);
  return toTrackData(info);
}

/** Playlist metadata plus its entries, without extracting each video. */
async function getPlaylist(url, limit) {
  const info = await dumpSingleJson(url, [
    '--flat-playlist',
    '--playlist-end',
    String(Math.max(1, limit)),
  ]);

  const entries = (info.entries || [])
    .filter((e) => e && (e.url || e.id))
    .map(toTrackData)
    .filter((t) => t.url);

  return { title: info.title || 'Playlist', url: info.webpage_url || url, entries };
}

/**
 * Direct CDN URL for the best audio-only stream.
 * ffmpeg reads this straight over HTTP, which is far lighter than piping
 * the whole download through a second process.
 */
async function getAudioUrl(url) {
  const out = await run([
    '-f',
    'bestaudio[acodec=opus]/bestaudio/best',
    '--get-url',
    '--no-playlist',
    url,
  ]);
  const direct = out.split('\n').map((l) => l.trim()).filter(Boolean)[0];
  if (!direct) throw new UserError('Could not get a playable audio stream for that track.');
  return direct;
}

/**
 * Fallback playback path: yt-dlp writes the audio to stdout and we pipe it into
 * ffmpeg. Slower and heavier than getAudioUrl(), but survives hosts whose direct
 * URLs are IP-locked or expire immediately.
 */
function spawnDownload(url) {
  const args = withCookies([
    ...BASE_ARGS,
    '-f',
    'bestaudio[acodec=opus]/bestaudio/best',
    '--no-playlist',
    '-o',
    '-',
    url,
  ]);
  return spawn(config.bin.ytdlp, args, {
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'ignore'],
  });
}

async function version() {
  const out = await run(['--version'], { timeout: 15_000 });
  return out.trim();
}

module.exports = {
  search,
  getInfo,
  getPlaylist,
  getAudioUrl,
  spawnDownload,
  detectSource,
  version,
};
