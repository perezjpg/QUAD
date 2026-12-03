'use strict';

const embeds = require('../core/embeds');
const { afk } = require('../core/store');
const { truncate, timestamp } = require('../core/util');

const key = (guildId, userId) => `${guildId}:${userId}`;
/** Long enough that the reply is still useful, short enough not to nag. */
const NOTICE_LIFETIME_MS = 15_000;

const isAfk = (guildId, userId) => afk.has(key(guildId, userId));
const get = (guildId, userId) => afk.get(key(guildId, userId));

function set(guildId, userId, reason) {
  afk.replace(key(guildId, userId), { reason: reason || null, since: Date.now() });
}

function clear(guildId, userId) {
  afk.delete(key(guildId, userId));
}

/**
 * If the author was AFK, take them off it and say so briefly. The notice
 * deletes itself so a busy channel is not left littered with them.
 */
async function welcomeBack(message) {
  if (!isAfk(message.guild.id, message.author.id)) return false;

  const { since } = get(message.guild.id, message.author.id);
  clear(message.guild.id, message.author.id);

  const notice = await message.channel
    .send({
      embeds: [
        embeds.success(
          `Welcome back ${message.author} — you were away since ${timestamp(since, 'R')}.`,
        ),
      ],
    })
    .catch(() => null);

  if (notice) setTimeout(() => notice.delete().catch(() => {}), NOTICE_LIFETIME_MS).unref?.();
  return true;
}

/** Tell the author about any AFK member they just pinged. */
async function noticeMentions(message) {
  const away = message.mentions.users
    .filter((user) => user.id !== message.author.id && isAfk(message.guild.id, user.id))
    .map((user) => {
      const { reason, since } = get(message.guild.id, user.id);
      return `**${user.username}** is AFK${reason ? `: ${truncate(reason, 200)}` : ''} — since ${timestamp(since, 'R')}`;
    });

  if (!away.length) return;

  const notice = await message.channel
    .send({ embeds: [embeds.warning(away.join('\n'))] })
    .catch(() => null);

  if (notice) setTimeout(() => notice.delete().catch(() => {}), NOTICE_LIFETIME_MS).unref?.();
}

module.exports = { isAfk, get, set, clear, welcomeBack, noticeMentions };
