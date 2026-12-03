'use strict';

/**
 * The interactive settings screens behind /setup and /config view.
 * Every page is built from the server's current settings, so after any change
 * the page is simply rebuilt and the message updated.
 */
const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelSelectMenuBuilder,
  ChannelType,
  ComponentType,
  EmbedBuilder,
  RoleSelectMenuBuilder,
  StringSelectMenuBuilder,
} = require('discord.js');
const config = require('../config');
const { guilds } = require('../core/store');
const { MODULES, MODULE_KEYS, isEnabled, setEnabled } = require('../core/modules');
const shield = require('./shield');
const { LABELS } = require('./automod');

const PAGES = {
  quick: { label: 'Quick setup', emoji: '⚡', blurb: 'Quadrants, logs, welcome and autorole on one screen' },
  overview: { label: 'Overview', emoji: '📊', blurb: 'Everything at a glance' },
  modules: { label: 'Quadrants', emoji: '🧩', blurb: 'Turn SHIELD, PULSE, NEXUS and ARENA on or off' },
  shield: { label: 'SHIELD protection', emoji: '🛡️', blurb: 'AutoMod filters and raid guard' },
  channels: { label: 'Channels', emoji: '#️⃣', blurb: 'Logs, welcome and goodbye channels' },
  roles: { label: 'Roles', emoji: '🎭', blurb: 'Autorole and DJ role' },
};

const TEXT_CHANNELS = [ChannelType.GuildText, ChannelType.GuildAnnouncement];
const channel = (id) => (id ? `<#${id}>` : '`not set`');
const role = (id) => (id ? `<@&${id}>` : '`not set`');

function statusLines(guildId) {
  return MODULE_KEYS.map((key) => {
    const m = MODULES[key];
    const on = isEnabled(guildId, key);
    return `${on ? '🟢' : '🔴'} ${m.emoji} **${m.name}** · ${on ? 'Online' : 'Offline'}\n-# ${m.blurb}`;
  }).join('\n');
}

function baseEmbed(guild, page) {
  const meta = PAGES[page];
  return new EmbedBuilder()
    .setColor(config.colors.primary)
    .setAuthor({ name: `QUAD CONTROL · ${guild.name}`, iconURL: guild.iconURL() ?? undefined })
    .setTitle(`${meta.emoji} ${meta.label}`);
}

function moduleButtons(guildId) {
  return new ActionRowBuilder().addComponents(
    MODULE_KEYS.map((key) => {
      const on = isEnabled(guildId, key);
      return new ButtonBuilder()
        .setCustomId(`dash:toggle:${key}`)
        .setLabel(`${MODULES[key].name} ${on ? 'ON' : 'OFF'}`)
        .setEmoji(MODULES[key].emoji)
        .setStyle(on ? ButtonStyle.Success : ButtonStyle.Secondary);
    }),
  );
}

function channelPicker(id, placeholder, current) {
  const menu = new ChannelSelectMenuBuilder()
    .setCustomId(`dash:channel:${id}`)
    .setPlaceholder(placeholder)
    .setChannelTypes(TEXT_CHANNELS)
    .setMinValues(0)
    .setMaxValues(1);
  if (current) menu.setDefaultChannels(current);
  return new ActionRowBuilder().addComponents(menu);
}

function rolePicker(id, placeholder, current) {
  const menu = new RoleSelectMenuBuilder()
    .setCustomId(`dash:role:${id}`)
    .setPlaceholder(placeholder)
    .setMinValues(0)
    .setMaxValues(1);
  if (current) menu.setDefaultRoles(current);
  return new ActionRowBuilder().addComponents(menu);
}

function navigation(page) {
  return new ActionRowBuilder().addComponents(
    new StringSelectMenuBuilder()
      .setCustomId('dash:page')
      .setPlaceholder('Go to another section')
      .addOptions(
        Object.entries(PAGES).map(([key, meta]) => ({
          label: meta.label,
          description: meta.blurb,
          value: key,
          emoji: meta.emoji,
          default: key === page,
        })),
      ),
  );
}

