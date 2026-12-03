'use strict';

const { randomUUID } = require('node:crypto');
const config = require('../config');
const embeds = require('../core/embeds');
const { warnings } = require('../core/store');
const { UserError } = require('../core/errors');
const { sendLog } = require('./modlog');
const shield = require('./shield');
const { truncate } = require('../core/util');

/**
 * Every check that must pass before one member may act on another.
 * Discord enforces role hierarchy server-side anyway, but failing here gives a
 * readable reason instead of a raw 50013.
 */
function assertActionable(ctx, target, action = 'moderate') {
  if (!target) throw new UserError('I could not find that member in this server.');

  if (target.id === ctx.user.id) throw new UserError(`You cannot ${action} yourself.`);
  if (target.id === ctx.client.user.id) throw new UserError(`I cannot ${action} myself.`);
  if (target.id === ctx.guild.ownerId) throw new UserError(`I cannot ${action} the server owner.`);

  const me = ctx.guild.members.me;
  if (target.roles.highest.position >= me.roles.highest.position) {
    throw new UserError(
      `I cannot ${action} ${target} — their highest role sits at or above mine. ` +
        'Drag my role higher in Server Settings → Roles.',
    );
  }

  // The server owner outranks everyone, including the role comparison.
  if (
    ctx.user.id !== ctx.guild.ownerId &&
    target.roles.highest.position >= ctx.member.roles.highest.position
  ) {
    throw new UserError(`You cannot ${action} ${target} — they are the same rank or higher.`);
  }

  return true;
}

/** Reason string that shows up in Discord's own audit log. */
function auditReason(ctx, reason) {
  return truncate(`${ctx.user.tag} (${ctx.user.id}): ${reason || 'No reason given'}`, 500);
}

/** Best-effort DM so the member knows what happened and why. */
async function notifyTarget(target, { guild, action, reason, extra }) {
  const embed = embeds
    .blank(config.colors.warning)
    .setTitle(`You were ${action} in ${guild.name}`)
    .setDescription(reason || 'No reason given')
    .setTimestamp();

  if (extra) embed.addFields(extra);

  return target
    .send({ embeds: [embed] })
    .then(() => true)
    .catch(() => false); // DMs closed — not an error worth surfacing
}

/** Standard mod-log entry. */
async function logAction(ctx, { action, target, reason, color = config.colors.warning, extra = [] }) {
  const embed = embeds
    .blank(color)
    .setAuthor({
      name: `${action} — ${target.user?.tag ?? target.tag}`,
      iconURL: (target.user ?? target).displayAvatarURL(),
    })
    .addFields(
      { name: 'Member', value: `<@${target.id}> · \`${target.id}\``, inline: true },
      { name: 'Moderator', value: `${ctx.user} · \`${ctx.user.tag}\``, inline: true },
      { name: 'Reason', value: truncate(reason || 'No reason given', 1000) },
      ...extra,
    )
    .setTimestamp();

  return sendLog(ctx.guild, embed);
}

// ─── Warnings ────────────────────────────────────────────────────────────────

function warnKey(guildId, userId) {
  return `${guildId}:${userId}`;
}

function addWarning(guildId, userId, { moderatorId, reason }) {
  const key = warnKey(guildId, userId);
  const record = warnings.get(key);
  const entry = {
    id: randomUUID().slice(0, 8),
    moderatorId,
    reason: reason || 'No reason given',
    at: Date.now(),
  };
  warnings.replace(key, { entries: [...record.entries, entry] });
  return entry;
}

function getWarnings(guildId, userId) {
  return warnings.get(warnKey(guildId, userId)).entries;
}

function removeWarning(guildId, userId, warningId) {
  const key = warnKey(guildId, userId);
  const record = warnings.get(key);
  const next = record.entries.filter((e) => e.id !== warningId);
  if (next.length === record.entries.length) return false;
  warnings.replace(key, { entries: next });
  return true;
}

function clearWarnings(guildId, userId) {
  const key = warnKey(guildId, userId);
  const count = warnings.get(key).entries.length;
  warnings.delete(key);
  return count;
}

// ─── Automatic punishments ───────────────────────────────────────────────────

const MAX_TIMEOUT_MINUTES = 28 * 24 * 60;

/**
 * Apply the server's escalation rule for exactly this many warnings, if one
 * exists. Fires once, at the moment the count reaches the threshold.
 * Returns a short description of what happened, or null.
 */
async function escalate(guild, member, total, actor) {
  const rule = shield.get(guild.id).escalation.find((r) => r.warns === total);
  if (!rule || !member) return null;

  const me = guild.members.me;
  if (member.id === guild.ownerId || member.roles.highest.position >= me.roles.highest.position) {
    return null; // outranks the bot, nothing it could do
  }

  const reason = `Automatic: reached ${total} warnings`;
  const audit = `QUAD escalation: ${total} warnings`;
  let done;
  try {
    if (rule.action === 'timeout') {
      const minutes = Math.min(rule.minutes || 60, MAX_TIMEOUT_MINUTES);
      await member.timeout(minutes * 60_000, audit);
      done = `timed out for ${minutes} minutes`;
    } else if (rule.action === 'kick') {
      await notifyTarget(member, { guild, action: 'kicked', reason });
      await member.kick(audit);
      done = 'kicked';
    } else if (rule.action === 'ban') {
      await notifyTarget(member, { guild, action: 'banned', reason });
      await guild.bans.create(member.id, { reason: audit });
      done = 'banned';
    } else {
      return null;
    }
  } catch (err) {
    return `escalation failed: ${err.message}`;
  }

  await logAction({ guild, user: actor }, { action: `Auto ${rule.action}`, target: member, reason, color: config.colors.error });
  return done;
}

module.exports = {
  escalate,
  assertActionable,
  auditReason,
  notifyTarget,
  logAction,
  addWarning,
  getWarnings,
  removeWarning,
  clearWarnings,
};
