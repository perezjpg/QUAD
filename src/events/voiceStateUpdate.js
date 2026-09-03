'use strict';

const { Events } = require('discord.js');
const logger = require('../core/logger');

module.exports = {
  name: Events.VoiceStateUpdate,

  async execute(oldState, newState, client) {
    const guildId = (newState.guild ?? oldState.guild)?.id;
    if (!guildId) return;

    const player = client.music.get(guildId);
    if (!player || player.destroyed) return;

    // The bot itself moved or was disconnected.
    if (oldState.id === client.user.id) {
      if (!newState.channelId) {
        logger.debug(`[music:${guildId}] bot was disconnected from voice.`);
        player.destroy();
        return;
      }
      if (newState.channelId !== oldState.channelId) {
        player.voiceChannel = newState.channel;
        player.onVoiceMembersChanged();
      }
      return;
    }

    // Someone else joined or left — only care about the bot's own channel.
    const relevant =
      oldState.channelId === player.voiceChannel?.id ||
      newState.channelId === player.voiceChannel?.id;

    if (relevant) player.onVoiceMembersChanged();
  },
};
