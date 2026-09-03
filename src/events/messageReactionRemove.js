'use strict';

const { Events } = require('discord.js');
const { handleReaction } = require('../services/reactionroles');

module.exports = {
  name: Events.MessageReactionRemove,
  execute: (reaction, user, client) => handleReaction(reaction, user, client, false),
};
