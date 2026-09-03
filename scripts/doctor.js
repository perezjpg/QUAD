'use strict';

/**
 * Pre-flight check: verifies everything QUAD Bot needs before you start it.
 * Run with `npm run doctor`.
 */

const path = require('node:path');
const fs = require('node:fs');
const { spawnSync } = require('node:child_process');

const config = require(path.join(__dirname, '..', 'src', 'config'));

const results = [];
let failures = 0;
let warnings = 0;

function ok(label, detail = '') {
  results.push(['✅', label, detail]);
}
function warn(label, detail = '') {
  warnings += 1;
  results.push(['⚠️ ', label, detail]);
}
function fail(label, detail = '') {
  failures += 1;
  results.push(['❌', label, detail]);
}

// ─── Node ────────────────────────────────────────────────────────────────────
const major = Number(process.versions.node.split('.')[0]);
if (major >= 18) ok('Node.js', `v${process.versions.node}`);
else fail('Node.js', `v${process.versions.node} — discord.js v14 needs Node 18 or newer.`);

// ─── .env ────────────────────────────────────────────────────────────────────
const envPath = path.join(config.root, '.env');
if (!fs.existsSync(envPath)) {
  fail('.env file', 'Missing. Copy .env.example to .env and fill it in.');
} else {
  ok('.env file', envPath);
}

if (config.token) ok('DISCORD_TOKEN', `set (${config.token.length} chars)`);
else fail('DISCORD_TOKEN', 'Not set — the bot cannot log in.');

if (config.clientId) ok('CLIENT_ID', config.clientId);
else fail('CLIENT_ID', 'Not set — slash commands cannot be registered.');

if (config.guildId) ok('GUILD_ID', `${config.guildId} (instant command updates)`);
else warn('GUILD_ID', 'Not set — slash commands register globally and take up to an hour.');

if (config.spotify.enabled) ok('Spotify credentials', 'set — Spotify links will work');
else warn('Spotify credentials', 'Not set — Spotify links will be rejected. YouTube/SoundCloud still work.');

// ─── Binaries ────────────────────────────────────────────────────────────────
function probe(label, binary, args) {
  const result = spawnSync(binary, args, { encoding: 'utf8', windowsHide: true, timeout: 30_000 });
  if (result.error) {
    fail(label, `${binary} — ${result.error.code === 'ENOENT' ? 'not found' : result.error.message}`);
    return null;
  }
  const version = String(result.stdout || result.stderr).split('\n')[0].trim();
  ok(label, version.slice(0, 70));
  return version;
}

probe('ffmpeg', config.bin.ffmpeg, ['-version']);
probe('yt-dlp', config.bin.ytdlp, ['--version']);

// ─── Voice dependencies ──────────────────────────────────────────────────────
let opus = null;
try {
  require('@discordjs/opus');
  opus = 'native (@discordjs/opus)';
} catch {
  try {
    require('opusscript');
    opus = 'opusscript (pure JS fallback)';
  } catch {
    /* none */
  }
}
if (opus?.startsWith('native')) ok('Opus encoder', opus);
else if (opus) warn('Opus encoder', `${opus} — works, but uses more CPU than the native build.`);
else fail('Opus encoder', 'Neither @discordjs/opus nor opusscript loaded. Run npm install.');

try {
  require('libsodium-wrappers');
  ok('Voice encryption', 'libsodium-wrappers');
} catch {
  fail('Voice encryption', 'libsodium-wrappers failed to load. Run npm install.');
}

// ─── Commands ────────────────────────────────────────────────────────────────
try {
  const { Collection } = require('discord.js');
  const { loadCommands } = require(path.join(config.root, 'src', 'handlers', 'commands'));
  const stub = { commands: new Collection(), aliases: new Collection() };
  const { loaded, failed } = loadCommands(stub);

  if (failed) fail('Command files', `${loaded} loaded, ${failed} failed — see the errors above.`);
  else ok('Command files', `${loaded} loaded`);
} catch (err) {
  fail('Command files', err.message);
}

// ─── Network ─────────────────────────────────────────────────────────────────
async function checkNetwork() {
  const targets = [
    ['Discord API', 'https://discord.com/api/v10/gateway'],
    ['YouTube', 'https://www.youtube.com/'],
  ];

  for (const [label, url] of targets) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(8000), method: 'HEAD' });
      if (res.ok || res.status === 405) ok(`Reachable: ${label}`);
      else warn(`Reachable: ${label}`, `HTTP ${res.status}`);
    } catch (err) {
      fail(`Reachable: ${label}`, err.message);
    }
  }
}

// ─── Report ──────────────────────────────────────────────────────────────────
async function main() {
  await checkNetwork();

  const width = Math.max(...results.map(([, label]) => label.length));
  console.log('\nQUAD Bot — pre-flight check\n');
  for (const [icon, label, detail] of results) {
    console.log(`${icon} ${label.padEnd(width)}  ${detail}`);
  }

  console.log('');
  if (failures) {
    console.log(`${failures} problem(s) must be fixed before the bot will work.`);
    process.exitCode = 1;
  } else if (warnings) {
    console.log(`Ready to start. ${warnings} optional feature(s) are not configured.`);
  } else {
    console.log('Everything checks out. Run `npm run deploy` then `npm start`.');
  }
}

main();
