'use strict';

const { EmbedBuilder } = require('discord.js');
const config = require('../config');

function base(color) {
  return new EmbedBuilder().setColor(color);
}

module.exports = {
  info: (description, title) => {
    const e = base(config.colors.primary).setDescription(description);
    if (title) e.setTitle(title);
    return e;
  },

  success: (description, title) => {
    const e = base(config.colors.success).setDescription(`✅ ${description}`);
    if (title) e.setTitle(title);
    return e;
  },

  warning: (description, title) => {
    const e = base(config.colors.warning).setDescription(`⚠️ ${description}`);
    if (title) e.setTitle(title);
    return e;
  },

  error: (description, title) => {
    const e = base(config.colors.error).setDescription(`❌ ${description}`);
    if (title) e.setTitle(title);
    return e;
  },

  music: (description, title) => {
    const e = base(config.colors.music).setDescription(description);
    if (title) e.setTitle(title);
    return e;
  },

  blank: (color = config.colors.primary) => base(color),
};