/** Build one page as a message payload. */
function render(guild, page = 'overview') {
  const s = guilds.get(guild.id);
  const embed = baseEmbed(guild, page);
  const rows = [];

  switch (page) {
    case 'quick':
      embed.setDescription(
        'Pick what QUAD should do here. Changes save the moment you click.\n\n' +
          '**1.** Switch quadrants on or off\n**2.** Pick a log channel\n' +
          '**3.** Pick a welcome channel\n**4.** Pick a role new members get',
      );
      rows.push(
        moduleButtons(guild.id),
        channelPicker('logChannel', 'Log channel (moderation and message logs)', s.logChannel),
        channelPicker('welcomeChannel', 'Welcome channel', s.welcomeChannel),
        rolePicker('autoRole', 'Role for new members (autorole)', s.autoRole),
      );
      break;

    case 'modules':
      embed.setDescription(statusLines(guild.id));
      rows.push(moduleButtons(guild.id));
      break;

    case 'shield': {
      const sh = shield.get(guild.id);
      const buttons = [...shield.FILTERS, 'raid'].map((key) => {
        const on = key === 'raid' ? sh.raid.on : sh.automod[key].on;
        return new ButtonBuilder()
          .setCustomId(`dash:shield:${key}`)
          .setLabel(key === 'raid' ? 'Raid guard' : LABELS[key])
          .setStyle(on ? ButtonStyle.Success : ButtonStyle.Secondary);
      });
      embed.setDescription(
        'Green is on. Members with **Manage Messages** are never filtered.\n' +
          `On a hit QUAD deletes the message${sh.automod.action === 'delete' ? '' : ` and will **${sh.automod.action}**`}.\n\n` +
          'Fine tune limits, blocked words, allowed sites and escalation with `/automod`. ' +
          'Set up a verify button with `/verify setup` and split logs with `/logs`.',
      );
      if (!isEnabled(guild.id, 'shield')) {
        embed.addFields({ name: '🔴 SHIELD is offline', value: 'Turn it on in Quadrants, or none of this runs.' });
      }
      rows.push(
        new ActionRowBuilder().addComponents(buttons.slice(0, 4)),
        new ActionRowBuilder().addComponents(buttons.slice(4)),
      );
      break;
    }

    case 'channels':
      embed.setDescription(
        `**Logs** ${channel(s.logChannel)}\n**Welcome** ${channel(s.welcomeChannel)}\n` +
          `**Goodbye** ${channel(s.goodbyeChannel)}\n\nClear a menu to turn that feature off.`,
      );
      rows.push(
        channelPicker('logChannel', 'Log channel', s.logChannel),
        channelPicker('welcomeChannel', 'Welcome channel', s.welcomeChannel),
        channelPicker('goodbyeChannel', 'Goodbye channel', s.goodbyeChannel),
      );
      break;

    case 'roles':
      embed.setDescription(
        `**Autorole** ${role(s.autoRole)}\n-# Given to everyone who joins\n` +
          `**DJ role** ${role(s.djRole)}\n-# When set, only these members can skip, stop or clear music`,
      );
      rows.push(
        rolePicker('autoRole', 'Role for new members', s.autoRole),
        rolePicker('djRole', 'DJ role', s.djRole),
      );
      break;

    default:
      embed.setDescription(statusLines(guild.id)).addFields(
        { name: 'Logs', value: channel(s.logChannel), inline: true },
        { name: 'Welcome', value: channel(s.welcomeChannel), inline: true },
        { name: 'Goodbye', value: channel(s.goodbyeChannel), inline: true },
        { name: 'Autorole', value: role(s.autoRole), inline: true },
        { name: 'DJ role', value: role(s.djRole), inline: true },
        { name: 'Prefix', value: `\`${s.prefix || config.defaultPrefix}\``, inline: true },
      );
  }

  embed.setFooter({ text: 'Only you can use these controls · they stop working after 10 minutes' });
  rows.push(navigation(page));
  return { embeds: [embed], components: rows };
}

/** Apply one click or menu choice. Returns the page to show next. */
function apply(guild, interaction, page) {
  const [, kind, target] = interaction.customId.split(':');
  const me = guild.members.me;

  if (kind === 'page') return interaction.values[0];
  if (kind === 'toggle') setEnabled(guild.id, target, !isEnabled(guild.id, target));
  if (kind === 'shield') {
    shield.update(guild.id, (s) => {
      const item = target === 'raid' ? s.raid : s.automod[target];
      item.on = !item.on;
    });
  }
  if (kind === 'channel') guilds.set(guild.id, { [target]: interaction.values[0] ?? null });
  if (kind === 'role') {
    const picked = interaction.values[0] ? guild.roles.cache.get(interaction.values[0]) : null;
    if (picked && target === 'autoRole' && (picked.managed || picked.position >= me.roles.highest.position)) {
      return { page, warning: `I cannot give out **${picked.name}**. Move my role above it in Server Settings, Roles.` };
    }
    guilds.set(guild.id, { [target]: picked?.id ?? null });
  }
  return page;
}

/**
 * Send the dashboard and keep it live for ten minutes. `ctx` is a command
 * context. Only the person who opened it can press anything.
 */
async function open(ctx, startPage) {
  let page = startPage;
  const message = await ctx.reply({ ...render(ctx.guild, page), ephemeral: true });

  const collector = message.createMessageComponentCollector({
    time: 600_000,
    filter: (i) => i.customId.startsWith('dash:') && i.user.id === ctx.user.id,
  });

  collector.on('collect', async (interaction) => {
    const result = apply(ctx.guild, interaction, page);
    const warning = typeof result === 'object' ? result.warning : null;
    page = typeof result === 'object' ? result.page : result;
    const payload = render(ctx.guild, page);
    if (warning) payload.embeds[0].addFields({ name: '⚠️ Not saved', value: warning });
    await interaction.update(payload).catch(() => {});
  });

  collector.on('end', () => {
    ctx.editReply({ components: [] }).catch(() => {});
  });
}

module.exports = { open, render, apply, PAGES, ComponentType };
