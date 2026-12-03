'use strict';

const { SlashCommandBuilder, PermissionsBitField } = require('discord.js');
const embeds = require('../../core/embeds');
const { truncate, timestamp, chunk } = require('../../core/util');
const { UserError } = require('../../core/errors');

const CUSTOM_EMOJI = /<(a)?:(\w{2,32}):(\d{17,20})>/;
const NAME_RULE = /^\w{2,32}$/;

/** Pull the id, name and animated flag out of a written-out custom emoji. */
function parse(input) {
  const match = input.trim().match(CUSTOM_EMOJI);
  if (!match) {
    throw new UserError(
      'That is not a custom emoji. Built-in emoji have nothing to show — paste one like `<:name:12345>`, or just type it.',
    );
  }
  const [, animated, name, id] = match;
  return {
    id,
    name,
    animated: Boolean(animated),
    url: `https://cdn.discordapp.com/emojis/${id}.${animated ? 'gif' : 'png'}?size=256`,
  };
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('emoji')
    .setDescription('Look at a custom emoji, or copy one into this server')
    .addSubcommand((s) =>
      s
        .setName('info')
        .setDescription('Details about a custom emoji')
        .addStringOption((o) =>
          o.setName('emoji').setDescription('The emoji itself').setRequired(true),
        ),
    )
    .addSubcommand((s) =>
      s
        .setName('steal')
        .setDescription('Add a custom emoji from another server to this one')
        .addStringOption((o) =>
          o.setName('emoji').setDescription('The emoji itself').setRequired(true),
        )
        .addStringOption((o) => o.setName('name').setDescription('Rename it (2-32 characters)')),
    )
    .addSubcommand((s) => s.setName('list').setDescription('Every custom emoji in this server')),

  category: 'utility',
  cooldown: 3,

  async execute(ctx) {
    switch (ctx.getSubcommand()) {
      case 'info': {
        const emoji = parse(ctx.getString('emoji', true));
        const embed = embeds
          .info(null, `:${emoji.name}:`)
          .setThumbnail(emoji.url)
          .addFields(
            { name: 'Name', value: `\`${emoji.name}\``, inline: true },
            { name: 'Animated', value: emoji.animated ? 'Yes' : 'No', inline: true },
            { name: 'ID', value: `\`${emoji.id}\``, inline: true },
            { name: 'In this server', value: ctx.guild.emojis.cache.has(emoji.id) ? 'Yes' : 'No', inline: true },
            { name: 'Image', value: `[Open](${emoji.url})`, inline: true },
          );
        return ctx.reply({ embeds: [embed] });
      }

      case 'steal': {
        // Checked here rather than on the command so info and list stay open.
        if (!ctx.member.permissions.has(PermissionsBitField.Flags.ManageGuildExpressions)) {
          throw new UserError('You need **Manage Expressions** to add emoji.');
        }
        if (!ctx.guild.members.me.permissions.has(PermissionsBitField.Flags.ManageGuildExpressions)) {
          throw new UserError('I need **Manage Expressions** to add emoji here.');
        }

        const emoji = parse(ctx.getString('emoji', true));
        const name = ctx.getString('name') ?? emoji.name;

        if (!NAME_RULE.test(name)) {
          throw new UserError('An emoji name must be 2-32 characters, letters, numbers or underscores.');
        }
        if (ctx.guild.emojis.cache.has(emoji.id)) {
          throw new UserError('That emoji already lives in this server.');
        }

        await ctx.deferReply();

        try {
          const created = await ctx.guild.emojis.create({ attachment: emoji.url, name });
          return ctx.editReply({
            embeds: [embeds.success(`Added ${created} as \`:${created.name}:\`.`)],
          });
        } catch (err) {
          // The usual causes are a full emoji list or a file over the size cap.
          throw new UserError(`Discord refused that emoji: ${err.message}`);
        }
      }

      default: {
        const all = [...ctx.guild.emojis.cache.values()];
        if (!all.length) throw new UserError('This server has no custom emoji yet.');

        const embed = embeds.info(null, `😀 Emoji in ${ctx.guild.name}`).setFooter({
          text: `${all.length} total · ${all.filter((e) => e.animated).length} animated`,
        });

        for (const group of chunk(all, 20).slice(0, 5)) {
          embed.addFields({
            name: '\u200b',
            value: truncate(group.map((e) => e.toString()).join(' '), 1000),
          });
        }

        return ctx.reply({ embeds: [embed] });
      }
    }
  },
};
