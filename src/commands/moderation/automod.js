'use strict';

const { SlashCommandBuilder, PermissionsBitField } = require('discord.js');
const embeds = require('../../core/embeds');
const { UserError } = require('../../core/errors');
const { truncate } = require('../../core/util');
const shield = require('../../services/shield');
const { LABELS } = require('../../services/automod');

const FILTER_CHOICES = shield.FILTERS.map((f) => ({ name: LABELS[f], value: f }));
const LIST_ACTIONS = [
  { name: 'Add', value: 'add' },
  { name: 'Remove', value: 'remove' },
  { name: 'Show the list', value: 'list' },
];
const MAX_WORDS = 200;
const on = (v) => (v ? '🟢' : '🔴');

function statusEmbed(guild) {
  const s = shield.get(guild.id);
  const a = s.automod;
  const limits = {
    spam: `more than ${a.spam.messages} in ${a.spam.seconds}s`,
    duplicates: `${a.duplicates.repeats} repeats`,
    links: a.links.allow.length ? `allowed: ${a.links.allow.join(', ')}` : 'all links',
    invites: 'any invite',
    words: `${a.words.list.length} words`,
    mentions: `more than ${a.mentions.max}`,
  };
  const action = a.action === 'timeout' ? `timeout ${a.timeoutMinutes} min` : a.action;
  const escalation = s.escalation.length
    ? s.escalation
        .sort((x, y) => x.warns - y.warns)
        .map((r) => `${r.warns} warns → ${r.action}${r.action === 'timeout' ? ` ${r.minutes} min` : ''}`)
        .join('\n')
    : '_none_';

  return embeds
    .info(
      shield.FILTERS.map((f) => `${on(a[f].on)} **${LABELS[f]}** · ${limits[f]}`).join('\n'),
      '🛡️ AutoMod',
    )
    .addFields(
      { name: 'On a hit', value: `Delete the message, then ${action === 'delete' ? 'nothing else' : action}`, inline: true },
      { name: 'Raid guard', value: `${on(s.raid.on)} ${s.raid.joins} joins in ${s.raid.seconds}s → ${s.raid.action}`, inline: true },
      { name: 'Warn escalation', value: escalation },
      {
        name: 'Ignored',
        value:
          [...a.ignoredChannels.map((id) => `<#${id}>`), ...a.ignoredRoles.map((id) => `<@&${id}>`)].join(' ') ||
          '_nothing_',
      },
    )
    .setFooter({ text: 'Members with Manage Messages are never filtered' });
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('automod')
    .setDescription('Spam, link, invite, word and raid protection')
    .addSubcommand((s) => s.setName('status').setDescription('Show every AutoMod setting'))
    .addSubcommand((s) =>
      s
        .setName('filter')
        .setDescription('Turn one filter on or off, and set its limit')
        .addStringOption((o) => o.setName('filter').setDescription('Which filter').setRequired(true).addChoices(...FILTER_CHOICES))
        .addBooleanOption((o) => o.setName('enabled').setDescription('On or off').setRequired(true))
        .addIntegerOption((o) =>
          o.setName('limit').setDescription('Spam: messages. Repeats: count. Mentions: max per message').setMinValue(1).setMaxValue(50),
        )
        .addIntegerOption((o) => o.setName('seconds').setDescription('Spam only: the time window').setMinValue(2).setMaxValue(60)),
    )
    .addSubcommand((s) =>
      s
        .setName('words')
        .setDescription('Manage the blocked word list')
        .addStringOption((o) => o.setName('action').setDescription('What to do').setRequired(true).addChoices(...LIST_ACTIONS))
        .addStringOption((o) => o.setName('word').setDescription('The word or phrase')),
    )
    .addSubcommand((s) =>
      s
        .setName('allow')
        .setDescription('Websites the link filter lets through')
        .addStringOption((o) => o.setName('action').setDescription('What to do').setRequired(true).addChoices(...LIST_ACTIONS))
        .addStringOption((o) => o.setName('domain').setDescription('e.g. youtube.com')),
    )
    .addSubcommand((s) =>
      s
        .setName('action')
        .setDescription('What happens after a message is deleted')
        .addStringOption((o) =>
          o
            .setName('action')
            .setDescription('Punishment')
            .setRequired(true)
            .addChoices(
              { name: 'Only delete the message', value: 'delete' },
              { name: 'Delete and warn', value: 'warn' },
              { name: 'Delete and time out', value: 'timeout' },
            ),
        )
        .addIntegerOption((o) => o.setName('minutes').setDescription('Timeout length').setMinValue(1).setMaxValue(10080)),
    )
    .addSubcommand((s) =>
      s
        .setName('ignore')
        .setDescription('Skip AutoMod in a channel or for a role (run again to undo)')
        .addChannelOption((o) => o.setName('channel').setDescription('Channel or category'))
        .addRoleOption((o) => o.setName('role').setDescription('Role')),
    )
    .addSubcommand((s) =>
      s
        .setName('raid')
        .setDescription('Detect lots of joins at once')
        .addBooleanOption((o) => o.setName('enabled').setDescription('On or off').setRequired(true))
        .addIntegerOption((o) => o.setName('joins').setDescription('How many joins count as a raid').setMinValue(3).setMaxValue(100))
        .addIntegerOption((o) => o.setName('seconds').setDescription('Within how many seconds').setMinValue(5).setMaxValue(300))
        .addStringOption((o) =>
          o
            .setName('action')
            .setDescription('What to do during a raid')
            .addChoices({ name: 'Alert the log channel', value: 'alert' }, { name: 'Kick new joiners for 2 minutes', value: 'kick' }),
        ),
    )
    .addSubcommand((s) =>
      s
        .setName('escalation')
        .setDescription('Punish automatically when someone reaches a number of warnings')
        .addIntegerOption((o) => o.setName('warns').setDescription('At this many warnings').setRequired(true).setMinValue(1).setMaxValue(50))
        .addStringOption((o) =>
          o
            .setName('action')
            .setDescription('What happens')
            .setRequired(true)
            .addChoices(
              { name: 'Time out', value: 'timeout' },
              { name: 'Kick', value: 'kick' },
              { name: 'Ban', value: 'ban' },
              { name: 'Remove this rule', value: 'none' },
            ),
        )
        .addIntegerOption((o) => o.setName('minutes').setDescription('Timeout length').setMinValue(1).setMaxValue(40320)),
    ),

  category: 'moderation',
  userPermissions: [PermissionsBitField.Flags.ManageGuild],

  async execute(ctx) {
    const sub = ctx.getSubcommand();
    const guildId = ctx.guild.id;
    const done = (text) => ctx.reply({ embeds: [embeds.success(text), statusEmbed(ctx.guild)] });

    switch (sub) {
      case 'status':
        return ctx.reply({ embeds: [statusEmbed(ctx.guild)] });

      case 'filter': {
        const filter = ctx.getString('filter', true);
        const enabled = ctx.getBoolean('enabled', true);
        const limit = ctx.getInteger('limit');
        const seconds = ctx.getInteger('seconds');
        shield.update(guildId, (s) => {
          const f = s.automod[filter];
          f.on = enabled;
          if (limit && filter === 'spam') f.messages = limit;
          if (limit && filter === 'duplicates') f.repeats = Math.max(2, limit);
          if (limit && filter === 'mentions') f.max = limit;
          if (seconds && filter === 'spam') f.seconds = seconds;
        });
        return done(`${LABELS[filter]} filter is now **${enabled ? 'on' : 'off'}**.`);
      }

      case 'words':
      case 'allow': {
        const action = ctx.getString('action', true);
        const raw = (ctx.getString(sub === 'words' ? 'word' : 'domain') ?? '').trim().toLowerCase();
        const value = sub === 'allow' ? raw.replace(/^https?:\/\//, '').replace(/^www\./, '').split('/')[0] : raw;
        const pick = (s) => (sub === 'words' ? s.automod.words.list : s.automod.links.allow);

        if (action === 'list') {
          const list = pick(shield.get(guildId));
          const title = sub === 'words' ? '🚫 Blocked words' : '✅ Allowed websites';
          const body = list.length ? (sub === 'words' ? list.map((w) => `||${w}||`) : list).join(', ') : '_empty_';
          return ctx.reply({ embeds: [embeds.info(truncate(body, 3800), title)], ephemeral: true });
        }
        if (!value) throw new UserError(`Give me a ${sub === 'words' ? 'word' : 'domain'} to ${action}.`);

        let changed = false;
        shield.update(guildId, (s) => {
          const list = pick(s);
          const i = list.indexOf(value);
          if (action === 'add' && i === -1) {
            if (sub === 'words' && list.length >= MAX_WORDS) throw new UserError(`The list holds at most ${MAX_WORDS} words.`);
            list.push(value);
            changed = true;
          }
          if (action === 'remove' && i !== -1) {
            list.splice(i, 1);
            changed = true;
          }
          if (sub === 'words' && action === 'add') s.automod.words.on = true;
        });
        if (!changed) throw new UserError(action === 'add' ? 'That is already on the list.' : 'That is not on the list.');
        const shown = sub === 'words' ? `||${value}||` : `**${value}**`;
        return ctx.reply({
          embeds: [embeds.success(`${action === 'add' ? 'Added' : 'Removed'} ${shown}.`)],
          ephemeral: true,
        });
      }

      case 'action': {
        const action = ctx.getString('action', true);
        const minutes = ctx.getInteger('minutes');
        shield.update(guildId, (s) => {
          s.automod.action = action;
          if (minutes) s.automod.timeoutMinutes = minutes;
        });
        return done(`AutoMod will now **${action === 'delete' ? 'only delete' : `delete and ${action}`}**.`);
      }

      case 'ignore': {
        const channel = ctx.getChannel('channel');
        const role = ctx.getRole('role');
        if (!channel && !role) throw new UserError('Pick a channel, a role, or both.');
        const notes = [];
        shield.update(guildId, (s) => {
          for (const [item, list, label] of [
            [channel, s.automod.ignoredChannels, (id) => `<#${id}>`],
            [role, s.automod.ignoredRoles, (id) => `<@&${id}>`],
          ]) {
            if (!item) continue;
            const i = list.indexOf(item.id);
            if (i === -1) list.push(item.id);
            else list.splice(i, 1);
            notes.push(`${label(item.id)} is ${i === -1 ? 'now ignored' : 'filtered again'}`);
          }
        });
        return done(notes.join('\n'));
      }

      case 'raid': {
        const enabled = ctx.getBoolean('enabled', true);
        shield.update(guildId, (s) => {
          s.raid.on = enabled;
          s.raid.joins = ctx.getInteger('joins') ?? s.raid.joins;
          s.raid.seconds = ctx.getInteger('seconds') ?? s.raid.seconds;
          s.raid.action = ctx.getString('action') ?? s.raid.action;
        });
        return done(`Raid guard is now **${enabled ? 'on' : 'off'}**.`);
      }

      case 'escalation': {
        const warns = ctx.getInteger('warns', true);
        const action = ctx.getString('action', true);
        const minutes = ctx.getInteger('minutes') ?? 60;
        shield.update(guildId, (s) => {
          s.escalation = s.escalation.filter((r) => r.warns !== warns);
          if (action !== 'none') s.escalation.push({ warns, action, minutes });
        });
        return done(
          action === 'none'
            ? `Removed the rule for **${warns}** warnings.`
            : `At **${warns}** warnings, members will be **${{ timeout: `timed out for ${minutes} minutes`, kick: 'kicked', ban: 'banned' }[action]}**.`,
        );
      }

      default:
        throw new UserError('Unknown option.');
    }
  },
};
