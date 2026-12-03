'use strict';

const { spawn } = require('node:child_process');
const { EventEmitter } = require('node:events');
const {
  joinVoiceChannel,
  createAudioPlayer,
  createAudioResource,
  entersState,
  AudioPlayerStatus,
  VoiceConnectionStatus,
  NoSubscriberBehavior,
  StreamType,
} = require('@discordjs/voice');
const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  PermissionsBitField,
} = require('discord.js');

const config = require('../config');
const logger = require('../core/logger');
const embeds = require('../core/embeds');
const ytdlp = require('./ytdlp');
const { Track } = require('./track');
const tts = require('../services/tts');
const { UserError } = require('../core/errors');
const { formatDuration, truncate, escapeMarkdown, shuffle } = require('../core/util');

/**
 * ffmpeg filter chains, applied between the input and the output format.
 * Changing one restarts the current track at its current position, because a
 * filter graph cannot be swapped into a running ffmpeg process.
 */
/** How far into a YouTube mix to look for an unplayed autoplay pick. */
const AUTOPLAY_LOOKAHEAD = 15;

const FILTERS = {
  bassboost: 'bass=g=15,dynaudnorm=f=200',
  nightcore: 'aresample=48000,asetrate=48000*1.25',
  vaporwave: 'aresample=48000,asetrate=48000*0.8,atempo=1.1',
  '8d': 'apulsator=hz=0.09',
  treble: 'treble=g=5',
  karaoke: 'stereotools=mlev=0.03',
  earrape: 'acrusher=level_in=4:level_out=8:bits=8:mode=log',
};

const LOOP_MODES = ['off', 'track', 'queue'];
const MAX_CONSECUTIVE_FAILURES = 5;
const HISTORY_LIMIT = 50;

/** Playback controls attached to the now-playing message. */
function controlRow(paused) {
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('music:playpause')
      .setEmoji(paused ? '▶️' : '⏸️')
      .setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId('music:skip').setEmoji('⏭️').setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId('music:stop').setEmoji('⏹️').setStyle(ButtonStyle.Danger),
    new ButtonBuilder().setCustomId('music:loop').setEmoji('🔁').setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId('music:queue').setEmoji('📜').setStyle(ButtonStyle.Secondary),
  );
}

class GuildPlayer extends EventEmitter {
  constructor(manager, guild, voiceChannel, textChannel) {
    super();
    this.manager = manager;
    this.client = manager.client;
    this.guild = guild;
    this.voiceChannel = voiceChannel;
    this.textChannel = textChannel;

    /** @type {import('./track').Track[]} */
    this.queue = [];
    /** @type {import('./track').Track|null} */
    this.current = null;
    /** @type {import('./track').Track[]} newest first */
    this.history = [];

    this.loop = 'off';
    this.volume = config.music.defaultVolume;
    this.destroyed = false;

    // Transient flags read once by the Idle handler.
    this.skipping = false;
    this.seeking = false;
    this.starting = false;
    this.failureStreak = 0;
    this.seekOffset = 0;
    /** Active ffmpeg filter name, or null. */
    this.filter = null;
    /** When true the idle timer never fires — 24/7 mode. */
    this.stayConnected = false;
    /** True while a TTS clip has the voice channel. */
    this.speaking = false;
    /** Queue related tracks when the queue runs dry. */
    this.autoplay = false;

    this.connection = null;
    this.subscription = null;
    this.resource = null;
    this.processes = [];
    this.idleTimer = null;
    this.nowPlayingMessage = null;

    this.audioPlayer = createAudioPlayer({
      behaviors: { noSubscriber: NoSubscriberBehavior.Pause },
    });

    this.#wireAudioPlayer();
  }

  // ─── Connection ────────────────────────────────────────────────────────────

