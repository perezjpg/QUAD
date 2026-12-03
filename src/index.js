'use strict';

// config must load first: it sets FFMPEG_PATH before @discordjs/voice pulls in
// prism-media, which caches the ffmpeg location on first use.
const config = require('./config');

const { Client, GatewayIntentBits, Partials, Collection } = require('discord.js');
const logger = require('./core/logger');
const presence = require('./core/presence');
const markov = require('./services/markov');
const { flushAll } = require('./core/store');
const { loadCommands } = require('./handlers/commands');
const { loadEvents } = require('./handlers/events');
const { PlayerManager } = require('./music/manager');
const { startReminderLoop } = require('./services/reminders');
const { attachPanelIpc } = require('./core/panel-ipc');
const { startTempbanLoop } = require('./services/tempbans');

const BANNER = String.raw`
  ___  _   _   _   ___    ___      _
 / _ \| | | | /_\ |   \  | _ ) ___| |_
| (_) | |_| |/ _ \| |) | | _ \/ _ \  _|
 \__\_\\___//_/ \_\___/  |___/\___/\__|
`;

function createClient() {
  return new Client({
    intents: [
      GatewayIntentBits.Guilds,
      GatewayIntentBits.GuildMembers, // privileged — welcome/goodbye, autorole
      GatewayIntentBits.GuildMessages,
      GatewayIntentBits.MessageContent, // privileged — prefix commands
      GatewayIntentBits.GuildVoiceStates, // music
      GatewayIntentBits.GuildMessageReactions, // reaction roles
      GatewayIntentBits.DirectMessages, // /help and /ping work in DMs too
      GatewayIntentBits.GuildModeration, // ban logs
    ],
    partials: [
      // Reaction roles fire on old messages the bot never cached.
      Partials.Message,
      Partials.Channel,
      Partials.Reaction,
      Partials.GuildMember,
      Partials.User,
    ],
    allowedMentions: { parse: ['users', 'roles'], repliedUser: false },
  });
}

async function main() {
  logger.banner(BANNER);

  try {
    config.assertReady();
  } catch (err) {
    logger.error(err.message);
    process.exit(1);
  }

  const client = createClient();

  client.config = config;
  client.commands = new Collection();
  client.aliases = new Collection();
  client.cooldowns = new Collection();
  client.music = new PlayerManager(client);
  client.startedAt = Date.now();

  loadCommands(client);
  loadEvents(client);

  // ─── Shutdown & crash safety ───────────────────────────────────────────────
  let shuttingDown = false;

  const shutdown = (signal) => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info(`${signal} received — shutting down.`);

    try {
      presence.stop();
      markov.flush();
      client.music.destroyAll();
      flushAll();
    } catch (err) {
      logger.error('Error during shutdown:', err.message);
    }

    client.destroy();
    // Give voice sockets a beat to close cleanly.
    setTimeout(() => process.exit(0), 500).unref();
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  attachPanelIpc(client, shutdown);

  process.on('unhandledRejection', (reason) => {
    logger.error('Unhandled promise rejection:', reason);
  });
  process.on('uncaughtException', (err) => {
    logger.error('Uncaught exception:', err);
  });

  startReminderLoop(client);
  client.once('clientReady', () => startTempbanLoop(client));

  try {
    await client.login(config.token);
  } catch (err) {
    if (err.code === 'TokenInvalid' || /invalid token/i.test(err.message)) {
      logger.error('Discord rejected the token. Check DISCORD_TOKEN in your .env.');
    } else if (err.message?.includes('disallowed intents')) {
      logger.error(
        'Discord rejected the privileged intents.\n' +
          'Open your app at https://discord.com/developers/applications -> Bot, and enable\n' +
          '  • SERVER MEMBERS INTENT   (welcome messages, autorole)\n' +
          '  • MESSAGE CONTENT INTENT  (prefix commands like !play)\n' +
          'then start the bot again.',
      );
    } else {
      logger.error('Login failed:', err.message);
    }
    process.exit(1);
  }
}

main();
