'use strict';

const { SlashCommandBuilder, PermissionsBitField } = require('discord.js');
const embeds = require('../../core/embeds');
const { requireVoice } = require('../../music/manager');
const { UserError } = require('../../core/errors');
const { speakable, MAX_CHARS } = require('../../services/tts');
const { t, discordLocalizations, LOCALE_META, DEFAULT_LOCALE } = require('../../core/i18n');
const { truncate } = require('../../core/util');

const builder = new SlashCommandBuilder()
  .setName('tts')
  .setDescription(t(DEFAULT_LOCALE, 'tts.description'))
  .addStringOption((o) => {
    o.setName('text')
      .setDescription(t(DEFAULT_LOCALE, 'tts.optionTextDescription'))
      .setRequired(true)
      .setMaxLength(MAX_CHARS);

    const localized = discordLocalizations('tts.optionTextDescription');
    if (localized) o.setDescriptionLocalizations(localized);
    return o;
  })
  .addStringOption((o) =>
    o
      .setName('voice')
      .setDescription('Speak in a different language than this server’s')
      .addChoices(
        ...Object.entries(LOCALE_META).map(([code, meta]) => ({
          name: `${meta.flag} ${meta.label}`,
          value: code,
        })),
      ),
  );

const descriptions = discordLocalizations('tts.description');
if (descriptions) builder.setDescriptionLocalizations(descriptions);

module.exports = {
  data: builder,

  aliases: ['say-out-loud', 'speak'],
  category: 'music',
  greedy: 'text',
  cooldown: 10,
  botPermissions: [PermissionsBitField.Flags.Connect, PermissionsBitField.Flags.Speak],

  async execute(ctx) {
    const raw = ctx.getString('text', true);
    const clean = speakable(raw);

    // Sanitising can empty a message that was nothing but mentions or a link.
    if (!clean) throw new UserError(ctx.t('tts.empty'));
    if (clean.length > MAX_CHARS) {
      throw new UserError(ctx.t('tts.tooLong', { max: MAX_CHARS }));
    }

    const voiceChannel = requireVoice(ctx);
    const locale = ctx.getString('voice') ?? ctx.locale;
    const lang = LOCALE_META[locale]?.tts ?? 'en';

    await ctx.deferReply();

    const player = await ctx.client.music.getOrCreate(ctx.guild, voiceChannel, ctx.channel);

    let resumedMusic = false;
    try {
      resumedMusic = await player.speak(clean, lang);
    } catch (err) {
      if (err instanceof UserError) throw err;
      throw new UserError(ctx.t('tts.failed'));
    }

    const embed = embeds
      .music(`🗣️ “${truncate(clean, 300)}”`)
      .setFooter({
        text: resumedMusic
          ? ctx.t('tts.musicPaused')
          : ctx.t('tts.speaking', { channel: voiceChannel.name }),
      });

    return ctx.editReply({ embeds: [embed] });
  },
};
