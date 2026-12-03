'use strict';

const path = require('node:path');
const fs = require('node:fs');

require('dotenv').config({ path: path.join(__dirname, '..', '.env'), quiet: true });

const ROOT = path.join(__dirname, '..');

/** Resolve a binary: explicit env override first, then the npm-bundled copy. */
function resolveBinary(envValue, bundledResolver, name) {
  if (envValue && envValue.trim()) {
    const p = envValue.trim();
    if (!fs.existsSync(p)) {
      throw new Error(`${name} path from .env does not exist: ${p}`);
    }
    return p;
  }
  try {
    const bundled = bundledResolver();
    if (bundled && fs.existsSync(bundled)) return bundled;
  } catch {
    /* fall through to PATH lookup */
  }
  // Last resort: assume it is on the system PATH.
  return name.toLowerCase();
}

const ffmpegPath = resolveBinary(
  process.env.FFMPEG_PATH,
  () => require('ffmpeg-static'),
  'ffmpeg',
);

const ytdlpPath = resolveBinary(
  process.env.YTDLP_PATH,
  () => {
    const dir = path.dirname(require.resolve('youtube-dl-exec/package.json'));
    const exe = process.platform === 'win32' ? 'yt-dlp.exe' : 'yt-dlp';
    return path.join(dir, 'bin', exe);
  },
  'yt-dlp',
);

// prism-media (used by @discordjs/voice) discovers ffmpeg through this variable.
// It must be set before prism-media is first required, which is why config.js is
// the very first import in src/index.js.
process.env.FFMPEG_PATH = ffmpegPath;

function num(value, fallback) {
  const n = Number.parseInt(value, 10);
  return Number.isFinite(n) ? n : fallback;
}

function list(value) {
  return String(value || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

const config = {
  root: ROOT,
  dataDir: process.env.QUAD_DATA_DIR || path.join(ROOT, 'data'),

  token: process.env.DISCORD_TOKEN || '',
  clientId: process.env.CLIENT_ID || '',
  guildId: process.env.GUILD_ID || '',
  defaultPrefix: process.env.DEFAULT_PREFIX || '!',
  ownerIds: list(process.env.OWNER_IDS),

  spotify: {
    clientId: process.env.SPOTIFY_CLIENT_ID || '',
    clientSecret: process.env.SPOTIFY_CLIENT_SECRET || '',
    get enabled() {
      return Boolean(this.clientId && this.clientSecret);
    },
  },

  music: {
    leaveOnIdleSeconds: num(process.env.LEAVE_ON_IDLE_SECONDS, 300),
    defaultVolume: Math.min(200, Math.max(0, num(process.env.DEFAULT_VOLUME, 100))),
    maxPlaylistSize: num(process.env.MAX_PLAYLIST_SIZE, 200),
  },

  bin: {
    ffmpeg: ffmpegPath,
    ytdlp: ytdlpPath,
    cookies: process.env.YTDLP_COOKIES || '',
  },

  logLevel: process.env.LOG_LEVEL || 'info',

  // Brand colours used across every embed.
  colors: {
    // Cyber-Tactical Dark UI
    primary: 0x00f0ff, // cyan
    success: 0x00e676, // green
    warning: 0xffb300, // amber (not in the spec palette, needed for warnings)
    error: 0xff2a5f, // red
    neutral: 0x2b3240, // slate, for quiet embeds
    background: 0x0b0e14, // card backgrounds (rank and welcome images)
    music: 0x00f0ff,
  },
};

/** Throws a friendly error if the bot cannot possibly start. */
config.assertReady = function assertReady() {
  const missing = [];
  if (!config.token) missing.push('DISCORD_TOKEN');
  if (!config.clientId) missing.push('CLIENT_ID');
  if (missing.length) {
    throw new Error(
      `Missing required setting(s): ${missing.join(', ')}.\n` +
        'Copy .env.example to .env and fill them in. See README.md for where to find each value.',
    );
  }
};

module.exports = config;
