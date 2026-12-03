'use strict';

const { PermissionsBitField } = require('discord.js');
const config = require('../config');
const logger = require('../core/logger');
const embeds = require('../core/embeds');
const { UserError } = require('../core/errors');
const { MODULES, isEnabled, moduleForCommand } = require('../core/modules');

/** "Manage Messages, Ban Members" from a permission bitfield array. */
function prettyPermissions(perms) {
  return perms
    .map((p) => String(p).replace(/([a-z])([A-Z])/g, '$1 $2'))
    .map((p) => p.replace(/\b\w/g, (c) => c.toUpperCase()))
    .join(', ');
}

function checkCooldown(client, ctx, command) {
  const seconds = command.cooldown ?? 2;
  if (seconds <= 0) return null;

  const key = `${command.name}:${ctx.user.id}`;
  const now = Date.now();
  const expiresAt = client.cooldowns.get(key);

  if (expiresAt && now < expiresAt) {
    return ((expiresAt - now) / 1000).toFixed(1);
  }

  const timeout = setTimeout(() => client.cooldowns.delete(key), seconds * 1000);
  timeout.unref?.();
  client.cooldowns.set(key, now + seconds * 1000);
  return null;
}

/**
 * Run a command with all the shared gates in front of it.
 * Both the slash and prefix paths funnel through here so the rules never drift.
 */
async function runCommand(ctx, command) {
  const client = ctx.client;

  try {
    // ── Gates ────────────────────────────────────────────────────────────────
    if (command.guildOnly !== false && !ctx.guild) {
      throw new UserError(ctx.t('errors.guildOnly'));
    }

    const moduleKey = moduleForCommand(command);
    if (ctx.guild && !isEnabled(ctx.guild.id, moduleKey)) {
      throw new UserError(ctx.t('errors.moduleOffline', { module: MODULES[moduleKey].name }));
    }

    if (command.ownerOnly && !config.ownerIds.includes(ctx.user.id)) {
      throw new UserError(ctx.t('errors.ownerOnly'));
    }

    if (command.userPermissions?.length && ctx.guild) {
      const missing = ctx.member.permissions.missing(command.userPermissions);
      if (missing.length) {
        throw new UserError(ctx.t('errors.userPermissions', { perms: prettyPermissions(missing) }));
      }
    }

    if (command.botPermissions?.length && ctx.guild) {
      const me = ctx.guild.members.me;
      const missing = me.permissions.missing(command.botPermissions);
      if (missing.length) {
        throw new UserError(ctx.t('errors.botPermissions', { perms: prettyPermissions(missing) }));
      }
    }

    const remaining = checkCooldown(client, ctx, command);
    if (remaining) {
      throw new UserError(ctx.t('errors.cooldown', { seconds: remaining }));
    }

    // ── Argument parsing (no-op for slash commands) ──────────────────────────
    await ctx.resolveArgs();

    // ── Go ───────────────────────────────────────────────────────────────────
    await command.execute(ctx);
  } catch (err) {
    await reportError(ctx, command, err);
  }
}

async function reportError(ctx, command, err) {
  const expected = err instanceof UserError;

  if (!expected) {
    logger.error(`Error in /${command.name}:`, err);
  } else {
    logger.debug(`/${command.name} rejected: ${err.message}`);
  }

  const embed = expected
    ? embeds.error(err.message, err.title ?? undefined)
    : embeds.error(
        ctx.t('errors.unexpected'),
        ctx.t('errors.unexpectedTitle'),
      );

  const payload = { embeds: [embed], ephemeral: expected ? err.ephemeral : true };

  try {
    if (ctx.isSlash) {
      if (ctx.interaction.replied || ctx.interaction.deferred) await ctx.editReply(payload);
      else await ctx.reply(payload);
    } else {
      await ctx.reply(payload);
    }
  } catch (replyErr) {
    logger.debug('Could not deliver the error message:', replyErr.message);
  }
}

module.exports = { runCommand, prettyPermissions };
