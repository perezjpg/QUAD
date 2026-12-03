'use strict';

/**
 * AutoMod and anti raid. Everything here runs on every message or join, so it
 * keeps its short term memory in plain Maps and only reads settings.
 */
const { PermissionsBitField } = require('discord.js');
const config = require('../config');
const embeds = require('../core/embeds');
const logger = require('../core/logger');
const { truncate } = require('../core/util');
const { isEnabled } = require('../core/modules');
const shield = require('./shield');
const { sendLog } = require('./modlog');
const { addWarning, getWarnings, escalate } = require('./moderation');

const INVITE = /(?:discord\.gg|discord(?:app)?\.com\/invite)\/[\w-]+/i;
const URL = /https?:\/\/([^\s/<>]+)[^\s<>]*/gi;

const LABELS = {
  spam: 'Sending messages too fast',
  duplicates: 'Repeating the same message',
  links: 'Posting links',
  invites: 'Posting server invites',
  words: 'Using a blocked word',
  mentions: 'Mass mentions',
};

// ─── Short term memory ───────────────────────────────────────────────────────
const recent = new Map(); // guild:user → { times: [], last: '', repeats: 0 }

function remember(message) {
  const key = `${message.guildId}:${message.author.id}`;
  const now = Date.now();
  const entry = recent.get(key) ?? { times: [], last: '', repeats: 0 };
  entry.times = entry.times.filter((t) => now - t < 60_000);
  entry.times.push(now);
  const text = message.content.trim().toLowerCase();
  entry.repeats = text && text === entry.last ? entry.repeats + 1 : 1;
  entry.last = text;
  recent.set(key, entry);
  return entry;
}

// Forget idle members now and then so the Map cannot grow forever.
setInterval(() => {
  const cutoff = Date.now() - 60_000;
  for (const [key, entry] of recent) if (!entry.times.some((t) => t > cutoff)) recent.delete(key);
}, 60_000).unref();

// ─── Rules ───────────────────────────────────────────────────────────────────
function hostAllowed(host, allow) {
  const h = host.toLowerCase().replace(/^www\./, '');
  return allow.some((d) => h === d || h.endsWith(`.${d}`));
}

function blockedWord(text, list) {
  const words = text.toLowerCase();
  return list.find((w) => new RegExp(`(^|[^\\p{L}\\p{N}])${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^\\p{L}\\p{N}])`, 'iu').test(words));
}

/** The first rule this message breaks, as { filter, detail }, or null. */
function evaluate(message, settings, memory) {
  const a = settings.automod;
  const text = message.content ?? '';

  if (a.words.on && a.words.list.length) {
    const word = blockedWord(text, a.words.list);
    if (word) return { filter: 'words', detail: `Blocked word: ||${word}||` };
  }
  if (a.invites.on && INVITE.test(text)) return { filter: 'invites', detail: 'Server invite' };
  if (a.links.on) {
    for (const match of text.matchAll(URL)) {
      if (!hostAllowed(match[1], a.links.allow)) return { filter: 'links', detail: `Link to ${match[1]}` };
    }
  }
  if (a.mentions.on) {
    const count = message.mentions.users.size + message.mentions.roles.size + (message.mentions.everyone ? 1 : 0);
    if (count > a.mentions.max) return { filter: 'mentions', detail: `${count} mentions` };
  }
  if (a.spam.on) {
    const inWindow = memory.times.filter((t) => Date.now() - t < a.spam.seconds * 1000).length;
    if (inWindow > a.spam.messages) return { filter: 'spam', detail: `${inWindow} messages in ${a.spam.seconds}s` };
  }
  if (a.duplicates.on && memory.repeats >= a.duplicates.repeats) {
    return { filter: 'duplicates', detail: `Same message ${memory.repeats} times` };
  }
  return null;
}

function exempt(message, settings) {
  const a = settings.automod;
  const member = message.member;
  if (!member) return true;
  if (member.permissions.has(PermissionsBitField.Flags.ManageMessages)) return true;
  if (a.ignoredChannels.includes(message.channelId) || a.ignoredChannels.includes(message.channel.parentId)) return true;
  return member.roles.cache.some((r) => a.ignoredRoles.includes(r.id));
}

function anyFilterOn(settings) {
  return shield.FILTERS.some((f) => settings.automod[f].on);
}

