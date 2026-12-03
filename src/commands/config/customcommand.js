'use strict';

const { SlashCommandBuilder, PermissionsBitField } = require('discord.js');
const config = require('../../config');
const embeds = require('../../core/embeds');
const { guilds } = require('../../core/store');
const { UserError } = require('../../core/errors');
const { truncate } = require('../../core/util');
const { findCommand } = require('../../handlers/commands');
const { PLACEHOLDER_LIST } = require('../../services/greetings');
const custom = require('../../services/customcommands');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('customcommand')
    .setDescription('Make your own text commands that reply with a saved message')
    .addSubcommand((s) =>
      s
        .setName('add')
        .setDescription('Create a custom command, or change an existing one')
        .addStringOption((o) =>
          o.setName('name').setDescription('What people type after the prefix').setRequired(true),
        )
        .addStringOption((o) =>
          o
            .setName('response')
            .setDescription(truncate(`What the bot replies. Supports ${PLACEHOLDER_LIST}`, 100))
            .setRequired(true),
        ),
    )
    .addSubcommand((s) =>
      s
        .setName('remove')
        .setDescription('Delete a custom command')
        .addStringOption((o) =>
          o.setName('name').setDescription('The command to delete').setRequired(true),
        ),
    )
    .addSubcommand((s) =>
      s.setName('list').setDescription('Show every custom command in this server'),
    ),

  aliases: ['cc'],
  category: 'config',
  greedy: { add: 'response' },
  userPermissions: [PermissionsBitField.Flags.ManageGuild],

  async execute(ctx) {
    const action = ctx.getSubcommand();
    const guildId = ctx.guild.id;
    const prefix = guilds.get(guildId).prefix || config.defaultPrefix;

    if (action === 'list') {
      const names = Object.keys(custom.list(guildId)).sort();
      if (!names.length) {
        return ctx.reply({
          embeds: [embeds.info('No custom commands yet. Make one with `/customcommand add`.')],
        });
      }
      return ctx.reply({
        embeds: [
          embeds
            .info(truncate(names.map((n) => `\`${n}\``).join(', '), 3800), '📝 Custom commands')
            .setFooter({ text: `${names.length}/${custom.MAX_PER_GUILD}` }),
        ],
      });
    }

    const name = custom.normalizeName(ctx.getString('name', true));

    if (action === 'remove') {
      if (!custom.remove(guildId, name)) throw new UserError(`There is no custom command \`${name}\`.`);
      return ctx.reply({ embeds: [embeds.success(`Deleted \`${name}\`.`)] });
    }

    // add
    const existed = Boolean(custom.find(guildId, name));
    const error = custom.add(
      guildId,
      name,
      ctx.getString('response', true),
      ctx.user.id,
      (key) => Boolean(findCommand(ctx.client, key)),
    );
    if (error) throw new UserError(error);

    return ctx.reply({
      embeds: [
        embeds.success(
          `${existed ? 'Updated' : 'Created'} \`${name}\`. Type \`${prefix}${name}\` to use it.`,
        ),
      ],
    });
  },
};
