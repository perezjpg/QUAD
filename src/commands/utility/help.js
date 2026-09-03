'use strict';

const {
  SlashCommandBuilder,
  ActionRowBuilder,
  StringSelectMenuBuilder,
  ComponentType,
} = require('discord.js');
const config = require('../../config');
const embeds = require('../../core/embeds');
const { findCommand } = require('../../handlers/commands');
const { buildUsage } = require('../../core/context');
const { guilds } = require('../../core/store');
const { UserError } = require('../../core/errors');

const CATEGORY_META = {
  music: { emoji: '🎵', label: 'Music', blurb: 'Play from YouTube, Spotify and SoundCloud.' },
  moderation: { emoji: '🛡️', label: 'Moderation', blurb: 'Keep the server tidy.' },
  utility: { emoji: '🔧', label: 'Utility', blurb: 'Everyday helpers.' },
  fun: { emoji: '🎲', label: 'Fun', blurb: 'Dice, coins and nonsense.' },
  config: { emoji: '⚙️', label: 'Server setup', blurb: 'Welcome messages, roles and logging.' },
};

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

function overviewEmbed(ctx, categories, prefix) {
  const total = [...categories.values()].reduce((sum, list) => sum + list.length, 0);

  const embed = embeds
    .info(
      [
        `Every command works two ways: as a slash command (\`/play\`) or with the ` +
          `server prefix (\`${prefix}play\`).`,
        '',
        `Pick a category below to see its commands, or run \`${prefix}help <command>\` for details on one.`,
      ].join('\n'),
      '🤖 QUAD Bot',
    )
    .setThumbnail(ctx.client.user.displayAvatarURL())
    .setFooter({ text: `${total} commands · prefix: ${prefix}` });

  for (const [name, list] of categories) {
    const meta = CATEGORY_META[name] ?? { emoji: '📁', label: name };
    embed.addFields({
      name: `${meta.emoji} ${meta.label} — ${list.length}`,
      value: list.map((c) => `\`${c.name}\``).join(', '),
    });
  }
  return embed;
}

function categoryEmbed(name, list, prefix) {
  const meta = CATEGORY_META[name] ?? { emoji: '📁', label: name, blurb: '' };

  return embeds
    .info(
      list
        .map((c) => `**\`${prefix}${c.name}\`** — ${c.json.description}`)
        .join('\n'),
      `${meta.emoji} ${meta.label}`,
    )
    .setFooter({ text: `${meta.blurb} · ${prefix}help <command> for details` });
}

function commandEmbed(command, prefix) {
  const embed = embeds
    .info(command.json.description, `\`${prefix}${command.name}\``)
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
          .map(
            (o) =>
              `\`${o.name}\`${o.required ? '' : ' _(optional)_'} — ${o.description}`,
          )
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

  embed.setFooter({ text: `Category: ${command.category}` });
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
      return ctx.reply({ embeds: [commandEmbed(command, prefix)] });
    }

    // ── Overview with a category picker ──────────────────────────────────────
    const categories = categoriesOf(ctx.client);

    const menu = new StringSelectMenuBuilder()
      .setCustomId('help:category')
      .setPlaceholder('Browse a category')
      .addOptions(
        [...categories.entries()].map(([name, list]) => {
          const meta = CATEGORY_META[name] ?? { emoji: '📁', label: name, blurb: '' };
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
      await interaction.update({ embeds: [categoryEmbed(name, list, prefix)] }).catch(() => {});
    });

    collector.on('end', () => {
      ctx.editReply({ components: [] }).catch(() => {});
    });
  },
};
