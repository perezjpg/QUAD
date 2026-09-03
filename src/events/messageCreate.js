'use strict';

const { Events, PermissionsBitField } = require('discord.js');
const config = require('../config');
const embeds = require('../core/embeds');
const { Context, tokenize } = require('../core/context');
const { findCommand } = require('../handlers/commands');
const { runCommand } = require('../handlers/runner');
const { guilds } = require('../core/store');

/**
 * Work out which prefix (if any) this message used.
 * Mentioning the bot always works, which is the escape hatch when someone has
 * forgotten what the server's prefix is.
 */
function matchPrefix(message, client) {
  const mention = new RegExp(`^<@!?${client.user.id}>\\s*`);
  const mentionMatch = message.content.match(mention);
  if (mentionMatch) {
    return { prefix: `@${client.user.username} `, body: message.content.slice(mentionMatch[0].length) };
  }

  const settings = message.guild ? guilds.get(message.guild.id) : null;
  const prefix = settings?.prefix || config.defaultPrefix;

  if (prefix && message.content.startsWith(prefix)) {
    return { prefix, body: message.content.slice(prefix.length) };
  }
  return null;
}

module.exports = {
  name: Events.MessageCreate,

  async execute(message, client) {
    if (message.author.bot || message.system) return;
    if (!message.content) return; // no MESSAGE CONTENT intent, or an embed-only post

    const matched = matchPrefix(message, client);
    if (!matched) return;

    const tokens = tokenize(matched.body.trim());
    if (!tokens.length) return;

    const invokedAs = tokens.shift();
    const command = findCommand(client, invokedAs);
    if (!command) return; // unknown prefix commands stay silent, by design

    if (command.slashOnly) {
      return message
        .reply({ embeds: [embeds.info(`Use \`/${command.name}\` for that one.`)] })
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
