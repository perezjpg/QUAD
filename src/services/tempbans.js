'use strict';

const config = require('../config');
const embeds = require('../core/embeds');
const logger = require('../core/logger');
const { tempbans } = require('../core/store');
const { sendLog } = require('./modlog');

const TICK_MS = 30_000;
let timer = null;

const key = (guildId, userId) => `${guildId}:${userId}`;

function schedule(guildId, user, until, reason) {
  tempbans.replace(key(guildId, user.id), { guildId, userId: user.id, tag: user.tag, until, reason });
}

function cancel(guildId, userId) {
  if (!tempbans.has(key(guildId, userId))) return false;
  tempbans.delete(key(guildId, userId));
  return true;
}

async function tick(client) {
  const now = Date.now();
  for (const [id, ban] of tempbans.entries()) {
    if (!ban?.until || ban.until > now) continue;
    tempbans.delete(id);

    const guild = client.guilds.cache.get(ban.guildId);
    if (!guild) continue;
    const lifted = await guild.bans
      .remove(ban.userId, 'Temporary ban expired')
      .then(() => true)
      .catch(() => false); // already unbanned by hand

    if (lifted) {
      await sendLog(
        guild,
        embeds
          .blank(config.colors.success)
          .setAuthor({ name: `Tempban expired · ${ban.tag ?? ban.userId}` })
          .addFields(
            { name: 'Member', value: `<@${ban.userId}> · \`${ban.userId}\``, inline: true },
            { name: 'Original reason', value: ban.reason || 'No reason given' },
          )
          .setTimestamp(),
        'moderation',
      );
    }
  }
}

/** Lift expired bans. They live in the database, so a restart loses none. */
function startTempbanLoop(client) {
  if (timer) return timer;
  timer = setInterval(() => {
    tick(client).catch((err) => logger.error('Tempban loop error:', err.message));
  }, TICK_MS);
  timer.unref?.();
  tick(client).catch(() => {});
  return timer;
}

module.exports = { schedule, cancel, startTempbanLoop, tick };
