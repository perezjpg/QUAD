'use strict';

/**
 * The last few deleted and edited messages per channel, held in memory only.
 * Nothing here is written to disk: snipes are a convenience for the last minute
 * of conversation, not a log, and persisting other people's deleted messages
 * across restarts is not a promise this bot should make.
 */
const KEEP_PER_CHANNEL = 5;
const EXPIRE_MS = 60 * 60 * 1000;

const deleted = new Map();
const edited = new Map();

function record(map, channelId, entry) {
  const list = map.get(channelId) ?? [];
  list.unshift({ ...entry, at: Date.now() });
  map.set(channelId, list.slice(0, KEEP_PER_CHANNEL));
}

function read(map, channelId, index = 0) {
  const list = (map.get(channelId) ?? []).filter((e) => Date.now() - e.at < EXPIRE_MS);
  map.set(channelId, list);
  return list[index] ?? null;
}

module.exports = {
  addDeleted: (channelId, entry) => record(deleted, channelId, entry),
  addEdited: (channelId, entry) => record(edited, channelId, entry),
  getDeleted: (channelId, index) => read(deleted, channelId, index),
  getEdited: (channelId, index) => read(edited, channelId, index),
  countDeleted: (channelId) => (deleted.get(channelId) ?? []).length,
  countEdited: (channelId) => (edited.get(channelId) ?? []).length,
  KEEP_PER_CHANNEL,
};
