'use strict';

const { SlashCommandBuilder, PermissionsBitField, ChannelType } = require('discord.js');
const embeds = require('../../core/embeds');
const { UserError } = require('../../core/errors');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('say')
    .setDescription('Send a message as the bot')
    .addStringOption((o) =>
      o.setName('message').setDescription('What to send').setRequired(true),
    )
    .addChannelOption((o) =>
      o
        .setName('channel')
        .setDescription('Where to send it (defaults to here)')
        .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement),
    )
    .addBooleanOption((o) => o.setName('embed').setDescription('Send it inside an embed')),

  aliases: ['echo'],
  category: 'utility',
  greedy: 'message',
  // Restricted: anything that speaks as the bot is a spoofing tool otherwise.
  userPermissions: [PermissionsBitField.Flags.ManageMessages],

  async execute(ctx) {
    const message = ctx.getString('message', true);
    const channel = ctx.getChannel('channel') ?? ctx.channel;
    const asEmbed = ctx.getBoolean('embed') ?? false;

    const me = ctx.guild.members.me;
    if (!channel.permissionsFor(me)?.has(PermissionsBitField.Flags.SendMessages)) {
      throw new UserError(`I cannot post in ${channel}.`);
    }
    if (!channel.permissionsFor(ctx.member)?.has(PermissionsBitField.Flags.SendMessages)) {
      throw new UserError(`You cannot post in ${channel}, so I won't do it for you.`);
    }

    const payload = asEmbed
      ? {
          embeds: [
            embeds.info(message).setFooter({ text: `Sent by ${ctx.user.tag}` }),
          ],
        }
      : { content: message, allowedMentions: { parse: [] } };

    await channel.send(payload);

    return ctx.reply({
      embeds: [embeds.success(`Sent to ${channel}.`)],
      ephemeral: true,
    });
  },
};
