'use strict';

const { SlashCommandBuilder, PermissionsBitField } = require('discord.js');
const embeds = require('../../core/embeds');
const markov = require('../../services/markov');
const { UserError } = require('../../core/errors');
const { t, discordLocalizations, DEFAULT_LOCALE } = require('../../core/i18n');

const builder = new SlashCommandBuilder()
  .setName('imitate')
  .setDescription(t(DEFAULT_LOCALE, 'markov.description'))
  .addSubcommand((s) =>
    s
      .setName('someone')
      .setDescription('Say something spliced from this server’s chat')
      .addUserOption((o) =>
        o.setName('member').setDescription('Imitate one person instead of everyone'),
      ),
  )
  .addSubcommand((s) =>
    s.setName('stats').setDescription('How much material I have to work with'),
  )
  .addSubcommand((s) =>
    s
      .setName('forget')
      .setDescription('Wipe what I have learned from you')
      .addUserOption((o) =>
        o.setName('member').setDescription('Someone else (needs Manage Server)'),
      ),
  );

const descriptions = discordLocalizations('markov.description');
if (descriptions) builder.setDescriptionLocalizations(descriptions);

module.exports = {
  data: builder,

  aliases: ['mimic', 'say-something'],
  category: 'fun',
  cooldown: 5,

  async execute(ctx) {
    const target = ctx.getUser('member');

    switch (ctx.getSubcommand()) {
      // ── stats ───────────────────────────────────────────────────────────────
      case 'stats': {
        const all = markov.stats(ctx.guild.id);
        const embed = embeds
          .info(
            ctx.t('markov.corpusStats', {
              lines: all.lines.toLocaleString(),
              words: all.words.toLocaleString(),
              capacity: all.capacity.toLocaleString(),
            }),
            '🧠 Memory',
          )
          .setFooter({ text: ctx.t('markov.privacy') });

        if (target) {
          const theirs = markov.stats(ctx.guild.id, target.id);
          embed.addFields({
            name: target.username,
            value: `**${theirs.lines.toLocaleString()}** lines · **${theirs.words.toLocaleString()}** words`,
          });
        }
        return ctx.reply({ embeds: [embed] });
      }

      // ── forget ──────────────────────────────────────────────────────────────
      case 'forget': {
        const wiping = target ?? ctx.user;

        // Anyone may erase themselves; erasing someone else is a mod action.
        if (
          wiping.id !== ctx.user.id &&
          !ctx.member.permissions.has(PermissionsBitField.Flags.ManageGuild)
        ) {
          throw new UserError('You can only erase your own messages, unless you manage the server.');
        }

        const removed = markov.forget(ctx.guild.id, wiping.id);
        return ctx.reply({
          embeds: [
            embeds.success(
              removed
                ? ctx.t('markov.forgot', { count: removed.toLocaleString() })
                : ctx.t('markov.forgotNothing'),
            ),
          ],
          ephemeral: true,
        });
      }

      // ── someone ─────────────────────────────────────────────────────────────
      default: {
        const line = markov.generate(ctx.guild.id, { authorId: target?.id ?? null });

        if (!line) {
          const have = markov.stats(ctx.guild.id, target?.id ?? null).lines;
          throw new UserError(
            target
              ? ctx.t('markov.notEnoughFrom', {
                  name: target.username,
                  have,
                  need: markov.MIN_LINES,
                })
              : ctx.t('markov.notEnough'),
          );
        }

        const embed = embeds
          .info(line, target ? ctx.t('markov.soundsLike', { name: target.username }) : undefined)
          .setFooter({
            text: target
              ? `Spliced from ${target.username}'s messages`
              : ctx.t('markov.overheard', { server: ctx.guild.name }),
          });

        if (target) embed.setThumbnail(target.displayAvatarURL());

        // Never ping anyone with text the bot did not write itself.
        return ctx.reply({ embeds: [embed], allowedMentions: { parse: [] } });
      }
    }
  },
};
