'use strict';

const { Events, ActivityType, PermissionsBitField, OAuth2Scopes } = require('discord.js');
const config = require('../config');
const logger = require('../core/logger');

/** Everything the bot's own commands can need. */
const REQUIRED_PERMISSIONS = new PermissionsBitField([
  PermissionsBitField.Flags.ViewChannel,
  PermissionsBitField.Flags.SendMessages,
  PermissionsBitField.Flags.SendMessagesInThreads,
  PermissionsBitField.Flags.EmbedLinks,
  PermissionsBitField.Flags.AttachFiles,
  PermissionsBitField.Flags.ReadMessageHistory,
  PermissionsBitField.Flags.AddReactions,
  PermissionsBitField.Flags.UseExternalEmojis,
  PermissionsBitField.Flags.ManageMessages,
  PermissionsBitField.Flags.Connect,
  PermissionsBitField.Flags.Speak,
  PermissionsBitField.Flags.KickMembers,
  PermissionsBitField.Flags.BanMembers,
  PermissionsBitField.Flags.ModerateMembers,
  PermissionsBitField.Flags.ManageRoles,
  PermissionsBitField.Flags.ManageChannels,
]);

module.exports = {
  name: Events.ClientReady,
  once: true,

  async execute(client) {
    const guildCount = client.guilds.cache.size;
    const userCount = client.guilds.cache.reduce((sum, g) => sum + (g.memberCount || 0), 0);

    logger.info(`Logged in as ${client.user.tag}`);
    logger.info(
      `Serving ${guildCount} server${guildCount === 1 ? '' : 's'} · ~${userCount} members`,
    );

    client.user.setPresence({
      activities: [{ name: `${config.defaultPrefix}help · /play`, type: ActivityType.Listening }],
      status: 'online',
    });

    if (guildCount === 0) {
      const invite = client.generateInvite({
        scopes: [OAuth2Scopes.Bot, OAuth2Scopes.ApplicationsCommands],
        permissions: REQUIRED_PERMISSIONS,
      });
      logger.info('The bot is not in any server yet. Invite it with:');
      logger.info(invite);
    }

    logger.info('QUAD Bot is ready. Press Ctrl+C to stop.');
  },

  REQUIRED_PERMISSIONS,
};
