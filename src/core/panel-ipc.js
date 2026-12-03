'use strict';

/**
 * Answers requests from the web panel (panel/server.js) when the panel started
 * this process. Run on its own (npm start) there is no IPC channel and this
 * does nothing.
 */
const { findCommand } = require('../handlers/commands');
const custom = require('../services/customcommands');

function handlers(client, shutdown) {
  return {
    stats() {
      const ready = client.isReady();
      return {
        ready,
        tag: ready ? client.user.tag : null,
        guilds: client.guilds.cache.size,
        members: client.guilds.cache.reduce((n, g) => n + (g.memberCount ?? 0), 0),
        ping: ready ? client.ws.ping : null,
        commands: client.commands.size,
        voice: client.music.players.size,
        rss: process.memoryUsage().rss,
        cpu: process.cpuUsage(),
        at: Date.now(),
      };
    },

    guilds() {
      return client.guilds.cache
        .map((g) => ({ id: g.id, name: g.name, members: g.memberCount }))
        .sort((a, b) => a.name.localeCompare(b.name));
    },

    customList({ guildId }) {
      return custom.list(guildId);
    },

    customAdd({ guildId, name, response }) {
      const error = custom.add(guildId, name, response, 'panel', (key) =>
        Boolean(findCommand(client, key)),
      );
      if (error) throw new Error(error);
      return true;
    },

    customRemove({ guildId, name }) {
      if (!custom.remove(guildId, name)) throw new Error('That custom command does not exist.');
      return true;
    },

    shutdown() {
      setImmediate(() => shutdown('panel'));
      return true;
    },
  };
}

function attachPanelIpc(client, shutdown) {
  if (typeof process.send !== 'function') return;
  const table = handlers(client, shutdown);

  process.on('message', async (msg) => {
    if (!msg || typeof msg !== 'object' || !msg.id) return;
    const fn = table[msg.type];
    try {
      if (!fn) throw new Error(`Unknown request ${msg.type}`);
      const data = await fn(msg.payload ?? {});
      process.send({ id: msg.id, ok: true, data });
    } catch (err) {
      process.send({ id: msg.id, ok: false, error: err.message });
    }
  });

  // If the panel dies, take the bot down with it instead of running headless.
  process.on('disconnect', () => shutdown('panel disconnect'));
}

module.exports = { attachPanelIpc };
