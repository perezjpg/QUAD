'use strict';

const config = require('./config');
const { REST, Routes, Collection } = require('discord.js');
const logger = require('./core/logger');
const { loadCommands, toApplicationCommands } = require('./handlers/commands');

/**
 * Registers slash commands with Discord.
 *
 *   npm run deploy          → GUILD_ID if set (instant), otherwise global (~1h)
 *   npm run deploy -- --global → force global even when GUILD_ID is set
 *   npm run deploy:clear    → remove every registered command
 */
async function main() {
  const args = process.argv.slice(2);
  const clear = args.includes('--clear');
  const forceGlobal = args.includes('--global');

  try {
    config.assertReady();
  } catch (err) {
    logger.error(err.message);
    process.exit(1);
  }

  const guildId = forceGlobal ? '' : config.guildId;

  // A minimal stand-in for the client: loadCommands only needs the collections.
  const stub = { commands: new Collection(), aliases: new Collection() };
  loadCommands(stub);

  const body = clear ? [] : toApplicationCommands(stub);
  const rest = new REST({ version: '10' }).setToken(config.token);

  const route = guildId
    ? Routes.applicationGuildCommands(config.clientId, guildId)
    : Routes.applicationCommands(config.clientId);

  const scope = guildId ? `guild ${guildId}` : 'globally';

  try {
    if (clear) {
      logger.info(`Clearing all slash commands ${scope}…`);
      await rest.put(route, { body: [] });
      logger.info('Done. Registered commands removed.');
      return;
    }

    logger.info(`Registering ${body.length} slash commands ${scope}…`);
    const data = await rest.put(route, { body });
    logger.info(`Registered ${data.length} commands ${scope}.`);

    if (!guildId) {
      logger.info('Global commands can take up to an hour to appear.');
      logger.info('Set GUILD_ID in .env to make them show up instantly while testing.');
    }
  } catch (err) {
    if (err.status === 401) {
      logger.error('Discord rejected the token. Check DISCORD_TOKEN in your .env.');
    } else if (err.status === 403) {
      logger.error(
        'Discord refused the request (403). Make sure the bot was invited with the ' +
          '`applications.commands` scope, and that CLIENT_ID matches the token.',
      );
    } else if (err.status === 404) {
      logger.error(
        'Not found (404). Check that CLIENT_ID is your Application ID' +
          (guildId ? ' and that the bot is in the server named by GUILD_ID.' : '.'),
      );
    } else if (err.rawError?.errors) {
      logger.error('Discord rejected a command definition:');
      logger.error(JSON.stringify(err.rawError.errors, null, 2));
    } else {
      logger.error('Registration failed:', err.message);
    }
    process.exit(1);
  }
}

main();
