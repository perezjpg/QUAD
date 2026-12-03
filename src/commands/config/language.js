'use strict';

const { SlashCommandBuilder, PermissionsBitField } = require('discord.js');
const embeds = require('../../core/embeds');
const { guilds } = require('../../core/store');
const { t, localeFor, isSupported, discordLocalizations, LOCALE_META } = require('../../core/i18n');

const builder = new SlashCommandBuilder()
  .setName('language')
  .setDescription('Change the language this server speaks')
  .addStringOption((o) =>
    o
      .setName('language')
      .setDescription('Which language to use')
      .addChoices(
        ...Object.entries(LOCALE_META).map(([code, meta]) => ({
          name: `${meta.flag} ${meta.label}`,
          value: code,
        })),
      ),
  );

// Discord shows each viewer the entry matching their own client language, so
// a Spanish member sees /idioma without anyone changing a setting.
const nameLocales = discordLocalizations('language.name');
const descriptionLocales = discordLocalizations('language.description');
if (nameLocales) builder.setNameLocalizations(nameLocales);
if (descriptionLocales) builder.setDescriptionLocalizations(descriptionLocales);

module.exports = {
  data: builder,

  aliases: ['lang', 'idioma'],
  category: 'config',
  cooldown: 5,
  userPermissions: [PermissionsBitField.Flags.ManageGuild],

  async execute(ctx) {
    const current = localeFor(ctx.guild.id);
    const chosen = ctx.getString('language');

    // No argument just reports where things stand.
    if (!chosen) {
      const options = Object.entries(LOCALE_META)
        .map(([code, meta]) => `${meta.flag} **${meta.label}** — \`/language ${code}\``)
        .join('\n');

      return ctx.reply({
        embeds: [
          embeds
            .info(
              `${t(current, 'language.current', { language: LOCALE_META[current].label })}\n\n${options}`,
              '🌐 Language',
            )
            .setFooter({ text: t(current, 'language.note') }),
        ],
      });
    }

    if (!isSupported(chosen)) {
      // Unreachable through the picker, but prefix commands accept free text.
      return ctx.reply({
        embeds: [embeds.error(`Unknown language \`${chosen}\`.`)],
        ephemeral: true,
      });
    }

    if (chosen === current) {
      return ctx.reply({
        embeds: [
          embeds.info(t(current, 'language.unchanged', { language: LOCALE_META[current].label })),
        ],
      });
    }

    guilds.set(ctx.guild.id, { locale: chosen });

    // Confirm in the new language — the change should be visible immediately.
    return ctx.reply({
      embeds: [
        embeds
          .success(
            t(chosen, 'language.changed', { language: LOCALE_META[chosen].label }),
            `${LOCALE_META[chosen].flag} ${LOCALE_META[chosen].label}`,
          )
          .setFooter({ text: t(chosen, 'language.note') }),
      ],
    });
  },
};
