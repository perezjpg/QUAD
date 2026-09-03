'use strict';

const config = require('../config');

const LEVELS = { debug: 10, info: 20, warn: 30, error: 40, silent: 99 };
const threshold = LEVELS[config.logLevel] ?? LEVELS.info;

const COLOR = {
  debug: '\x1b[90m',
  info: '\x1b[36m',
  warn: '\x1b[33m',
  error: '\x1b[31m',
  reset: '\x1b[0m',
  dim: '\x1b[90m',
};

const supportsColor = process.stdout.isTTY && !process.env.NO_COLOR;

function paint(color, text) {
  return supportsColor ? `${color}${text}${COLOR.reset}` : text;
}

function stamp() {
  return new Date().toTimeString().slice(0, 8);
}

function emit(level, args) {
  if (LEVELS[level] < threshold) return;
  const tag = paint(COLOR[level], level.toUpperCase().padEnd(5));
  const time = paint(COLOR.dim, stamp());
  const stream = level === 'error' || level === 'warn' ? console.error : console.log;
  stream(`${time} ${tag}`, ...args);
}

const logger = {
  debug: (...a) => emit('debug', a),
  info: (...a) => emit('info', a),
  warn: (...a) => emit('warn', a),
  error: (...a) => emit('error', a),

  /** Banner printed once on startup. */
  banner(text) {
    if (LEVELS.info < threshold) return;
    console.log(paint(COLOR.info, text));
  },
};

module.exports = logger;
