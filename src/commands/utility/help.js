'use strict';

const {
  SlashCommandBuilder,
  ActionRowBuilder,
  StringSelectMenuBuilder,
  ComponentType,
} = require('discord.js');
const config = require('../../config');
const embeds = require('../../core/embeds');
const { t } = require('../../core/i18n');
const { findCommand } = require('../../handlers/commands');
const { buildUsage } = require('../../core/context');
const { guilds } = require('../../core/store');
const { UserError } = require('../../core/errors');
const { getStats } = require('../../services/leveling');
const { getBalance } = require('../../services/economy');
const interactionStats = require('../../services/interactions').stats;
const dungeon = require('../../services/dungeon');
const afk = require('../../services/afk');
const { truncate } = require('../../core/util');

/** Emoji are language-neutral; the words come from the locale tables. */
const CATEGORY_EMOJI = {
  music: '🎵',
  moderation: '🛡️',
  utility: '🔧',
  fun: '🎲',
  levels: '📈',
  social: '💬',
  config: '⚙️',
};

/**
 * The commands actually worth showing per category.
 *
 * An alphabetical dump of every command is what makes a help menu look like a
 * template: `247`, `autoplay`, `clear` tells nobody anything. These are the
 * ones a person would genuinely reach for, and the rest are a count.
 */
const HEADLINE = {
  music: ['play', 'queue', 'filter', 'playlist'],
  moderation: ['ban', 'timeout', 'purge', 'warn'],
  utility: ['snipe', 'remind', 'poll', 'serverinfo'],
  fun: ['dungeon', 'trivia', 'tictactoe', 'imitate'],
  levels: ['rank', 'leaderboard', 'daily', 'gamble'],
  social: ['hug', 'ship', 'vibecheck', 'quote'],
  config: ['config', 'language'],
};

const HOW_MANY_HEADLINE = 4;

function categoryMeta(name, locale) {
  const labelKey = `categories.${name}`;
  const blurbKey = `categories.${name}Blurb`;
  const label = t(locale, labelKey);
  const blurb = t(locale, blurbKey);

  return {
    emoji: CATEGORY_EMOJI[name] ?? '📁',
    label: label === labelKey ? name : label,
    blurb: blurb === blurbKey ? '' : blurb,
  };
}

function categoriesOf(client) {
  const map = new Map();
  for (const command of client.commands.values()) {
    if (command.hidden || command.ownerOnly) continue;
    if (!map.has(command.category)) map.set(command.category, []);
    map.get(command.category).push(command);
  }
  for (const list of map.values()) list.sort((a, b) => a.name.localeCompare(b.name));
  return map;
}

/** Headline commands that actually exist, padded out if the list is short. */
function pickHeadline(name, list) {
  const have = new Set(list.map((c) => c.name));
  const chosen = (HEADLINE[name] ?? []).filter((n) => have.has(n));

  for (const command of list) {
    if (chosen.length >= HOW_MANY_HEADLINE) break;
    if (!chosen.includes(command.name)) chosen.push(command.name);
  }
  return chosen.slice(0, HOW_MANY_HEADLINE);
}

/**
 * What is happening in this server this second. A help menu that reflects the
 * room cannot be mistaken for a generic one, and it doubles as a status line.
 */
function rightNow(ctx) {
  if (!ctx.guild) return [];

  const lines = [];
  const player = ctx.client.music.get(ctx.guild.id);

  if (player?.current) {
    lines.push(`🎵 ${t(ctx.locale, 'help.nowPlaying', { track: truncate(player.current.title, 55) })}`);
  }

  const run = dungeon.load(ctx.guild.id, ctx.user.id);
  if (dungeon.isActive(run)) {
    lines.push(`🏰 ${t(ctx.locale, 'help.inDungeon', { floor: run.floor })}`);
  }

  if (afk.isAfk(ctx.guild.id, ctx.user.id)) {
    lines.push(`💤 ${t(ctx.locale, 'help.isAfk')}`);
  }

  return lines;
}

/** The reader's own numbers, so the menu is about them rather than the bot. */
function yourLine(ctx) {
  if (!ctx.guild) return null;

  const level = getStats(ctx.guild.id, ctx.user.id);
  const coins = getBalance(ctx.guild.id, ctx.user.id);
  const social = interactionStats(ctx.guild.id, ctx.user.id);

  const untouched = !level.xp && !coins && !social.totalGiven && !social.totalReceived;
  if (untouched) {
    return t(ctx.locale, 'help.newHere', { daily: '`/daily`', rank: '`/rank`' });
  }

  return t(ctx.locale, 'help.yourLine', {
    level: level.level,
    coins: coins.toLocaleString(),
    given: social.totalGiven,
    received: social.totalReceived,
  });
}

function overviewEmbed(ctx, categories, prefix) {
  const total = [...categories.values()].reduce((sum, list) => sum + list.length, 0);
  const name = ctx.member?.displayName ?? ctx.user.username;

  const body = [
    `## QUAD`,
    `*${t(ctx.locale, 'help.tagline')}*`,
    '',
    `**▸ ${t(ctx.locale, 'help.startHere')}**`,
    t(ctx.locale, 'help.startBlurb', {
      play: '`/play`',
      dungeon: '`/dungeon`',
      rank: '`/rank`',
    }),
  ];

  const now = rightNow(ctx);
  if (now.length) {
    body.push('', `**◆ ${t(ctx.locale, 'help.rightNow')}**`, ...now.map((l) => `> ${l}`));
  }

  const mine = yourLine(ctx);
  if (mine) body.push('', `**${name}** — ${mine}`);

  const embed = embeds
    .info(body.join('\n'))
    .setAuthor({ name: ctx.client.user.username, iconURL: ctx.client.user.displayAvatarURL() })
    .setFooter({ text: `${total} commands · ${t(ctx.locale, 'help.details', { prefix })}` });

  // Inline fields lay out as a grid rather than a stack of long lists.
  for (const [key, list] of categories) {
    const meta = categoryMeta(key, ctx.locale);
    const headline = pickHeadline(key, list);
    const rest = list.length - headline.length;

    const value =
      headline.map((n) => `\`${n}\``).join(' ') +
      (rest > 0 ? `\n${t(ctx.locale, 'help.more', { count: rest })}` : '');

    embed.addFields({ name: `${meta.emoji} ${meta.label} · ${list.length}`, value, inline: true });
  }

  return embed;
}

