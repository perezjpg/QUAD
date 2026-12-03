'use strict';

const { spawn } = require('node:child_process');
const { createAudioResource, StreamType } = require('@discordjs/voice');
const config = require('../config');
const logger = require('../core/logger');

/**
 * Text-to-speech through Google Translate's public endpoint.
 *
 * No account and no API key, which is the whole point — this bot is meant to
 * run on someone's own machine without signing up for anything. The endpoint
 * caps each request at roughly 200 characters, so longer text is split and
 * spoken as consecutive clips.
 */
const TTS_HOST = 'https://translate.google.com/translate_tts';
const CHUNK_CHARS = 190;
const MAX_CHARS = 600;

/** The endpoint refuses requests that do not look like a browser. */
const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0 Safari/537.36';

/**
 * Strip what should not be read aloud. Without this the bot cheerfully
 * pronounces "less than colon party blob colon 1234567890 greater than".
 */
function speakable(input) {
  return input
    .replace(/<a?:(\w+):\d+>/g, '$1')          // custom emoji → its name
    .replace(/<@!?\d+>/g, '')                   // user mentions
    .replace(/<#\d+>/g, '')                     // channel mentions
    .replace(/<@&\d+>/g, '')                    // role mentions
    .replace(/https?:\/\/\S+/g, 'link')         // URLs
    .replace(/```[\s\S]*?```/g, 'code block')
    .replace(/[*_~`|]/g, '')                    // markdown emphasis
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Split into clips the endpoint will accept, breaking at sentence ends where
 * possible and word boundaries otherwise, so clips do not cut mid-word.
 */
function split(text) {
  if (text.length <= CHUNK_CHARS) return [text];

  const chunks = [];
  let current = '';

  for (const piece of text.split(/(?<=[.!?,;:])\s+/)) {
    for (const word of piece.split(' ')) {
      // A single word longer than the cap has to be hard-split.
      if (word.length > CHUNK_CHARS) {
        if (current) chunks.push(current.trim());
        current = '';
        for (let i = 0; i < word.length; i += CHUNK_CHARS) {
          chunks.push(word.slice(i, i + CHUNK_CHARS));
        }
        continue;
      }
      if (`${current} ${word}`.trim().length > CHUNK_CHARS) {
        chunks.push(current.trim());
        current = word;
      } else {
        current = `${current} ${word}`.trim();
      }
    }
  }

  if (current.trim()) chunks.push(current.trim());
  return chunks.filter(Boolean);
}

/** Endpoint URL for one clip. idx/total keep prosody sane across a split. */
function urlFor(chunk, lang, index, total, textLength) {
  const params = new URLSearchParams({
    ie: 'UTF-8',
    q: chunk,
    tl: lang,
    total: String(total),
    idx: String(index),
    textlen: String(textLength),
    client: 'tw-ob',
  });
  return `${TTS_HOST}?${params}`;
}

/** Every clip needed to say `text`, in order. */
function clipsFor(text, lang = 'en') {
  const clean = speakable(text);
  if (!clean) return { clips: [], clean };

  const parts = split(clean);
  const clips = parts.map((part, i) => urlFor(part, lang, i, parts.length, clean.length));
  return { clips, clean };
}

/**
 * An audio resource for one clip. ffmpeg fetches the MP3 itself and hands back
 * raw PCM, exactly as the music pipeline does.
 */
function resourceFor(url) {
  const ffmpeg = spawn(
    config.bin.ffmpeg,
    [
      '-user_agent', USER_AGENT,
      '-reconnect', '1',
      '-reconnect_streamed', '1',
      '-reconnect_delay_max', '5',
      '-i', url,
      '-vn',
      '-loglevel', 'error',
      '-f', 's16le',
      '-ar', '48000',
      '-ac', '2',
      'pipe:1',
    ],
    { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] },
  );

  ffmpeg.on('error', (err) => logger.debug('tts ffmpeg:', err.message));
  ffmpeg.stderr?.on('data', (d) => logger.debug('tts ffmpeg:', String(d).trim()));

  const resource = createAudioResource(ffmpeg.stdout, {
    inputType: StreamType.Raw,
    inlineVolume: true,
  });

  return { resource, process: ffmpeg };
}

module.exports = { clipsFor, resourceFor, speakable, split, MAX_CHARS, CHUNK_CHARS };
