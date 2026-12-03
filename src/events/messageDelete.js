'use strict';

const { Events } = require('discord.js');
const config = require('../config');
const embeds = require('../core/embeds');
const { sendLog } = require('../services/modlog');
const { truncate } = require('../core/util');
const { reactionRoles } = require('../core/store');
const snipes = require('../core/snipes');

module.exports = {
  name: Events.MessageDelete,

  async execute(message) {
    // Clean up any reaction-role panel that lived on this message.
    if (reactionRoles.has(message.id)) reactionRoles.delete(message.id);

    if (!message.guild || message.partial) return;
    if (message.author?.bot) return;

    snipes.addDeleted(message.channel.id, {
      content: message.content,
      authorId: message.author.id,
      authorTag: message.author.tag,
      authorAvatar: message.author.displayAvatarURL(),
      attachments: message.attachments.map((a) => a.name),
    });

    const embed = embeds
      .blank(config.colors.error)
      .setAuthor({
        name: `Message deleted in #${message.channel.name}`,
        iconURL: message.author?.displayAvatarURL(),
      })
      .setDescription(
        message.content ? truncate(message.content, 1000) : '_No text content (embed or file)._',
      )
      .addFields({ name: 'Author', value: `${message.author} · \`${message.author.tag}\`` })
      .setFooter({ text: `Message ID: ${message.id}` })
      .setTimestamp();

    if (message.attachments.size) {
      embed.addFields({
        name: `Attachments (${message.attachments.size})`,
        value: truncate(message.attachments.map((a) => a.name).join(', '), 500),
      });
    }

    await sendLog(message.guild, embed, 'messages');
  },
};
