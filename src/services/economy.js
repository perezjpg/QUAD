'use strict';

const { economy } = require('../core/store');

const DAILY_BASE = 200;
const DAILY_STREAK_BONUS = 25;
const DAILY_MAX_STREAK = 10;
const DAY_MS = 24 * 60 * 60 * 1000;
/** A streak survives a missed hour or two, but not a missed day. */
const STREAK_GRACE_MS = 48 * 60 * 60 * 1000;

const key = (guildId, userId) => `${guildId}:${userId}`;

const getAccount = (guildId, userId) => economy.get(key(guildId, userId));
const getBalance = (guildId, userId) => getAccount(guildId, userId).balance;

function add(guildId, userId, amount) {
  const k = key(guildId, userId);
  const balance = Math.max(0, economy.get(k).balance + amount);
  economy.set(k, { balance });
  return balance;
}

/** Move coins between two members. Throws nothing — callers check the balance. */
function transfer(guildId, fromId, toId, amount) {
  add(guildId, fromId, -amount);
  add(guildId, toId, amount);
}

/**
 * Claim the daily reward. Returns null when it is not available yet, along
 * with how long is left, so the caller can phrase its own message.
 */
function claimDaily(guildId, userId) {
  const k = key(guildId, userId);
  const account = economy.get(k);
  const now = Date.now();
  const since = now - account.lastDaily;

  if (since < DAY_MS) return { claimed: false, waitMs: DAY_MS - since };

  const streak = since <= STREAK_GRACE_MS ? Math.min(account.streak + 1, DAILY_MAX_STREAK) : 1;
  const amount = DAILY_BASE + (streak - 1) * DAILY_STREAK_BONUS;

  economy.set(k, { balance: account.balance + amount, lastDaily: now, streak });
  return { claimed: true, amount, streak, balance: account.balance + amount };
}

/** Richest members in a guild, best first. */
function richest(guildId, limit = 10) {
  const prefix = `${guildId}:`;
  return economy
    .entries()
    .filter(([k]) => k.startsWith(prefix))
    .map(([k, record]) => ({ userId: k.slice(prefix.length), balance: record.balance ?? 0 }))
    .filter((row) => row.balance > 0)
    .sort((a, b) => b.balance - a.balance)
    .slice(0, limit);
}

module.exports = {
  getAccount,
  getBalance,
  add,
  transfer,
  claimDaily,
  richest,
  DAILY_BASE,
  DAILY_MAX_STREAK,
};
