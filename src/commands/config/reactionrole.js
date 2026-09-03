'use strict';

const { SlashCommandBuilder, PermissionsBitField, ChannelType } = require('discord.js');
const embeds = require('../../core/embeds');
const { reactionRoles } = require('../../core/store');
const { parseEmojiInput } = require('../../services/reactionroles');
const { UserError } = require('../../core/errors');
const { truncate } = require('../../core/util');

const MAX_BINDINGS = 20;

/** Look up a message by ID across the guild's text channels. */
async function findMessage(guild, messageId) {
  for (const channel of guild.channels.cache.values()) {
    if (!channel.isTextBased()) continue;
    const message = await channel.messages.fetch(messageId).catch(() => null);
    if (message) return message;
  }
  return null;
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('reactionrole')
    .setDescription('Let members self-assign roles by reacting to a message')
    .addSubcommand((s) =>
      s
        .setName('create')
        .setDescription('Post a new reaction-role panel')
        .addChannelOption((o) =>
          o
            .setName('channel')
            .setDescription('Where to post it')
            .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
            .setRequired(true),
        )
        .addStringOption((o) =>
          o.setName('title').setDescription('Panel heading').setRequired(true),
        )
        .addStringOption((o) => o.setName('description').setDescription('Text under the heading')),
    )
    .addSubcommand((s) =>
      s
        .setName('add')
        .setDescription('Bind an emoji on a message to a role')
        .addStringOption((o) =>
          o.setName('message_id').setDescription('ID of the panel message').setRequired(true),
        )
        .addStringOption((o) =>
          o.setName('emoji').setDescription('The emoji members react with').setRequired(true),
        )
        .addRoleOption((o) =>
          o.setName('role').setDescription('The role it grants').setRequired(true),
        ),
    )
    .addSubcommand((s) =>
      s
        .setName('remove')
        .setDescription('Unbind one emoji')
        .addStringOption((o) =>
          o.setName('message_id').setDescription('ID of the panel message').setRequired(true),
        )
        .addStringOption((o) =>
          o.setName('emoji').setDescription('Which emoji to unbind').setRequired(true),
        ),
    )
    .addSubcommand((s) =>
      s.setName('list').setDescription('Show every reaction-role panel in this server'),
    ),

  aliases: ['rr'],
  category: 'config',
  userPermissions: [PermissionsBitField.Flags.ManageRoles],
  botPermissions: [
    PermissionsBitField.Flags.ManageRoles,
    PermissionsBitField.Flags.AddReactions,
  ],

  async execute(ctx) {
    const action = ctx.getSubcommand();

    // ── create ───────────────────────────────────────────────────────────────
    if (action === 'create') {
      const channel = ctx.getChannel('channel', true);
      const title = ctx.getString('title', true);
      const description = ctx.getString('description') ?? 'React below to pick up a role.';

      const me = ctx.guild.members.me;
      if (!channel.permissionsFor(me)?.has(PermissionsBitField.Flags.SendMessages)) {
        throw new UserError(`I cannot post in ${channel}.`);
      }

      const panel = await channel.send({
        embeds: [
          embeds
            .info(description, truncate(title, 250))
            .setFooter({ text: 'React to get the role · remove your reaction to drop it' }),
        ],
      });

      reactionRoles.replace(panel.id, {
        guildId: ctx.guild.id,
        channelId: channel.id,
        roles: {},
      });

      return ctx.reply({
        embeds: [
          embeds
            .success(`Panel posted in ${channel}.`)
            .addFields({
              name: 'Next step',
              value:
                `Bind emoji to roles with:\n` +
                `\`/reactionrole add message_id:${panel.id} emoji:🎮 role:@Gamer\``,
            })
            .setFooter({ text: `Message ID: ${panel.id}` }),
        ],
      });
    }

    // ── list ─────────────────────────────────────────────────────────────────
    if (action === 'list') {
      const mine = reactionRoles
        .entries()
        .filter(([, value]) => value?.guildId === ctx.guild.id);

      if (!mine.length) {
        return ctx.reply({
          embeds: [
            embeds.info('No reaction-role panels yet. Create one with `/reactionrole create`.'),
          ],
        });
      }

      const blocks = mine.map(([messageId, value]) => {
        const bindings = Object.entries(value.roles ?? {});
        const lines = bindings.length
          ? bindings
              .map(([emoji, roleId]) => {
                const display = /^\d+$/.test(emoji) ? `<:e:${emoji}>` : emoji;
                return `${display} → <@&${roleId}>`;
              })
              .join('\n')
          : '_no bindings yet_';
        return `**<#${value.channelId}>** · \`${messageId}\`\n${lines}`;
      });

      return ctx.reply({
        embeds: [embeds.info(truncate(blocks.join('\n\n'), 3800), '🎭 Reaction-role panels')],
      });
    }

    // ── add / remove ─────────────────────────────────────────────────────────
    const messageId = ctx.getString('message_id', true).trim();
    const emojiKeyValue = parseEmojiInput(ctx.getString('emoji', true));

    const binding = reactionRoles.has(messageId) ? reactionRoles.get(messageId) : null;
    if (!binding) {
      throw new UserError(
        'That message is not a reaction-role panel. Create one with `/reactionrole create`, ' +
          'or check the message ID.',
      );
    }

    await ctx.deferReply();
    const message = await findMessage(ctx.guild, messageId);

    if (action === 'remove') {
      if (!binding.roles?.[emojiKeyValue]) {
        throw new UserError('That emoji is not bound on that panel.');
      }
      delete binding.roles[emojiKeyValue];
      reactionRoles.replace(messageId, binding);

      await message?.reactions.cache.get(emojiKeyValue)?.remove().catch(() => {});

      return ctx.editReply({ embeds: [embeds.success('Binding removed.')] });
    }

    // add
    const role = ctx.getRole('role', true);
    const me = ctx.guild.members.me;

    if (role.position >= me.roles.highest.position) {
      throw new UserError(
        `I cannot assign **${role.name}** — move my role above it in Server Settings → Roles.`,
      );
    }
    if (role.managed) {
      throw new UserError(`**${role.name}** is managed by an integration and cannot be assigned.`);
    }
    if (Object.keys(binding.roles ?? {}).length >= MAX_BINDINGS) {
      throw new UserError(`A panel can hold at most ${MAX_BINDINGS} bindings.`);
    }

    // React first: if the emoji is invalid or from a server we're not in, this
    // throws before we persist a binding nobody can ever trigger.
    if (!message) {
      throw new UserError('I could not find that message. Is it in a channel I can read?');
    }
    try {
      await message.react(ctx.getString('emoji', true).trim());
    } catch {
      throw new UserError(
        'I could not react with that emoji. Custom emoji only work if I am in the server they come from.',
      );
    }

    binding.roles = { ...(binding.roles ?? {}), [emojiKeyValue]: role.id };
    reactionRoles.replace(messageId, binding);

    return ctx.editReply({
      embeds: [
        embeds.success(
          `Reacting with ${ctx.getString('emoji', true)} on that panel now grants ${role}.`,
        ),
      ],
    });
  },
};
