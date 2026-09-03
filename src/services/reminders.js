'use strict';

const { randomUUID } = require('node:crypto');
const { reminders } = require('../core/store');
const embeds = require('../core/embeds');
const logger = require('../core/logger');
const { timestamp } = require('../core/util');

const TICK_MS = 15_000;
let timer = null;

function create({ userId, guildId, channelId, text, dueAt }) {
  const id = randomUUID().slice(0, 8);
  reminders.replace(id, {
    id,
    userId,
    guildId,
    channelId,
    text,
    dueAt,
    createdAt: Date.now(),
  });
  return id;
}

function listFor(userId) {
  return reminders
    .entries()
    .map(([, value]) => value)
    .filter((r) => r.userId === userId)
    .sort((a, b) => a.dueAt - b.dueAt);
}

function cancel(id, userId) {
  const reminder = reminders.get(id);
  if (!reminder?.id || reminder.userId !== userId) return false;
  reminders.delete(id);
  return true;
}

async function deliver(client, reminder) {
  const embed = embeds
    .info(reminder.text, '⏰ Reminder')
    .setFooter({ text: `Set ${new Date(reminder.createdAt).toUTCString()}` });

  const channel = await client.channels.fetch(reminder.channelId).catch(() => null);

  if (channel?.isTextBased()) {
    const sent = await channel
      .send({ content: `<@${reminder.userId}>`, embeds: [embed] })
      .catch(() => null);
    if (sent) return;
  }

  // Channel gone or no permission — fall back to a DM.
  const user = await client.users.fetch(reminder.userId).catch(() => null);
  await user?.send({ embeds: [embed] }).catch(() => {});
}

async function tick(client) {
  const now = Date.now();
  const due = reminders.entries().filter(([, r]) => r?.dueAt && r.dueAt <= now);

  for (const [id, reminder] of due) {
    reminders.delete(id);
    try {
      await deliver(client, reminder);
    } catch (err) {
      logger.debug(`Failed to deliver reminder ${id}: ${err.message}`);
    }
  }
}

/** Poll for due reminders. Survives restarts because they live on disk. */
function startReminderLoop(client) {
  if (timer) return timer;
  timer = setInterval(() => {
    tick(client).catch((err) => logger.error('Reminder loop error:', err.message));
  }, TICK_MS);
  timer.unref?.();
  return timer;
}

module.exports = { create, listFor, cancel, startReminderLoop, timestamp };
