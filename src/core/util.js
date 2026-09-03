'use strict';

/** Seconds → `3:07` / `1:02:33`. Streams (0/Infinity) become `LIVE`. */
function formatDuration(seconds) {
  if (!Number.isFinite(seconds) || seconds <= 0) return 'LIVE';
  const total = Math.floor(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

/**
 * Parse human durations: `90`, `1:30`, `2m`, `1h30m`, `45s`, `1d12h`.
 * Returns seconds, or null when nothing sensible was found.
 */
function parseDuration(input) {
  if (input == null) return null;
  const text = String(input).trim().toLowerCase();
  if (!text) return null;

  // Clock form: mm:ss or hh:mm:ss
  if (/^\d+(:\d{1,2}){1,2}$/.test(text)) {
    return text
      .split(':')
      .map(Number)
      .reduce((acc, part) => acc * 60 + part, 0);
  }

  // Bare number = seconds
  if (/^\d+(\.\d+)?$/.test(text)) return Math.floor(Number(text));

  // Unit form: 1d2h3m4s
  const units = { d: 86400, h: 3600, m: 60, s: 1 };
  const matches = text.matchAll(/(\d+(?:\.\d+)?)\s*(d|h|m|s)/g);
  let total = 0;
  let found = false;
  for (const [, value, unit] of matches) {
    total += Number(value) * units[unit];
    found = true;
  }
  return found ? Math.floor(total) : null;
}

/** Truncate to `max` characters, adding an ellipsis when cut. */
function truncate(text, max = 100) {
  const str = String(text ?? '');
  return str.length <= max ? str : `${str.slice(0, max - 1)}…`;
}

/** Strip Discord markdown so titles cannot break out of an embed line. */
function escapeMarkdown(text) {
  return String(text ?? '').replace(/([\\`*_~|>[\]()])/g, '\\$1');
}

/** Split an array into chunks of `size`. */
function chunk(array, size) {
  const out = [];
  for (let i = 0; i < array.length; i += size) out.push(array.slice(i, i + size));
  return out;
}

/** Fisher–Yates, in place. */
function shuffle(array) {
  for (let i = array.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [array[i], array[j]] = [array[j], array[i]];
  }
  return array;
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** A text progress bar, e.g. `▬▬▬🔘▬▬▬▬▬`. */
function progressBar(current, total, length = 16) {
  if (!Number.isFinite(total) || total <= 0) return '🔴 LIVE';
  const ratio = Math.min(1, Math.max(0, current / total));
  const position = Math.round(ratio * (length - 1));
  return '▬'.repeat(position) + '🔘' + '▬'.repeat(length - 1 - position);
}

/** Discord relative timestamp, e.g. `<t:1700000000:R>`. */
function timestamp(date, style = 'R') {
  const seconds = Math.floor(new Date(date).getTime() / 1000);
  return `<t:${seconds}:${style}>`;
}

/** Random integer in [min, max]. */
function randomInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

/** Pick a random element. */
function pick(array) {
  return array[Math.floor(Math.random() * array.length)];
}

module.exports = {
  formatDuration,
  parseDuration,
  truncate,
  escapeMarkdown,
  chunk,
  shuffle,
  sleep,
  progressBar,
  timestamp,
  randomInt,
  pick,
};
