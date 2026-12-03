'use strict';

const logger = require('./logger');
const { guilds } = require('./store');

const en = require('../locales/en');
const es = require('../locales/es');

const LOCALES = { en, es };
const DEFAULT_LOCALE = 'en';

/** Display names and the Discord locale codes each one maps onto. */
const LOCALE_META = {
  en: { label: 'English', flag: '🇬🇧', discord: ['en-US', 'en-GB'], tts: 'en' },
  // Latin American Spanish. Mapped to es-ES as well, since Spanish from
  // the region still reads far better there than falling back to English.
  es: { label: 'Español', flag: '🌎', discord: ['es-419', 'es-ES'], tts: 'es' },
};

const isSupported = (locale) => Object.hasOwn(LOCALES, locale);

/** The language a guild has chosen, falling back to English. */
function localeFor(guildId) {
  if (!guildId) return DEFAULT_LOCALE;
  const chosen = guilds.get(guildId).locale;
  return isSupported(chosen) ? chosen : DEFAULT_LOCALE;
}

/** Walk a dotted key like "errors.notYourTurn" through a locale table. */
function lookup(table, key) {
  return key.split('.').reduce((node, part) => (node == null ? undefined : node[part]), table);
}

/**
 * Translate a dotted key, filling {placeholders} from `vars`.
 *
 * A key missing from the chosen locale falls back to English rather than
 * showing the raw key, so a partial translation degrades into a readable
 * mixed-language bot instead of a broken one.
 */
function t(locale, key, vars = {}) {
  const table = LOCALES[locale] ?? LOCALES[DEFAULT_LOCALE];
  let value = lookup(table, key);

  if (value === undefined && locale !== DEFAULT_LOCALE) {
    value = lookup(LOCALES[DEFAULT_LOCALE], key);
    if (value !== undefined) logger.debug(`i18n: "${key}" missing from ${locale}, used English.`);
  }

  if (value === undefined) {
    logger.debug(`i18n: no string for "${key}".`);
    return key;
  }

  return String(value).replace(/\{(\w+)\}/g, (whole, name) =>
    Object.hasOwn(vars, name) ? String(vars[name]) : whole,
  );
}

/**
 * Localisation map for a Discord command name or description, in the shape
 * `setDescriptionLocalizations` wants. Discord picks from this using each
 * viewer's own client language, so the command picker is translated per person
 * with no setting to change.
 */
function discordLocalizations(key) {
  const map = {};

  for (const [locale, meta] of Object.entries(LOCALE_META)) {
    if (locale === DEFAULT_LOCALE) continue;
    const value = lookup(LOCALES[locale], key);
    if (value === undefined) continue;
    for (const code of meta.discord) map[code] = String(value);
  }

  return Object.keys(map).length ? map : null;
}

module.exports = {
  t,
  localeFor,
  isSupported,
  discordLocalizations,
  LOCALES,
  LOCALE_META,
  DEFAULT_LOCALE,
};
