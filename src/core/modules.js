'use strict';

/**
 * The QUAD quadrants. Each command category belongs to one, and a server can
 * switch any quadrant off. Settings commands (category "config") always work,
 * otherwise a server could lock itself out of turning things back on.
 */
const { guilds } = require('./store');

const MODULES = {
  shield: { emoji: '🛡️', name: 'SHIELD', blurb: 'Moderation, AutoMod and audit logs', categories: ['moderation'] },
  pulse: { emoji: '💠', name: 'PULSE', blurb: 'Levels, XP and economy', categories: ['levels'] },
  nexus: { emoji: '🔗', name: 'NEXUS', blurb: 'Utility, welcome, roles and music', categories: ['utility', 'music'] },
  arena: { emoji: '🎮', name: 'ARENA', blurb: 'Games and social commands', categories: ['fun', 'social'] },
};

const MODULE_KEYS = Object.keys(MODULES);

function moduleForCategory(category) {
  return MODULE_KEYS.find((key) => MODULES[key].categories.includes(category)) ?? null;
}

/** Quadrants are on unless a server turned them off. */
function isEnabled(guildId, key) {
  if (!guildId || !key) return true;
  return guilds.get(guildId).modules?.[key] !== false;
}

function setEnabled(guildId, key, enabled) {
  if (!MODULES[key]) throw new Error(`Unknown module ${key}`);
  const modules = { ...guilds.get(guildId).modules, [key]: Boolean(enabled) };
  guilds.set(guildId, { modules });
  return modules;
}

/** The quadrant a command needs, or null when it always runs. */
function moduleForCommand(command) {
  return moduleForCategory(command.category);
}

module.exports = { MODULES, MODULE_KEYS, isEnabled, setEnabled, moduleForCommand, moduleForCategory };
