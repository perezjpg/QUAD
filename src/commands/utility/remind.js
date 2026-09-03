'use strict';

const { SlashCommandBuilder } = require('discord.js');
const embeds = require('../../core/embeds');
const reminders = require('../../services/reminders');
const { parseDuration, formatDuration, timestamp, truncate } = require('../../core/util');
const { UserError } = require('../../core/errors');

const MAX_PER_USER = 25;
const MAX_DELAY_SECONDS = 365 * 24 * 60 * 60;

module.exports = {
  data: new SlashCommandBuilder()
    .setName('remind')
    .setDescription('Have the bot ping you about something later')
    .addSubcommand((s) =>
      s
        .setName('set')
        .setDescription('Set a new reminder')
        .addStringOption((o) =>
          o.setName('when').setDescription('e.g. 10m, 2h30m, 1d').setRequired(true),
        )
        .addStringOption((o) =>
          o.setName('text').setDescription('What to remind you about').setRequired(true),
        ),
    )
    .addSubcommand((s) => s.setName('list').setDescription('Show your pending reminders'))
    .addSubcommand((s) =>
      s
        .setName('cancel')
        .setDescription('Cancel a reminder')
        .addStringOption((o) =>
          o.setName('id').setDescription('The reminder ID from /remind list').setRequired(true),
        ),
    ),

  aliases: ['reminder', 'remindme'],
  category: 'utility',
  greedy: { set: 'text' },
  guildOnly: false,

  async execute(ctx) {
    const action = ctx.getSubcommand();

    // ── set ──────────────────────────────────────────────────────────────────
    if (action === 'set') {
      const seconds = parseDuration(ctx.getString('when', true));
      const text = ctx.getString('text', true);

      if (!seconds || seconds <= 0) {
        throw new UserError('I could not read that delay. Try `10m`, `2h30m` or `1d`.');
      }
      if (seconds > MAX_DELAY_SECONDS) {
        throw new UserError('Reminders can be at most **one year** out.');
      }
      if (reminders.listFor(ctx.user.id).length >= MAX_PER_USER) {
        throw new UserError(
          `You already have ${MAX_PER_USER} pending reminders. Cancel one first with \`/remind cancel\`.`,
        );
      }

      const dueAt = Date.now() + seconds * 1000;
      const id = reminders.create({
        userId: ctx.user.id,
        guildId: ctx.guild?.id ?? null,
        channelId: ctx.channel.id,
        text: truncate(text, 1000),
        dueAt,
      });

      return ctx.reply({
        embeds: [
          embeds
            .success(`I'll remind you in **${formatDuration(seconds)}** (${timestamp(dueAt)}).`)
            .addFields({ name: 'Reminder', value: truncate(text, 500) })
            .setFooter({ text: `ID: ${id} · cancel with /remind cancel ${id}` }),
        ],
      });
    }

    // ── list ─────────────────────────────────────────────────────────────────
    if (action === 'list') {
      const mine = reminders.listFor(ctx.user.id);
      if (!mine.length) {
        return ctx.reply({
          embeds: [embeds.info('You have no pending reminders. Set one with `/remind set`.')],
        });
      }

      return ctx.reply({
        embeds: [
          embeds.info(
            mine
              .map((r) => `\`${r.id}\` — ${timestamp(r.dueAt)}\n${truncate(r.text, 100)}`)
              .join('\n\n'),
            `⏰ Your reminders (${mine.length})`,
          ),
        ],
        ephemeral: true,
      });
    }

    // ── cancel ───────────────────────────────────────────────────────────────
    const id = ctx.getString('id', true).trim();
    if (!reminders.cancel(id, ctx.user.id)) {
      throw new UserError(`No reminder of yours with ID \`${id}\`. Check \`/remind list\`.`);
    }

    return ctx.reply({ embeds: [embeds.success(`Cancelled reminder \`${id}\`.`)] });
  },
};