function categoryEmbed(name, list, prefix, locale) {
  const meta = categoryMeta(name, locale);

  const body = list.map((c) => `\`${prefix}${c.name}\`\n${' '.repeat(0)}${c.json.description}`);

  return embeds
    .info(
      [`## ${meta.emoji} ${meta.label}`, meta.blurb ? `*${meta.blurb}*` : null, '', ...list.map((c) => `**\`${prefix}${c.name}\`** — ${c.json.description}`)]
        .filter((l) => l !== null)
        .join('\n'),
    )
    .setFooter({ text: `${list.length} commands · ${t(locale, 'help.details', { prefix })}` })
    .setAuthor(undefined) && embeds
    .info(
      [`## ${meta.emoji} ${meta.label}`, meta.blurb ? `*${meta.blurb}*` : null, '', ...body.map((_, i) => `**\`${prefix}${list[i].name}\`** — ${list[i].json.description}`)]
        .filter((l) => l !== null)
        .join('\n'),
    )
    .setFooter({ text: `${list.length} commands · ${t(locale, 'help.details', { prefix })}` });
}

function commandEmbed(command, prefix, locale) {
  const embed = embeds
    .info(
      [`## \`${prefix}${command.name}\``, command.json.description].join('\n'),
    )
    .addFields({ name: 'Usage', value: `\`${buildUsage(command, prefix)}\`` });

  const subcommands = (command.json.options ?? []).filter((o) => o.type === 1);
  if (subcommands.length) {
    embed.addFields({
      name: 'Subcommands',
      value: subcommands
        .map((s) => `\`${buildUsage(command, prefix, s.name)}\` — ${s.description}`)
        .join('\n'),
    });
  } else {
    const options = command.json.options ?? [];
    if (options.length) {
      embed.addFields({
        name: 'Arguments',
        value: options
          .map((o) => `\`${o.name}\`${o.required ? '' : ' _(optional)_'} — ${o.description}`)
          .join('\n'),
      });
    }
  }

  if (command.aliases?.length) {
    embed.addFields({
      name: 'Aliases',
      value: command.aliases.map((a) => `\`${prefix}${a}\``).join(', '),
      inline: true,
    });
  }
  if (command.userPermissions?.length) {
    embed.addFields({
      name: 'You need',
      value: command.userPermissions
        .map((p) => `\`${String(p).replace(/([a-z])([A-Z])/g, '$1 $2')}\``)
        .join(', '),
      inline: true,
    });
  }

  const meta = categoryMeta(command.category, locale);
  embed.setFooter({ text: `${meta.emoji} ${meta.label}` });
  return embed;
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('help')
    .setDescription('List every command, or explain one of them')
    .addStringOption((o) =>
      o.setName('command').setDescription('A command name, for details on just that one'),
    ),

  aliases: ['h', 'commands'],
  category: 'utility',
  guildOnly: false,

  async execute(ctx) {
    const prefix = ctx.guild
      ? guilds.get(ctx.guild.id).prefix || config.defaultPrefix
      : config.defaultPrefix;

    // ── One specific command ─────────────────────────────────────────────────
    const query = ctx.getString('command');
    if (query) {
      const command = findCommand(ctx.client, query.replace(/^\//, ''));
      if (!command || command.hidden) {
        throw new UserError(`No command called \`${query}\`. Run \`${prefix}help\` for the list.`);
      }
      return ctx.reply({ embeds: [commandEmbed(command, prefix, ctx.locale)] });
    }

    // ── Overview with a category picker ──────────────────────────────────────
    const categories = categoriesOf(ctx.client);

    const menu = new StringSelectMenuBuilder()
      .setCustomId('help:category')
      .setPlaceholder(t(ctx.locale, 'help.browse'))
      .addOptions(
        [...categories.entries()].map(([name, list]) => {
          const meta = categoryMeta(name, ctx.locale);
          return {
            label: `${meta.label} (${list.length})`,
            description: meta.blurb?.slice(0, 90) || undefined,
            value: name,
            emoji: meta.emoji,
          };
        }),
      );

    const message = await ctx.reply({
      embeds: [overviewEmbed(ctx, categories, prefix)],
      components: [new ActionRowBuilder().addComponents(menu)],
    });

    const collector = message.createMessageComponentCollector({
      componentType: ComponentType.StringSelect,
      time: 180_000,
      filter: (i) => i.customId === 'help:category' && i.user.id === ctx.user.id,
    });

    collector.on('collect', async (interaction) => {
      const name = interaction.values[0];
      const list = categories.get(name) ?? [];
      await interaction
        .update({ embeds: [categoryEmbed(name, list, prefix, ctx.locale)] })
        .catch(() => {});
    });

    collector.on('end', () => {
      ctx.editReply({ components: [] }).catch(() => {});
    });
  },
};
