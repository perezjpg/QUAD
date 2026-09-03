'use strict';

const ytdlp = require('./ytdlp');
const { formatDuration, truncate, escapeMarkdown } = require('../core/util');
const { UserError } = require('../core/errors');

/**
 * One queue entry.
 *
 * Tracks that came from Spotify start out *unresolved*: we know the title and
 * artist but not a playable URL. Resolution is deferred until the track reaches
 * the front of the queue, so adding a 200-song playlist stays instant instead of
 * firing 200 lookups up front.
 */
class Track {
  constructor(data = {}) {
    this.title = data.title || 'Unknown title';
    this.url = data.url || null;
    this.duration = Number.isFinite(data.duration) ? data.duration : 0;
    this.thumbnail = data.thumbnail || null;
    this.author = data.author || 'Unknown';
    this.source = data.source || 'youtube';
    this.isStream = Boolean(data.isStream);
    this.requester = data.requester || null;

    /** Search seed for tracks that still need a playable URL. */
    this.seed = data.seed || null;
    this.resolveError = null;
  }

  get isResolved() {
    return Boolean(this.url);
  }

  get durationText() {
    return this.isStream ? 'LIVE' : formatDuration(this.duration);
  }

  /** `[Title](url)` — safe to drop into an embed. */
  get link() {
    const title = escapeMarkdown(truncate(this.title, 70));
    return this.url ? `[${title}](${this.url})` : title;
  }

  /** Find a playable URL. Cheap and idempotent once resolved. */
  async resolve() {
    if (this.isResolved) return this;
    if (!this.seed) throw new UserError('This track has nothing to look up.');

    const [found] = await ytdlp.search(this.seed.query, 1);
    if (!found?.url) {
      throw new UserError(`Could not find a playable version of **${truncate(this.title, 60)}**.`);
    }

    this.url = found.url;
    // Trust Spotify's title/artist over YouTube's, but take everything else
    // from the result we are actually going to play.
    this.duration = this.duration || found.duration;
    this.thumbnail = this.thumbnail || found.thumbnail;
    this.isStream = found.isStream;
    this.source = 'spotify → youtube';
    return this;
  }

  static fromYtdlp(data, requester) {
    return new Track({ ...data, requester });
  }

  /** Build an unresolved track from a Spotify seed. */
  static fromSpotifySeed(seed, requester) {
    return new Track({
      title: seed.title,
      author: seed.artist,
      duration: seed.duration,
      thumbnail: seed.thumbnail,
      source: 'spotify',
      url: null,
      seed,
      requester,
    });
  }
}

module.exports = { Track };
