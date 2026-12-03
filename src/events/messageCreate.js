'use strict';

const { Events, PermissionsBitField } = require('discord.js');
const config = require('../config');
const embeds = require('../core/embeds');
const { Context, tokenize } = require('../core/context');
const { findCommand } = require('../handlers/commands');
const { runCommand } = require('../handlers/runner');
const { guilds } = require('../core/store');
const { t, localeFor } = require('../core/i18n');
const { awardMessageXp } = require('../services/leveling');
const afkService = require('../services/afk');
const markov = require('../services/markov');
const customCommands = require('../services/customcommands');
const { isEnabled } = require('../core/modules');
const automod = require('../services/automod');

/** Per person, so two people can talk to it at once but neither can spam it. */
const MENTION_COOLDOWN_MS = 3_000;
const lastMention = new Map();

/**
 * Work out which prefix (if any) this message used.
 * Mentioning the bot always works, which is the escape hatch when someone has
 * forgotten what the server's prefix is.
 */
function matchPrefix(message, client) {
  const mention = new RegExp(`^<@!?${client.user.id}>\\s*`);
  const mentionMatch = message.content.match(mention);
  if (mentionMatch) {
    return {
      prefix: `@${client.user.username} `,
      body: message.content.slice(mentionMatch[0].length),
      viaMention: true,
    };
  }

  const settings = message.guild ? guilds.get(message.guild.id) : null;
  const prefix = settings?.prefix || config.defaultPrefix;

  if (prefix && message.content.startsWith(prefix)) {
    return { prefix, body: message.content.slice(prefix.length), viaMention: false };
  }
  return null;
}

/**
 * Everything that happens for an ordinary message whether or not it turns out
 * to be a command: XP, and the AFK bookkeeping. Failures here must never stop
 * a command from running, so each part looks after itself.
 */
async function handleChatActivity(message) {
  if (!message.guild) return;

  if (isEnabled(message.guild.id, 'nexus')) {
    try {
      await afkService.welcomeBack(message);
      await afkService.noticeMentions(message);
    } catch {
      // An AFK notice is never worth failing a message over.
    }
  }

  if (!isEnabled(message.guild.id, 'pulse')) return;
  const settings = guilds.get(message.guild.id);
  const newLevel = awardMessageXp(message.guild.id, message.author.id);

  if (newLevel && settings.levelUps) {
    await message.channel
      .send({
        embeds: [embeds.success(`${message.author} reached **level ${newLevel}**!`)],
      })
      .catch(() => {});
  }
}

/**
 * Answer someone who spoke to the bot, using a line spliced from what the
 * server has actually said. Whatever they said seeds the walk, so the reply
 * picks up on their words instead of arriving out of nowhere.
 *
 * Mentions are stripped when the corpus is built and suppressed again on the
 * way out, so this can never ping anyone.
 */
async function replyWithMarkov(message, said = '') {
  if (!message.guild) return;
  if (!guilds.get(message.guild.id).markov || !isEnabled(message.guild.id, 'arena')) return;

  const since = Date.now() - (lastMention.get(message.author.id) ?? 0);
  if (since < MENTION_COOLDOWN_MS) return;
  lastMention.set(message.author.id, Date.now());

  const line = markov.generate(message.guild.id, { seed: said });
  const locale = localeFor(message.guild.id);

  await message
    .reply({
      content: line ?? t(locale, 'markov.notEnough'),
      allowedMentions: { repliedUser: true, parse: [] },
    })
    .catch(() => {});
}

module.exports = {
  name: Events.MessageCreate,

  async execute(message, client) {
    if (message.author.bot || message.system) return;

    // AutoMod first: a deleted message earns no XP and runs no command.
    if (await automod.handleMessage(message)) return;

    await handleChatActivity(message);

    if (!message.content) return; // no MESSAGE CONTENT intent, or an embed-only post

    const matched = matchPrefix(message, client);

    // Ordinary chatter is what the chain learns from — never commands.
    if (!matched) {
      if (message.guild && guilds.get(message.guild.id).markov && isEnabled(message.guild.id, 'arena')) {
        markov.remember(message.guild.id, message.author.id, message.content);
      }
      return;
    }

    const tokens = tokenize(matched.body.trim());

    // A bare mention with nothing after it is an invitation to say something.
    if (!tokens.length) {
      if (matched.viaMention) await replyWithMarkov(message);
      return;
    }

    const invokedAs = tokens.shift();
    const command = findCommand(client, invokedAs);

    if (!command) {
      const entry =
        message.guild &&
        message.member &&
        isEnabled(message.guild.id, 'nexus') &&
        customCommands.find(message.guild.id, invokedAs);
      if (entry) {
        return message.channel
          .send({
            content: customCommands.render(entry, message.member),
            // Only the person who ran it can be pinged, never @everyone or roles.
            allowedMentions: { users: [message.author.id] },
          })
          .catch(() => {});
      }

      // After a mention, anything that is not a command is someone talking to
      // the bot. Prefix commands stay silent on a typo, as they always have.
      if (matched.viaMention) await replyWithMarkov(message, matched.body);
      return;
    }

    if (command.slashOnly) {
      return message
        .reply({ embeds: [embeds.info(t(localeFor(message.guild?.id), 'errors.slashOnly', { command: command.name }))] })
        .catch(() => {});
    }

    // Without SendMessages we cannot even explain the problem, so bail quietly.
    if (
      message.guild &&
      !message.channel.permissionsFor(message.guild.members.me)?.has(
        PermissionsBitField.Flags.SendMessages,
      )
    ) {
      return;
    }

    const ctx = new Context({
      client,
      command,
      message,
      tokens,
      prefix: matched.prefix,
      invokedAs,
    });

    return runCommand(ctx, command);
  },
};