// ─── Enforcement ─────────────────────────────────────────────────────────────
async function enforce(message, settings, hit) {
  const a = settings.automod;
  const { member, guild } = message;
  const me = guild.members.me;
  let outcome = 'Message deleted';

  await message.delete().catch(() => {});

  if (a.action === 'warn') {
    addWarning(guild.id, member.id, { moderatorId: me.id, reason: `AutoMod: ${LABELS[hit.filter]}` });
    const total = getWarnings(guild.id, member.id).length;
    const escalated = await escalate(guild, member, total, me.user);
    outcome = `Warned (${total} total)${escalated ? `, then ${escalated}` : ''}`;
  } else if (a.action === 'timeout' && member.moderatable) {
    await member.timeout(a.timeoutMinutes * 60_000, `AutoMod: ${LABELS[hit.filter]}`).catch(() => {});
    outcome = `Timed out for ${a.timeoutMinutes} minutes`;
  }

  const notice = await message.channel
    .send({
      content: `${member}`,
      embeds: [embeds.warning(`${LABELS[hit.filter]} is not allowed here.`)],
      allowedMentions: { users: [member.id] },
    })
    .catch(() => null);
  if (notice) setTimeout(() => notice.delete().catch(() => {}), 6000).unref();

  await sendLog(
    guild,
    embeds
      .blank(config.colors.warning)
      .setAuthor({ name: `AutoMod · ${LABELS[hit.filter]}`, iconURL: member.displayAvatarURL() })
      .addFields(
        { name: 'Member', value: `${member} · \`${member.user.tag}\``, inline: true },
        { name: 'Channel', value: `${message.channel}`, inline: true },
        { name: 'Action', value: outcome, inline: true },
        { name: 'Why', value: hit.detail },
        { name: 'Message', value: truncate(message.content || '_no text_', 1000) },
      )
      .setTimestamp(),
    'automod',
  );
}

/**
 * Check one message. Returns true when AutoMod acted on it, so the caller
 * should stop (no XP, no commands).
 */
async function handleMessage(message) {
  if (!message.guild || !isEnabled(message.guild.id, 'shield')) return false;
  const settings = shield.get(message.guild.id);
  if (!anyFilterOn(settings) || exempt(message, settings)) return false;

  const hit = evaluate(message, settings, remember(message));
  if (!hit) return false;
  try {
    await enforce(message, settings, hit);
  } catch (err) {
    logger.error('AutoMod failed:', err.message);
  }
  return true;
}

// ─── Anti raid ───────────────────────────────────────────────────────────────
const joins = new Map(); // guildId → timestamps
const raidUntil = new Map(); // guildId → time raid mode ends

const RAID_MODE_MS = 2 * 60_000;

async function handleJoin(member) {
  const { guild } = member;
  if (!isEnabled(guild.id, 'shield')) return false;
  const raid = shield.get(guild.id).raid;
  if (!raid.on) return false;

  const now = Date.now();
  const times = (joins.get(guild.id) ?? []).filter((t) => now - t < raid.seconds * 1000);
  times.push(now);
  joins.set(guild.id, times);

  const active = (raidUntil.get(guild.id) ?? 0) > now;
  if (!active && times.length >= raid.joins) {
    raidUntil.set(guild.id, now + RAID_MODE_MS);
    await sendLog(
      guild,
      embeds
        .blank(config.colors.error)
        .setTitle('🚨 Raid detected')
        .setDescription(
          `**${times.length}** members joined in **${raid.seconds}s**.\n` +
            (raid.action === 'kick'
              ? 'New joiners will be kicked for the next 2 minutes.'
              : 'Watching only. Consider `/lock` or raising the server verification level.'),
        )
        .setTimestamp(),
      'automod',
    );
  }

  if ((raidUntil.get(guild.id) ?? 0) > now && raid.action === 'kick' && member.kickable) {
    await member
      .send({ embeds: [embeds.warning(`${guild.name} is under a raid lockdown. Please try again in a few minutes.`)] })
      .catch(() => {});
    return member.kick('QUAD anti raid').then(() => true).catch(() => false);
  }
  return false;
}

module.exports = { handleMessage, handleJoin, evaluate, blockedWord, hostAllowed, LABELS };
