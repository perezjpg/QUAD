'use strict';

const { EmbedBuilder } = require('discord.js');
const config = require('../config');

// Discord rejects an empty description: it must be absent or at least one
// character. Callers that only want a title and fields pass null, and any
// caller whose description interpolates to '' is treated the same way.
function build(color, description, title) {
  const e = new EmbedBuilder().setColor(color);
  if (description) e.setDescription(description);
  if (title) e.setTitle(title);
  return e;
}

module.exports = {
  info: (description, title) => build(config.colors.primary, description, title),

  success: (description, title) =>
    build(config.colors.success, description && `✅ ${description}`, title),

  warning: (description, title) =>
    build(config.colors.warning, description && `⚠️ ${description}`, title),

  error: (description, title) =>
    build(config.colors.error, description && `❌ ${description}`, title),

  music: (description, title) => build(config.colors.music, description, title),

  blank: (color = config.colors.primary) => build(color),
};
