'use strict';

const { SlashCommandBuilder, PermissionsBitField, ChannelType } = require('discord.js');
const appConfig = require('../../config');
const embeds = require('../../core/embeds');
const { guilds } = require('../../core/store');
const { PLACEHOLDER_LIST, formatTemplate } = require('../../services/greetings');
const { UserError } = require('../../core/errors');
const { truncate } = require('../../core/util');

const TEXT_CHANNELS = [ChannelType.GuildText, ChannelType.GuildAnnouncement];

function channelMention(id) {
  return id ? `<#${id}>` : '_off_';
}

function roleMention(id) {
  return id ? `<@&${id}>` : '_off_';
}

/** Reject roles the bot could never actually assign. */
function assertAssignable(ctx, role) {
  const me = ctx.guild.members.me;
  if (!me.permissions.has(PermissionsBitField.Flags.ManageRoles)) {
    throw new UserError('I need the **Manage Roles** permission for that.');
  }
  if (role.position >= me.roles.highest.position) {
    throw new UserError(
      `I cannot assign **${role.name}** — it sits at or above my highest role. ` +
        'Move my role above it in Server Settings → Roles.',
    );
  }
  if (role.managed) {
    throw new UserError(`**${role.name}** is managed by an integration and cannot be assigned.`);
  }
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('config')
    .setDescription('Set up welcome messages, autorole, logging and the prefix')
    .addSubcommand((s) => s.setName('view').setDescription('Show the current settings'))
    .addSubcommand((s) =>
      s
        .setName('prefix')
        .setDescription('Change the text-command prefix for this server')
        .addStringOption((o) =>
          o
            .setName('value')
            .setDescription('The new prefix, e.g. ! or ?')
            .setRequired(true)
            .setMaxLength(5),
        ),
    )
    .addSubcommand((s) =>
      s
        .setName('welcome')
        .setDescription('Greet new members in a channel')
        .addChannelOption((o) =>
          o
            .setName('channel')
            .setDescription('Where to post the greeting')
            .addChannelTypes(...TEXT_CHANNELS)
            .setRequired(true),
        )
        .addStringOption((o) =>
          o.setName('message').setDescription(`Supports ${PLACEHOLDER_LIST}`),
        ),
    )
    .addSubcommand((s) =>
      s
        .setName('goodbye')
        .setDescription('Announce members leaving')
        .addChannelOption((o) =>
          o
            .setName('channel')
            .setDescription('Where to post it')
            .addChannelTypes(...TEXT_CHANNELS)
            .setRequired(true),
        )
        .addStringOption((o) =>
          o.setName('message').setDescription(`Supports ${PLACEHOLDER_LIST}`),
        ),
    )
    .addSubcommand((s) =>
      s
        .setName('autorole')
        .setDescription('Give every new member a role automatically')
        .addRoleOption((o) =>
          o.setName('role').setDescription('The role to hand out').setRequired(true),
        ),
    )
    .addSubcommand((s) =>
      s
        .setName('logchannel')
        .setDescription('Send moderation and message logs to a channel')
        .addChannelOption((o) =>
          o
            .setName('channel')
            .setDescription('Where logs go')
            .addChannelTypes(...TEXT_CHANNELS)
            .setRequired(true),
        ),
    )
    .addSubcommand((s) =>
      s
        .setName('djrole')
        .setDescription('Restrict disruptive music commands to one role')
        .addRoleOption((o) => o.setName('role').setDescription('The DJ role').setRequired(true)),
    )
    .addSubcommand((s) =>
      s
        .setName('disable')
        .setDescription('Turn one of these features back off')
        .addStringOption((o) =>
          o
            .setName('feature')
            .setDescription('Which feature')
            .setRequired(true)
            .addChoices(
              { name: 'Welcome messages', value: 'welcomeChannel' },
              { name: 'Goodbye messages', value: 'goodbyeChannel' },
              { name: 'Autorole', value: 'autoRole' },
              { name: 'Log channel', value: 'logChannel' },
              { name: 'DJ role', value: 'djRole' },
              { name: 'Level-up messages', value: 'levelUps' },
              { name: 'Mention replies (imitate)', value: 'markov' },
              { name: 'Custom prefix', value: 'prefix' },
              { name: 'Everything', value: 'all' },
            ),
        ),
    ),

  aliases: ['settings', 'setup'],
  category: 'config',
  greedy: { welcome: 'message', goodbye: 'message' },
  userPermissions: [PermissionsBitField.Flags.ManageGuild],

  async execute(ctx) {
    const action = ctx.getSubcommand();
    const settings = guilds.get(ctx.guild.id);

    switch (action) {
      // ── view ───────────────────────────────────────────────────────────────
      case 'view': {
        const embed = embeds
          .info('', `⚙️ Settings for ${ctx.guild.name}`)
          .addFields(
            {
              name: 'Prefix',
              value: `\`${settings.prefix || appConfig.defaultPrefix}\`${
                settings.prefix ? '' : ' _(default)_'
              }`,
              inline: true,
            },
            { name: 'DJ role', value: roleMention(settings.djRole), inline: true },
            { name: 'Autorole', value: roleMention(settings.autoRole), inline: true },
            { name: 'Log channel', value: channelMention(settings.logChannel), inline: true },
            { name: 'Welcome channel', value: channelMention(settings.welcomeChannel), inline: true },
            { name: 'Goodbye channel', value: channelMention(settings.goodbyeChannel), inline: true },
          );

        if (settings.welcomeChannel) {
          embed.addFields({
            name: 'Welcome message',
            value: truncate(formatTemplate(settings.welcomeMessage, ctx.member), 300),
          });
        }
        if (settings.goodbyeChannel) {
          embed.addFields({
            name: 'Goodbye message',
            value: truncate(formatTemplate(settings.goodbyeMessage, ctx.member), 300),
          });
        }

        embed.setFooter({ text: 'Change any of these with /config <setting>' });
        return ctx.reply({ embeds: [embed] });
      }

      // ── prefix ─────────────────────────────────────────────────────────────
      case 'prefix': {
        const value = ctx.getString('value', true).trim();
        if (/\s/.test(value)) throw new UserError('A prefix cannot contain spaces.');

        guilds.set(ctx.guild.id, { prefix: value });
        return ctx.reply({
          embeds: [
            embeds.success(`Prefix set to \`${value}\` — try \`${value}help\`.`),
          ],
        });
      }

      // ── welcome / goodbye ──────────────────────────────────────────────────
      case 'welcome':
      case 'goodbye': {
        const channel = ctx.getChannel('channel', true);
        const message = ctx.getString('message');

        const me = ctx.guild.members.me;
        if (!channel.permissionsFor(me)?.has(PermissionsBitField.Flags.SendMessages)) {
          throw new UserError(`I cannot post in ${channel}. Give me Send Messages there first.`);
        }

        const isWelcome = action === 'welcome';
        const patch = isWelcome
          ? { welcomeChannel: channel.id, ...(message ? { welcomeMessage: message } : {}) }
          : { goodbyeChannel: channel.id, ...(message ? { goodbyeMessage: message } : {}) };

        const saved = guilds.set(ctx.guild.id, patch);
        const template = isWelcome ? saved.welcomeMessage : saved.goodbyeMessage;

        return ctx.reply({
          embeds: [
            embeds
              .success(`${isWelcome ? 'Welcome' : 'Goodbye'} messages will post in ${channel}.`)
              .addFields({
                name: 'Preview',
                value: truncate(formatTemplate(template, ctx.member), 500),
              })
              .setFooter({ text: `Placeholders: ${PLACEHOLDER_LIST}` }),
          ],
        });
      }

      // ── autorole ───────────────────────────────────────────────────────────
      case 'autorole': {
        const role = ctx.getRole('role', true);
        assertAssignable(ctx, role);

        guilds.set(ctx.guild.id, { autoRole: role.id });
        return ctx.reply({
          embeds: [embeds.success(`New members will automatically receive ${role}.`)],
        });
      }

      // ── logchannel ─────────────────────────────────────────────────────────
      case 'logchannel': {
        const channel = ctx.getChannel('channel', true);
        const me = ctx.guild.members.me;
        if (!channel.permissionsFor(me)?.has(PermissionsBitField.Flags.SendMessages)) {
          throw new UserError(`I cannot post in ${channel}.`);
        }

        guilds.set(ctx.guild.id, { logChannel: channel.id });
        return ctx.reply({
          embeds: [
            embeds.success(
              `Logs will go to ${channel} — joins, leaves, deleted and edited messages, and every moderation action.`,
            ),
          ],
        });
      }

      // ── djrole ─────────────────────────────────────────────────────────────
      case 'djrole': {
        const role = ctx.getRole('role', true);
        guilds.set(ctx.guild.id, { djRole: role.id });
        return ctx.reply({
          embeds: [
            embeds.success(
              `Skip, stop, volume and the other disruptive music commands now need ${role}.\n` +
                '_Anyone alone in a voice channel with me can still control playback._',
            ),
          ],
        });
      }

      // ── disable ────────────────────────────────────────────────────────────
      default: {
        const feature = ctx.getString('feature', true);

        if (feature === 'all') {
          guilds.delete(ctx.guild.id);
          return ctx.reply({
            embeds: [embeds.success('Every setting is back to its default.')],
          });
        }

        guilds.set(ctx.guild.id, { [feature]: null });
        const labels = {
          welcomeChannel: 'Welcome messages',
          goodbyeChannel: 'Goodbye messages',
          autoRole: 'Autorole',
          logChannel: 'Logging',
          djRole: 'The DJ role restriction',
          levelUps: 'Level-up announcements',
          markov: 'Learning from chat and replying to mentions',
          prefix: `The custom prefix (back to \`${appConfig.defaultPrefix}\`)`,
        };
        return ctx.reply({ embeds: [embeds.success(`${labels[feature]} is now off.`)] });
      }
    }
  },
};
