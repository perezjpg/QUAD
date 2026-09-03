'use strict';

/**
 * An expected, user-facing failure ("you're not in a voice channel").
 * The command handler turns these into a friendly reply instead of a stack trace.
 */
class UserError extends Error {
  constructor(message, { title = null, ephemeral = true } = {}) {
    super(message);
    this.name = 'UserError';
    this.title = title;
    this.ephemeral = ephemeral;
  }
}

module.exports = { UserError };
