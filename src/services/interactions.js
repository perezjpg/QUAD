'use strict';

const { SlashCommandBuilder } = require('discord.js');
const embeds = require('../core/embeds');
const { interactions } = require('../core/store');
const { t, LOCALE_META, DEFAULT_LOCALE } = require('../core/i18n');
const { pick } = require('../core/util');

/**
 * Flavour tables per language. English is the base; a translation supplies only
 * the words it has, and everything else (emoji, colour, structure) is merged in
 * from English, so a partial translation can never produce a broken command.
 */
const TABLES = {
  en: require('../data/interactions'),
  es: require('../data/interactions.es'),
};

const key = (guildId, userId) => `${guildId}:${userId}`;

/**
 * The flavour for one action in one language, over the English base.
 *
 * Stored history can name an action that no longer exists — a renamed or
 * retired command — so an unknown name degrades to something printable rather
 * than breaking /social for everyone who ever used it.
 */
function actionFor(name, locale) {
  const base = TABLES[DEFAULT_LOCALE][name];
  if (!base) {
    return {
      emoji: '•',
      label: name,
      noun: name,
      nounPlural: name,
      article: 'un',
      colour: null,
      lines: [],
      self: [],
      bot: [],
    };
  }
  return { article: 'un', ...base, ...(TABLES[locale]?.[name] ?? {}) };
}

/**
 * Count one interaction both ways and return the running totals, so a command
 * can say "that is the 14th time" without a second lookup.
 */
function record(guildId, action, fromId, toId) {
  const fromKey = key(guildId, fromId);
  const from = interactions.get(fromKey);
  const pairKey = `${action}:${toId}`;

  const given = { ...from.given, [action]: (from.given[action] ?? 0) + 1 };
  const pairs = { ...from.pairs, [pairKey]: (from.pairs[pairKey] ?? 0) + 1 };
  interactions.set(fromKey, { given, pairs });

  // Self-directed actions would otherwise double-count on one record.
  if (fromId === toId) {
    return { given: given[action], received: given[action], pair: pairs[pairKey] };
  }

  const toKey = key(guildId, toId);
  const to = interactions.get(toKey);
  const received = { ...to.received, [action]: (to.received[action] ?? 0) + 1 };
  interactions.set(toKey, { received });

  return { given: given[action], received: received[action], pair: pairs[pairKey] };
}

function stats(guildId, userId) {
  const record = interactions.get(key(guildId, userId));
  const total = (bucket) => Object.values(bucket).reduce((sum, n) => sum + n, 0);

  return {
    given: record.given,
    received: record.received,
    pairs: record.pairs,
    totalGiven: total(record.given),
    totalReceived: total(record.received),
  };
}

/** Whoever this member has interacted with most, across every action. */
function closest(guildId, userId) {
  const { pairs } = interactions.get(key(guildId, userId));
  const byPerson = new Map();

  for (const [pairKey, count] of Object.entries(pairs)) {
    const otherId = pairKey.split(':')[1];
    if (otherId === userId) continue;
    byPerson.set(otherId, (byPerson.get(otherId) ?? 0) + count);
  }

  const best = [...byPerson.entries()].sort((a, b) => b[1] - a[1])[0];
  return best ? { userId: best[0], count: best[1] } : null;
}

/** Ordinal suffix, so the tally reads "the 22nd hug" rather than "the 22 hug". */
function ordinal(n) {
  const rem100 = n % 100;
  if (rem100 >= 11 && rem100 <= 13) return `${n}th`;
  const suffix = { 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] ?? 'th';
  return `${n}${suffix}`;
}

/**
 * Discord shows each viewer the description matching their own client
 * language, so the picker is translated per person with no setting involved.
 */
function localizedDescriptions(name, buildFrom) {
  const map = {};

  for (const [locale, meta] of Object.entries(LOCALE_META)) {
    if (locale === DEFAULT_LOCALE) continue;
    const action = actionFor(name, locale);
    for (const code of meta.discord) map[code] = buildFrom(locale, action);
  }

  return Object.keys(map).length ? map : null;
}

/**
 * Build a whole interaction command from its entry in the flavour table.
 * Every one of these behaves identically apart from its words, so they share a
 * single implementation rather than ten copies that can drift apart.
 */
function makeInteraction(name, { aliases = [] } = {}) {
  // A typo here is a developer error, so fail loudly at load time.
  if (!TABLES[DEFAULT_LOCALE][name]) {
    throw new Error(`No flavour defined for interaction "${name}".`);
  }
  const base = actionFor(name, DEFAULT_LOCALE);

  const describe = (locale, action) =>
    t(locale, 'social.give', {
      article: action.article,
      label: action.label,
      emoji: action.emoji ?? base.emoji,
    });

  const command = new SlashCommandBuilder()
    .setName(name)
    .setDescription(describe(DEFAULT_LOCALE, base))
    .addUserOption((o) => {
      o.setName('member')
        .setDescription(t(DEFAULT_LOCALE, 'social.target', { label: base.label }))
        .setRequired(true);

      const optionDescriptions = {};
      for (const [locale, meta] of Object.entries(LOCALE_META)) {
        if (locale === DEFAULT_LOCALE) continue;
        const action = actionFor(name, locale);
        for (const code of meta.discord) {
          optionDescriptions[code] = t(locale, 'social.target', { label: action.label });
        }
      }
      if (Object.keys(optionDescriptions).length) o.setDescriptionLocalizations(optionDescriptions);
      return o;
    });

  const descriptions = localizedDescriptions(name, describe);
  if (descriptions) command.setDescriptionLocalizations(descriptions);

  return {
    data: command,
    aliases,
    category: 'social',
    cooldown: 3,
    // Text only (!hug) to stay under Discord's 100 slash command limit.
    // The slash version is /interact action:hug.
    slash: false,
    interaction: true,

    async execute(ctx) {
      const action = actionFor(name, ctx.locale);
      const target = ctx.getUser('member', true);
      const isSelf = target.id === ctx.user.id;
      const isBot = target.id === ctx.client.user.id;

      const pool = isSelf ? action.self : isBot ? action.bot : action.lines;
      const line = pick(pool)
        .replaceAll('{a}', `**${ctx.member?.displayName ?? ctx.user.username}**`)
        .replaceAll('{b}', `**${target.username}**`);

      const totals = record(ctx.guild.id, name, ctx.user.id, target.id);
      const embed = embeds.blank(action.colour ?? base.colour).setDescription(`${action.emoji ?? base.emoji} ${line}`);

      // The pair tally is the fun part, but only once it means something.
      if (!isSelf) {
        const noun = totals.received === 1 ? action.noun : action.nounPlural;
        embed.setFooter({
          text: ctx.t(totals.pair > 1 ? 'social.tallyPair' : 'social.tally', {
            name: target.username,
            ordinal: ordinal(totals.pair),
            pair: totals.pair,
            count: totals.received,
            noun,
          }),
        });
      }

      return ctx.reply({ embeds: [embed] });
    },
  };
}

module.exports = { makeInteraction, actionFor, record, stats, closest, ordinal, TABLES };
