'use strict';

const { PermissionsBitField, ChannelType } = require('discord.js');
const { GuildPlayer } = require('./player');
const { guilds } = require('../core/store');
const { UserError } = require('../core/errors');
const logger = require('../core/logger');

class PlayerManager {
  constructor(client) {
    this.client = client;
    /** @type {Map<string, GuildPlayer>} guildId → player */
    this.players = new Map();
  }

  get(guildId) {
    return this.players.get(guildId) ?? null;
  }

  /** Existing player, or a new one connected to `voiceChannel`. */
  async getOrCreate(guild, voiceChannel, textChannel) {
    let player = this.players.get(guild.id);

    if (player && !player.destroyed) {
      player.textChannel = textChannel ?? player.textChannel;
      return player;
    }

    player = new GuildPlayer(this, guild, voiceChannel, textChannel);
    this.players.set(guild.id, player);

    try {
      await player.connect(voiceChannel);
    } catch (err) {
      player.destroy();
      throw err;
    }
    return player;
  }

  destroyAll() {
    for (const player of [...this.players.values()]) {
      try {
        player.destroy();
      } catch (err) {
        logger.debug('Error destroying player:', err.message);
      }
    }
  }
}

// ─── Guards used by the music commands ───────────────────────────────────────

/** The voice channel the calling member is in. Throws if they aren't in one. */
function requireVoice(ctx) {
  const channel = ctx.member?.voice?.channel;
  if (!channel) {
    throw new UserError('Join a voice channel first, then run the command again.');
  }
  if (channel.type !== ChannelType.GuildVoice && channel.type !== ChannelType.GuildStageVoice) {
    throw new UserError('I can only play in voice and stage channels.');
  }
  return channel;
}

/** An active player for this guild. Throws if the bot isn't playing. */
function requirePlayer(ctx) {
  const player = ctx.client.music.get(ctx.guild.id);
  if (!player || player.destroyed) {
    throw new UserError('I\'m not playing anything. Start something with `/play`.');
  }
  return player;
}

/** An active player, and the caller must be in the same channel as the bot. */
function requireSharedPlayer(ctx) {
  const player = requirePlayer(ctx);
  const memberChannel = ctx.member?.voice?.channel;

  if (!memberChannel) {
    throw new UserError('Join my voice channel first.');
  }
  if (memberChannel.id !== player.voiceChannel.id) {
    throw new UserError(`You need to be in ${player.voiceChannel} to control playback.`);
  }
  return player;
}

/**
 * DJ gate for disruptive actions (skip, stop, volume…).
 * Open to everyone unless a DJ role is configured for the guild.
 */
function requireDJ(ctx, player) {
  const settings = guilds.get(ctx.guild.id);
  if (!settings.djRole) return true;

  if (ctx.member.permissions.has(PermissionsBitField.Flags.ManageGuild)) return true;
  if (ctx.member.roles.cache.has(settings.djRole)) return true;

  // Someone alone with the bot is their own DJ.
  const humans = player?.voiceChannel?.members?.filter((m) => !m.user.bot);
  if (humans && humans.size === 1 && humans.has(ctx.user.id)) return true;

  throw new UserError(`You need the <@&${settings.djRole}> role to use that.`);
}

module.exports = {
  PlayerManager,
  requireVoice,
  requirePlayer,
  requireSharedPlayer,
  requireDJ,
};
