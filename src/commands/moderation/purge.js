'use strict';

const { SlashCommandBuilder, PermissionsBitField } = require('discord.js');
const config = require('../../config');
const embeds = require('../../core/embeds');
const { sendLog } = require('../../services/modlog');
const { UserError } = require('../../core/errors');

const TWO_WEEKS = 14 * 24 * 60 * 60 * 1000;
const LINK = /https?:\/\/\S+|discord\.gg\/\S+/i;

/** The `only` filters. */
const ONLY = {
  bots: (m) => m.author.bot,
  humans: (m) => !m.author.bot,
  links: (m) => LINK.test(m.content),
  files: (m) => m.attachments.size > 0,
  embeds: (m) => m.embeds.length > 0,
};

module.exports = {
  data: new SlashCommandBuilder()
    .setName('purge')
    .setDescription('Bulk-delete recent messages in this channel')
    .addIntegerOption((o) =>
      o
        .setName('amount')
        .setDescription('How many messages to scan (1-100)')
        .setRequired(true)
        .setMinValue(1)
        .setMaxValue(100),
    )
    .addStringOption((o) =>
      o
        .setName('only')
        .setDescription('Only delete one kind of message')
        .addChoices(
          { name: 'Bots', value: 'bots' },
          { name: 'Humans', value: 'humans' },
          { name: 'Links', value: 'links' },
          { name: 'Images and files', value: 'files' },
          { name: 'Embeds', value: 'embeds' },
        ),
    )
    .addUserOption((o) =>
      o.setName('from').setDescription('Only delete messages from this member'),
    )
    .addStringOption((o) =>
      o.setName('contains').setDescription('Only delete messages containing this text'),
    ),

  aliases: ['clean', 'prune'],
  category: 'moderation',
  greedy: 'contains',
  cooldown: 5,
  userPermissions: [PermissionsBitField.Flags.ManageMessages],
  botPermissions: [
    PermissionsBitField.Flags.ManageMessages,
    PermissionsBitField.Flags.ReadMessageHistory,
  ],

  async execute(ctx) {
    const amount = ctx.getInteger('amount', true);
    const from = ctx.getUser('from');
    const contains = ctx.getString('contains');
    const only = ctx.getString('only');

    await ctx.deferReply({ ephemeral: true });

    const fetched = await ctx.channel.messages.fetch({ limit: amount });
    const cutoff = Date.now() - TWO_WEEKS;

    const targets = fetched.filter((message) => {
      // Discord refuses to bulk-delete anything older than 14 days.
      if (message.createdTimestamp < cutoff) return false;
      if (message.pinned) return false;
      if (from && message.author.id !== from.id) return false;
      if (contains && !message.content.toLowerCase().includes(contains.toLowerCase())) return false;
      if (only && !ONLY[only](message)) return false;
      return true;
    });

    if (!targets.size) {
      throw new UserError(
        'Nothing matched. Note that pinned messages and anything older than 14 days are skipped.',
      );
    }

    const deleted = await ctx.channel.bulkDelete(targets, true);

    const filters = [
      only ? `only ${only}` : null,
      from ? `from ${from.tag}` : null,
      contains ? `containing "${contains}"` : null,
    ].filter(Boolean);

    await sendLog(
      ctx.guild,
      embeds
        .blank(config.colors.error)
        .setAuthor({ name: 'Messages purged', iconURL: ctx.user.displayAvatarURL() })
        .addFields(
          { name: 'Channel', value: `${ctx.channel}`, inline: true },
          { name: 'Deleted', value: String(deleted.size), inline: true },
          { name: 'Moderator', value: `${ctx.user} · \`${ctx.user.tag}\`` },
          ...(filters.length ? [{ name: 'Filters', value: filters.join(', ') }] : []),
        )
        .setTimestamp(),
    );

    const skipped = targets.size - deleted.size;
    return ctx.editReply({
      embeds: [
        embeds.success(
          `Deleted **${deleted.size}** message${deleted.size === 1 ? '' : 's'}` +
            (filters.length ? ` ${filters.join(' and ')}` : '') +
            '.' +
            (skipped > 0 ? `\n_${skipped} were too old to bulk-delete._` : ''),
        ),
      ],
      ephemeral: true,
    });
  },
};