  async connect(voiceChannel = this.voiceChannel) {
    const me = this.guild.members.me;
    const perms = voiceChannel.permissionsFor(me);
    if (!perms?.has(PermissionsBitField.Flags.Connect)) {
      throw new UserError(`I don't have permission to join ${voiceChannel}.`);
    }
    if (!perms.has(PermissionsBitField.Flags.Speak)) {
      throw new UserError(`I don't have permission to speak in ${voiceChannel}.`);
    }
    if (voiceChannel.full && !perms.has(PermissionsBitField.Flags.MoveMembers)) {
      throw new UserError(`${voiceChannel} is full.`);
    }

    this.voiceChannel = voiceChannel;

    if (this.connection && this.connection.state.status !== VoiceConnectionStatus.Destroyed) {
      if (this.connection.joinConfig.channelId !== voiceChannel.id) {
        this.connection.rejoin({ channelId: voiceChannel.id, selfDeaf: true, selfMute: false });
      }
      return this;
    }

    this.connection = joinVoiceChannel({
      channelId: voiceChannel.id,
      guildId: this.guild.id,
      adapterCreator: this.guild.voiceAdapterCreator,
      selfDeaf: true,
    });

    this.#wireConnection();

    try {
      await entersState(this.connection, VoiceConnectionStatus.Ready, 30_000);
    } catch {
      this.destroy();
      throw new UserError(
        'Could not connect to the voice channel in time. Check my permissions and try again.',
      );
    }

    this.subscription = this.connection.subscribe(this.audioPlayer);
    return this;
  }

  #wireConnection() {
    this.connection.on(VoiceConnectionStatus.Disconnected, async () => {
      try {
        // Either a channel move or a brief network blip — give it a moment.
        await Promise.race([
          entersState(this.connection, VoiceConnectionStatus.Signalling, 5_000),
          entersState(this.connection, VoiceConnectionStatus.Connecting, 5_000),
        ]);
      } catch {
        logger.debug(`[music:${this.guild.id}] disconnected for good, cleaning up`);
        this.destroy();
      }
    });

