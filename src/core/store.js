'use strict';

const fs = require('node:fs');
const path = require('node:path');

// node:sqlite works fine but still prints an "experimental" notice on Node 22
// and 24. Hide that one notice and nothing else.
const emitWarning = process.emitWarning;
process.emitWarning = function (warning, ...rest) {
  if (String(warning?.message ?? warning).includes('SQLite')) return;
  return emitWarning.call(process, warning, ...rest);
};
const { DatabaseSync } = require('node:sqlite');
const config = require('../config');
const logger = require('./logger');

/**
 * All bot data lives in one SQLite file, data/quad.db, using Node's built in
 * SQLite (no native packages to compile on a Pi).
 *
 * Each collection is a set of JSON records keyed by a string, held in memory
 * for fast reads and written straight through to the database on every change.
 * A crash can no longer lose the last few seconds of data or truncate a file.
 *
 * Older installs kept one JSON file per collection. The first time a
 * collection is opened with nothing in the database, its JSON file is
 * imported and renamed to <name>.json.migrated.
 */
let db = null;

function database() {
  if (db) return db;
  fs.mkdirSync(config.dataDir, { recursive: true });
  db = new DatabaseSync(path.join(config.dataDir, 'quad.db'));
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA synchronous = NORMAL;
    CREATE TABLE IF NOT EXISTS kv (
      collection TEXT NOT NULL,
      key        TEXT NOT NULL,
      value      TEXT NOT NULL,
      PRIMARY KEY (collection, key)
    ) WITHOUT ROWID;
  `);
  return db;
}

class Store {
  constructor(name, defaults = {}) {
    this.name = name;
    this.defaults = defaults;
    const conn = database();
    this.upsert = conn.prepare(
      'INSERT INTO kv (collection, key, value) VALUES (?, ?, ?) ' +
        'ON CONFLICT (collection, key) DO UPDATE SET value = excluded.value',
    );
    this.remove = conn.prepare('DELETE FROM kv WHERE collection = ? AND key = ?');
    this.data = this.#load(conn);
  }

  #load(conn) {
    const data = {};
    for (const row of conn.prepare('SELECT key, value FROM kv WHERE collection = ?').all(this.name)) {
      try {
        data[row.key] = JSON.parse(row.value);
      } catch {
        logger.error(`Skipping a damaged record in ${this.name}: ${row.key}`);
      }
    }
    if (Object.keys(data).length) return data;
    return this.#migrateJson(conn) ?? data;
  }

  #migrateJson(conn) {
    const file = path.join(config.dataDir, `${this.name}.json`);
    if (!fs.existsSync(file)) return null;
    try {
      const raw = fs.readFileSync(file, 'utf8').trim();
      const data = raw ? JSON.parse(raw) : {};
      conn.exec('BEGIN');
      for (const [key, value] of Object.entries(data)) {
        this.upsert.run(this.name, key, JSON.stringify(value));
      }
      conn.exec('COMMIT');
      fs.renameSync(file, `${file}.migrated`);
      logger.info(`Moved data/${this.name}.json into the database (${Object.keys(data).length} records).`);
      return data;
    } catch (err) {
      if (conn.isTransaction) conn.exec('ROLLBACK');
      logger.error(`Could not import data/${this.name}.json, leaving it in place:`, err.message);
      return null;
    }
  }

  #write(key) {
    try {
      this.upsert.run(this.name, key, JSON.stringify(this.data[key]));
    } catch (err) {
      logger.error(`Failed to save ${this.name}/${key}:`, err.message);
    }
  }

  /**
   * Whole record for a key, merged over the collection defaults.
   * The defaults are cloned so callers can never mutate an array or object that
   * every other absent key is also handing out.
   */
  get(key) {
    return { ...structuredClone(this.defaults), ...(this.data[key] || {}) };
  }

  /** Merge a patch into a record. */
  set(key, patch) {
    this.data[key] = { ...(this.data[key] || {}), ...patch };
    this.#write(key);
    return this.data[key];
  }

  /** Replace a record outright. */
  replace(key, value) {
    this.data[key] = value;
    this.#write(key);
    return value;
  }

  delete(key) {
    delete this.data[key];
    this.remove.run(this.name, key);
  }

  has(key) {
    return Object.hasOwn(this.data, key);
  }

  keys() {
    return Object.keys(this.data);
  }

  entries() {
    return Object.entries(this.data);
  }

  /**
   * Writes happen as they are made. This rewrites every record, which only
   * matters for code that changed a record in place without calling set().
   */
  save() {
    const conn = database();
    conn.exec('BEGIN');
    try {
      for (const key of Object.keys(this.data)) this.#write(key);
      conn.exec('COMMIT');
    } catch (err) {
      if (conn.isTransaction) conn.exec('ROLLBACK');
      logger.error(`Failed to save ${this.name}:`, err.message);
    }
  }
}

// ─── Collections ─────────────────────────────────────────────────────────────

/** Per-guild settings, keyed by guild ID. */
const guilds = new Store('guilds', {
  prefix: null, // null = use DEFAULT_PREFIX
  welcomeChannel: null,
  welcomeMessage: 'Welcome to {server}, {user}! 🎉',
  goodbyeChannel: null,
  goodbyeMessage: '{tag} just left {server}. 👋',
  autoRole: null,
  logChannel: null,
  djRole: null, // when set, only members with it may use disruptive music commands
  levelUps: true, // announce when someone gains a level
  locale: null, // null = English; see src/locales/
  markov: true, // learn from chat and answer a bare mention
  modules: {}, // quadrant switches, see src/core/modules.js (missing = on)
});

/** Warnings, keyed by `${guildId}:${userId}` → { entries: [...] }. */
const warnings = new Store('warnings', { entries: [] });

/** Reaction-role bindings, keyed by messageId → { guildId, channelId, roles: {emoji: roleId} }. */
const reactionRoles = new Store('reactionroles', {});

/** Pending reminders, keyed by reminder ID. */
const reminders = new Store('reminders', {});

/** Chat XP, keyed by `${guildId}:${userId}` → { xp, level, messages, lastAward }. */
const levels = new Store('levels', { xp: 0, level: 0, messages: 0, lastAward: 0 });

/** Coins, keyed by `${guildId}:${userId}` → { balance, lastDaily, streak }. */
const economy = new Store('economy', { balance: 0, lastDaily: 0, streak: 0 });

/** AFK notes, keyed by `${guildId}:${userId}` → { reason, since }. */
const afk = new Store('afk', {});

/** Saved queues, keyed by `${guildId}:${name}` → { name, ownerId, tracks, createdAt }. */
const playlists = new Store('playlists', { tracks: [] });

/** Markov corpus, keyed by guild ID → { lines: [{ a: authorId, t: text }] }. */
const corpus = new Store('corpus', { lines: [] });

/** Roguelike runs, keyed by `${guildId}:${userId}` → run state. */
const dungeon = new Store('dungeon', {});

/** Social tallies, keyed by `${guildId}:${userId}` → { given, received, pairs }. */
const interactions = new Store('interactions', { given: {}, received: {}, pairs: {} });

/** Server marriages, keyed by `${guildId}:${userId}` → { partnerId, since }. */
const marriages = new Store('marriages', {});

/** Custom text commands, keyed by guild ID → { commands: { name: { response, createdBy, createdAt } } }. */
const customCommands = new Store('customcommands', { commands: {} });

/** Temporary bans, keyed by `${guildId}:${userId}` → { guildId, userId, tag, until, reason }. */
const tempbans = new Store('tempbans', {});

/** People who passed verification, keyed by `${guildId}:${userId}` → { at }. */
const verified = new Store('verified', {});

const stores = {
  guilds,
  customCommands,
  tempbans,
  verified,
  warnings,
  reactionRoles,
  reminders,
  levels,
  economy,
  afk,
  playlists,
  dungeon,
  interactions,
  marriages,
  corpus,
};

/** Write everything and close the database (used on shutdown). */
function flushAll() {
  for (const store of Object.values(stores)) store.save();
  if (db?.isOpen) db.close();
}

module.exports = { Store, ...stores, stores, flushAll, database };
