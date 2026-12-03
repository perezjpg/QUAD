'use strict';

const { customCommands } = require('../core/store');
const { formatTemplate } = require('./greetings');

const NAME_PATTERN = /^[a-z0-9_-]{1,32}$/;
const MAX_PER_GUILD = 50;
const MAX_RESPONSE = 2000;

function normalizeName(name) {
  return String(name ?? '').trim().toLowerCase();
}

function list(guildId) {
  return customCommands.get(guildId).commands;
}

function find(guildId, name) {
  return list(guildId)[normalizeName(name)] ?? null;
}

/**
 * Save a command. Returns an error message string when it cannot be saved,
 * or null on success. `isTaken` says whether a built-in command or alias
 * already uses the name, so a custom one can never hide a real command.
 */
function add(guildId, name, response, authorId, isTaken) {
  const key = normalizeName(name);
  const text = String(response ?? '').trim();

  if (!NAME_PATTERN.test(key)) {
    return 'Names can use letters, numbers, `-` and `_`, up to 32 characters.';
  }
  if (isTaken(key)) return `\`${key}\` is already a built-in command.`;
  if (!text) return 'The response cannot be empty.';
  if (text.length > MAX_RESPONSE) return `Responses can be at most ${MAX_RESPONSE} characters.`;

  const commands = list(guildId);
  if (!commands[key] && Object.keys(commands).length >= MAX_PER_GUILD) {
    return `A server can have at most ${MAX_PER_GUILD} custom commands.`;
  }

  commands[key] = { response: text, createdBy: authorId, createdAt: Date.now() };
  customCommands.set(guildId, { commands });
  return null;
}

function remove(guildId, name) {
  const key = normalizeName(name);
  const commands = list(guildId);
  if (!commands[key]) return false;
  delete commands[key];
  customCommands.set(guildId, { commands });
  return true;
}

/** The text to send, with welcome style placeholders filled in for this member. */
function render(entry, member) {
  return formatTemplate(entry.response, member);
}

module.exports = { add, remove, find, list, render, normalizeName, MAX_PER_GUILD };