    this.connection.on('error', (err) => {
      logger.error(`[music:${this.guild.id}] voice connection error:`, err.message);
    });
  }

  #wireAudioPlayer() {
    this.audioPlayer.on(AudioPlayerStatus.Idle, (oldState) => {
      if (oldState.status === AudioPlayerStatus.Idle) return;
      this.#killProcesses();
      if (this.destroyed) return;

      if (this.seeking) {
        this.seeking = false;
        return; // seek() restarts playback itself
      }
      this.#handleTrackEnd().catch((err) =>
        logger.error(`[music:${this.guild.id}] queue advance failed:`, err),
      );
    });

    this.audioPlayer.on(AudioPlayerStatus.Playing, () => {
      this.#clearIdleTimer();
    });

    this.audioPlayer.on('error', (err) => {
      logger.error(`[music:${this.guild.id}] audio error:`, err.message);
      this.#announce(
        embeds.error(
          `Playback error on **${escapeMarkdown(truncate(this.current?.title ?? 'the current track', 60))}**. Skipping.`,
        ),
      );
      // Treat it as a skip so `loop: track` doesn't put the broken track
      // straight back at the front and retry it forever. The player moves to
      // Idle on its own, which advances the queue.
      this.skipping = true;
    });
  }

  // ─── Queue ─────────────────────────────────────────────────────────────────

  add(tracks, { next = false } = {}) {
    const list = Array.isArray(tracks) ? tracks : [tracks];
    if (next) this.queue.unshift(...list);
    else this.queue.push(...list);
    return list.length;
  }

  /** Start playing if idle. Safe to call after every add. */
  async start() {
    if (this.current || this.starting) return;
    await this.#processQueue();
  }

  async #handleTrackEnd() {
    const finished = this.current;
    this.current = null;

    if (finished) {
      this.history.unshift(finished);
      if (this.history.length > HISTORY_LIMIT) this.history.pop();

      if (this.skipping) {
        this.skipping = false;
      } else if (this.loop === 'track') {
        this.queue.unshift(finished);
      } else if (this.loop === 'queue') {
        this.queue.push(finished);
      }
    }
    this.skipping = false;

    await this.#processQueue();
  }

  async #processQueue() {
    if (this.destroyed || this.starting) return;

    if (!this.queue.length && this.autoplay) {
      await this.#queueRelated();
    }

    if (!this.queue.length) {
      this.current = null;
      await this.#clearNowPlaying();
      // Only worth announcing if something actually played; an empty start
      // (say, straight after /join) should stay quiet.
      if (this.history.length) {
        this.#announce(
          embeds.music('Queue finished. Add more with `/play`, or I\'ll leave shortly.', '⏹️ Done'),
        );
      }
      this.#startIdleTimer();
      return;
    }

    this.starting = true;
    const track = this.queue.shift();
    this.current = track;

    try {
      await this.#playTrack(track);
      this.failureStreak = 0;
      this.starting = false;
      await this.#postNowPlaying();
    } catch (err) {
      this.starting = false;
      this.current = null;
      this.failureStreak += 1;

      const reason = err instanceof UserError ? err.message : 'Could not play that track.';
      logger.warn(`[music:${this.guild.id}] skipping "${track.title}": ${err.message}`);
      this.#announce(
        embeds.error(`Skipped **${escapeMarkdown(truncate(track.title, 60))}** — ${reason}`),
      );

      if (this.failureStreak >= MAX_CONSECUTIVE_FAILURES) {
        this.failureStreak = 0;
        this.queue.length = 0;
        this.#announce(
          embeds.error(
            'Too many tracks failed in a row, so I cleared the queue. This usually means yt-dlp needs updating — run `npm run doctor`.',
          ),
        );
        this.#startIdleTimer();
        return;
      }
      await this.#processQueue();
    }
  }

  async #playTrack(track, seekSeconds = 0) {
    await track.resolve();

    const resource = await this.#createResource(track, seekSeconds);
    this.resource = resource;
    this.seekOffset = seekSeconds;
    resource.volume?.setVolume(this.volume / 100);

    this.audioPlayer.play(resource);
    await entersState(this.audioPlayer, AudioPlayerStatus.Playing, 20_000);
  }

  /**
   * Build the audio pipeline.
   *
   * Preferred: yt-dlp hands us the CDN URL and ffmpeg reads it directly.
   * Fallback: yt-dlp downloads to stdout and we pipe that into ffmpeg, which
   * still works when the direct URL is IP-locked or short-lived.
   */
  async #createResource(track, seekSeconds) {
    try {
      const directUrl = await ytdlp.getAudioUrl(track.url);
      return this.#ffmpegResource({ input: directUrl, seekSeconds, http: true });
    } catch (err) {
      logger.debug(`[music:${this.guild.id}] direct URL failed, piping instead: ${err.message}`);
      const downloader = ytdlp.spawnDownload(track.url);
      this.processes.push(downloader);
      downloader.on('error', () => {});
      return this.#ffmpegResource({ input: 'pipe:0', seekSeconds, stdin: downloader.stdout });
    }
  }

  #ffmpegResource({ input, seekSeconds = 0, http = false, stdin = null }) {
    const args = [];

    if (http) {
      args.push(
        '-reconnect', '1',
        '-reconnect_streamed', '1',
        '-reconnect_on_network_error', '1',
        '-reconnect_delay_max', '5',
      );
    }
    // -ss before -i is the fast seek; harmless at 0 but skip it anyway.
    if (seekSeconds > 0) args.push('-ss', String(seekSeconds));

    args.push('-i', input, '-vn', '-analyzeduration', '0', '-loglevel', 'error');

    // A filter graph has to sit between the input and the output format.
    const chain = FILTERS[this.filter];
    if (chain) args.push('-af', chain);

    args.push('-f', 's16le', '-ar', '48000', '-ac', '2', 'pipe:1');

    const ffmpeg = spawn(config.bin.ffmpeg, args, {
      windowsHide: true,
      stdio: [stdin ? 'pipe' : 'ignore', 'pipe', 'pipe'],
    });
    this.processes.push(ffmpeg);

    ffmpeg.on('error', (err) => logger.error(`[music:${this.guild.id}] ffmpeg:`, err.message));
    ffmpeg.stderr?.on('data', (d) => logger.debug(`[music:${this.guild.id}] ffmpeg:`, String(d).trim()));

    if (stdin) {
      stdin.pipe(ffmpeg.stdin);
      // Broken pipes are expected whenever we skip mid-track.
      stdin.on('error', () => {});
      ffmpeg.stdin.on('error', () => {});
    }

    return createAudioResource(ffmpeg.stdout, {
      inputType: StreamType.Raw,
      inlineVolume: true,
    });
  }

  #killProcesses() {
    for (const proc of this.processes.splice(0)) {
      proc.stdout?.destroy();
      proc.stdin?.destroy();
      if (!proc.killed) proc.kill('SIGKILL');
    }
    this.resource = null;
  }

  // ─── Controls ──────────────────────────────────────────────────────────────

  pause() {
    if (!this.current) throw new UserError('Nothing is playing.');
    if (this.paused) throw new UserError('Already paused.');
    this.audioPlayer.pause(true);
    this.#updateControls();
    return true;
  }

  resume() {
    if (!this.current) throw new UserError('Nothing is playing.');
    if (!this.paused) throw new UserError('Already playing.');
    this.audioPlayer.unpause();
    this.#updateControls();
    return true;
  }

  get paused() {
    return (
      this.audioPlayer.state.status === AudioPlayerStatus.Paused ||
      this.audioPlayer.state.status === AudioPlayerStatus.AutoPaused
    );
  }

  get playing() {
    return this.audioPlayer.state.status === AudioPlayerStatus.Playing;
  }

  /** Seconds elapsed in the current track. */
  get position() {
    const resource = this.audioPlayer.state.resource;
    if (!resource) return 0;
    return Math.floor(resource.playbackDuration / 1000) + this.seekOffset;
  }

  skip(count = 1) {
    if (!this.current) throw new UserError('Nothing is playing.');
    const skipped = this.current;
    if (count > 1) this.queue.splice(0, Math.min(count - 1, this.queue.length));
    this.skipping = true;
    this.audioPlayer.stop(true);
    return skipped;
  }

  async previous() {
    const [last] = this.history;
    if (!last) throw new UserError('No previous track to go back to.');
    this.history.shift();

    // Queue becomes [previous, current, …rest] so the interrupted track resumes
    // its place afterwards.
    if (this.current) this.queue.unshift(this.current);
    this.queue.unshift(last);

    if (this.current) {
      // Only flag a skip when we are actually cutting a track short; setting it
      // with nothing playing would leave a stale flag for the next track's end.
      this.skipping = true;
      this.audioPlayer.stop(true);
    } else {
      await this.start();
    }
    return last;
  }

  async seek(seconds) {
    if (!this.current) throw new UserError('Nothing is playing.');
    if (this.current.isStream) throw new UserError('You cannot seek inside a live stream.');

    const target = Math.max(0, Math.min(seconds, Math.max(0, this.current.duration - 1)));
    this.seeking = true;
    this.audioPlayer.stop(true);
    this.#killProcesses();

    try {
      await this.#playTrack(this.current, target);
    } catch (err) {
      // The old stream is already gone, so leaving `current` set would stall the
      // player. Move on to the next track instead of stopping dead.
      this.seeking = false;
      this.skipping = true;
      this.#handleTrackEnd().catch(() => {});
      throw err instanceof UserError ? err : new UserError('Seeking failed on that track.');
    }
    return target;
  }

  setVolume(value) {
    const clamped = Math.max(0, Math.min(200, Math.round(value)));
    this.volume = clamped;
    this.audioPlayer.state.resource?.volume?.setVolume(clamped / 100);
    return clamped;
  }

  /**
   * Autoplay: queue something from YouTube's mix for the track that just
   * finished. The RD<id> mix URL needs no API key, which keeps this working on
   * a self-hosted bot. Failure is silent — autoplay is a nicety, not a promise.
   */
  async #queueRelated() {
    const seed = this.history[0];
    const id = seed?.url?.match(/(?:v=|youtu\.be\/)([\w-]{11})/)?.[1];
    if (!id) return false;

    try {
      const mix = await ytdlp.getPlaylist(
        `https://www.youtube.com/watch?v=${id}&list=RD${id}`,
        AUTOPLAY_LOOKAHEAD,
      );

      // Skip anything still in history so autoplay does not loop a pair of songs.
      const recent = new Set(this.history.map((t) => t.url).filter(Boolean));
      const next = mix.entries.find((data) => data.url && !recent.has(data.url));
      if (!next) return false;

      const track = new Track({ ...next, requester: seed.requester });
      this.queue.push(track);
      this.#announce(embeds.music(`Queued ${track.link} to keep things going.`, '🎲 Autoplay'));
      return true;
    } catch (err) {
      logger.debug(`[music:${this.guild.id}] autoplay lookup failed: ${err.message}`);
      return false;
    }
  }

  /**
   * Say something out loud, then hand the channel back to whatever was playing.
   *
   * The clips run on their own AudioPlayer: sharing the music one would make
   * its Idle handler mistake the end of a clip for the end of a track and skip
   * the queue forward.
   */
  async speak(text, lang = 'en') {
    if (this.speaking) throw new UserError('I am already speaking. Give me a moment.');
    if (!this.connection) throw new UserError('I am not in a voice channel.');

    const { clips } = tts.clipsFor(text, lang);
    if (!clips.length) throw new UserError('There is nothing there to read out.');

    this.speaking = true;
    const wasPlaying = this.playing;
    if (wasPlaying) this.audioPlayer.pause();

    const voice = createAudioPlayer();
    const spawned = [];
    let subscription = null;

    try {
      subscription = this.connection.subscribe(voice);

      for (const url of clips) {
        const { resource, process } = tts.resourceFor(url);
        spawned.push(process);
        voice.play(resource);
        await entersState(voice, AudioPlayerStatus.Playing, 15_000);
        await entersState(voice, AudioPlayerStatus.Idle, 180_000);
      }
    } finally {
      voice.stop(true);
      subscription?.unsubscribe();
      for (const process of spawned) process.kill('SIGKILL');

      // Re-subscribe the music player even if a clip failed, or the channel
      // would be left silent with a paused queue.
      this.subscription = this.connection.subscribe(this.audioPlayer);
      if (wasPlaying) this.audioPlayer.unpause();
      this.speaking = false;
    }

    return wasPlaying;
  }

  /**
   * Apply an audio filter, or clear it with null. Restarts the current track
   * where it left off, since ffmpeg cannot change its filter graph mid-stream.
   */
  async setFilter(name) {
    if (name && !FILTERS[name]) {
      throw new UserError(`Unknown filter. Try one of: ${Object.keys(FILTERS).join(', ')}.`);
    }

    this.filter = name || null;
    if (!this.current) return this.filter;

    // A live stream has no meaningful position to return to.
    const resumeAt = this.current.isStream ? 0 : this.position;
    this.seeking = true;
    this.audioPlayer.stop(true);
    this.#killProcesses();

    try {
      await this.#playTrack(this.current, resumeAt);
    } catch (err) {
      this.seeking = false;
      this.skipping = true;
      this.#handleTrackEnd().catch(() => {});
      throw err instanceof UserError ? err : new UserError('That filter broke playback on this track.');
    }
    return this.filter;
  }

  setLoop(mode) {
    if (!LOOP_MODES.includes(mode)) {
      throw new UserError(`Loop mode must be one of: ${LOOP_MODES.join(', ')}.`);
    }
    this.loop = mode;
    this.#updateControls();
    return mode;
  }

  cycleLoop() {
    const next = LOOP_MODES[(LOOP_MODES.indexOf(this.loop) + 1) % LOOP_MODES.length];
    return this.setLoop(next);
  }

  shuffleQueue() {
    if (this.queue.length < 2) throw new UserError('Need at least 2 queued tracks to shuffle.');
    shuffle(this.queue);
    return this.queue.length;
  }

  remove(position) {
    const index = position - 1;
    if (index < 0 || index >= this.queue.length) {
      throw new UserError(`Position must be between 1 and ${this.queue.length}.`);
    }
    return this.queue.splice(index, 1)[0];
  }

  move(from, to) {
    const fromIndex = from - 1;
    const toIndex = to - 1;
    if (fromIndex < 0 || fromIndex >= this.queue.length) {
      throw new UserError(`\`from\` must be between 1 and ${this.queue.length}.`);
    }
    if (toIndex < 0 || toIndex >= this.queue.length) {
      throw new UserError(`\`to\` must be between 1 and ${this.queue.length}.`);
    }
    const [track] = this.queue.splice(fromIndex, 1);
    this.queue.splice(toIndex, 0, track);
    return track;
  }

  clearQueue() {
    const count = this.queue.length;
    this.queue.length = 0;
    return count;
  }

  /** Total seconds of everything still queued (0 if any entry is a stream). */
  get queueDuration() {
    return this.queue.reduce((sum, t) => sum + (t.isStream ? 0 : t.duration || 0), 0);
  }

  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;

    this.#clearIdleTimer();
    this.queue.length = 0;
    this.current = null;

    try {
      this.audioPlayer.stop(true);
    } catch {
      /* already stopped */
    }
    this.#killProcesses();
    this.subscription?.unsubscribe();

    if (this.connection && this.connection.state.status !== VoiceConnectionStatus.Destroyed) {
      try {
        this.connection.destroy();
      } catch {
        /* already gone */
      }
    }

    this.#clearNowPlaying().catch(() => {});
    this.manager.players.delete(this.guild.id);
    this.emit('destroyed');
  }

  // ─── Idle handling ─────────────────────────────────────────────────────────

  #startIdleTimer() {
    this.#clearIdleTimer();
    if (this.stayConnected) return;
    const seconds = config.music.leaveOnIdleSeconds;
    if (!seconds || seconds <= 0) return;

    this.idleTimer = setTimeout(() => {
      if (this.destroyed || this.current) return;
      this.#announce(embeds.music(`Left ${this.voiceChannel} after ${seconds}s of silence.`));
      this.destroy();
    }, seconds * 1000);
    this.idleTimer.unref?.();
  }

  #clearIdleTimer() {
    if (this.idleTimer) {
      clearTimeout(this.idleTimer);
      this.idleTimer = null;
    }
  }

  /** Called by the voiceStateUpdate event when the channel empties or refills. */
  onVoiceMembersChanged() {
    const humans = this.voiceChannel?.members?.filter((m) => !m.user.bot).size ?? 0;
    if (humans === 0) this.#startIdleTimer();
    else if (this.current) this.#clearIdleTimer();
  }

  // ─── Now-playing message ───────────────────────────────────────────────────

  nowPlayingEmbed() {
    const track = this.current;
    if (!track) return embeds.music('Nothing is playing right now.');

    const embed = embeds
      .music(`### ${track.link}`, '🎵 Now playing')
      .addFields(
        { name: 'Duration', value: track.durationText, inline: true },
        { name: 'Uploader', value: truncate(track.author, 40), inline: true },
        {
          name: 'Requested by',
          value: track.requester ? `<@${track.requester.id}>` : 'Unknown',
          inline: true,
        },
      )
      .setFooter({
        text: [
          `Volume ${this.volume}%`,
          this.loop !== 'off' ? `Loop: ${this.loop}` : null,
          this.queue.length ? `${this.queue.length} in queue` : null,
        ]
          .filter(Boolean)
          .join(' • '),
      });

    if (track.thumbnail) embed.setThumbnail(track.thumbnail);
    return embed;
  }

  async #postNowPlaying() {
    if (!this.textChannel) return;
    await this.#clearNowPlaying();
    try {
      this.nowPlayingMessage = await this.textChannel.send({
        embeds: [this.nowPlayingEmbed()],
        components: [controlRow(this.paused)],
      });
    } catch (err) {
      logger.debug(`[music:${this.guild.id}] could not post now-playing: ${err.message}`);
    }
  }

  async #updateControls() {
    if (!this.nowPlayingMessage) return;
    try {
      await this.nowPlayingMessage.edit({
        embeds: [this.nowPlayingEmbed()],
        components: [controlRow(this.paused)],
      });
    } catch {
      this.nowPlayingMessage = null;
    }
  }

  async #clearNowPlaying() {
    const message = this.nowPlayingMessage;
    this.nowPlayingMessage = null;
    if (!message) return;
    try {
      await message.edit({ components: [] });
    } catch {
      /* message was deleted */
    }
  }

  /** Public wrapper so commands can refresh the control row after acting. */
  refreshControls() {
    this.#updateControls().catch(() => {});
  }

  #announce(embed) {
    if (!this.textChannel) return;
    this.textChannel.send({ embeds: [embed] }).catch(() => {});
  }
}

module.exports = { GuildPlayer, LOOP_MODES, FILTERS, controlRow, formatDuration };
