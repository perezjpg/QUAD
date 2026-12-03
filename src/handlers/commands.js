'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { Collection, InteractionContextType } = require('discord.js');
const logger = require('../core/logger');

const GUILD_ONLY = [InteractionContextType.Guild];
const ANYWHERE = [
  InteractionContextType.Guild,
  InteractionContextType.BotDM,
  InteractionContextType.PrivateChannel,
];

const COMMANDS_DIR = path.join(__dirname, '..', 'commands');

/** Every .js file under src/commands, one level of category folders deep. */
function* walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(full);
    else if (entry.isFile() && entry.name.endsWith('.js')) yield full;
  }
}

function loadCommands(client, { reload = false } = {}) {
  client.commands ??= new Collection();
  client.aliases ??= new Collection();

  if (reload) {
    client.commands.clear();
    client.aliases.clear();
  }

  if (!fs.existsSync(COMMANDS_DIR)) {
    logger.warn('No src/commands directory found.');
    return { loaded: 0, failed: 0 };
  }

  let loaded = 0;
  let failed = 0;

  for (const file of walk(COMMANDS_DIR)) {
    try {
      if (reload) delete require.cache[require.resolve(file)];
      const command = require(file);

      if (!command?.data || typeof command.execute !== 'function') {
        logger.warn(`Skipping ${path.relative(COMMANDS_DIR, file)}: needs \`data\` and \`execute\`.`);
        failed += 1;
        continue;
      }

      // Cached once so prefix parsing and /help don't rebuild it per call.
      command.json = command.data.toJSON();
      command.name = command.json.name;

      // Keep Discord's own picker honest: guild-only commands shouldn't be
      // offered in DMs just to fail the guard a moment later.
      command.json.contexts ??= command.guildOnly === false ? ANYWHERE : GUILD_ONLY;
      command.category ??= path.basename(path.dirname(file));
      command.aliases ??= [];
      command.file = file;

      if (client.commands.has(command.name)) {
        logger.warn(`Duplicate command name "${command.name}" in ${file} — keeping the first.`);
        failed += 1;
        continue;
      }

      client.commands.set(command.name, command);
      for (const alias of command.aliases) {
        if (client.aliases.has(alias) || client.commands.has(alias)) {
          logger.warn(`Alias "${alias}" for /${command.name} collides with another command.`);
          continue;
        }
        client.aliases.set(alias, command.name);
      }
      loaded += 1;
    } catch (err) {
      failed += 1;
      logger.error(`Failed to load ${path.relative(COMMANDS_DIR, file)}:`, err.message);
      logger.debug(err.stack);
    }
  }

  logger.info(`Loaded ${loaded} command${loaded === 1 ? '' : 's'}${failed ? `, ${failed} failed` : ''}.`);
  return { loaded, failed };
}

/** Resolve a name or alias to a command. */
function findCommand(client, name) {
  const key = String(name).toLowerCase();
  return client.commands.get(key) ?? client.commands.get(client.aliases.get(key)) ?? null;
}

/** All command definitions as raw JSON, for the Discord registration API. */
function toApplicationCommands(client) {
  return [...client.commands.values()]
    .filter((c) => !c.ownerOnly && c.slash !== false)
    .map((c) => c.json);
}

module.exports = { loadCommands, findCommand, toApplicationCommands, walk, COMMANDS_DIR };
