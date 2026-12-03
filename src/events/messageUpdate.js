'use strict';

const { Events } = require('discord.js');
const config = require('../config');
const embeds = require('../core/embeds');
const { sendLog } = require('../services/modlog');
const { truncate } = require('../core/util');
const snipes = require('../core/snipes');

module.exports = {
  name: Events.MessageUpdate,

  async execute(oldMessage, newMessage) {
    if (!newMessage.guild || newMessage.partial || oldMessage.partial) return;
    if (newMessage.author?.bot) return;
    // Link previews resolving count as an update; ignore those.
    if (oldMessage.content === newMessage.content) return;

    snipes.addEdited(newMessage.channel.id, {
      before: oldMessage.content,
      after: newMessage.content,
      authorId: newMessage.author.id,
      authorTag: newMessage.author.tag,
      authorAvatar: newMessage.author.displayAvatarURL(),
      url: newMessage.url,
    });

    const embed = embeds
      .blank(config.colors.warning)
      .setAuthor({
        name: `Message edited in #${newMessage.channel.name}`,
        iconURL: newMessage.author.displayAvatarURL(),
      })
      .addFields(
        { name: 'Before', value: truncate(oldMessage.content || '_empty_', 1000) },
        { name: 'After', value: truncate(newMessage.content || '_empty_', 1000) },
      )
      .addFields({
        name: 'Author',
        value: `${newMessage.author} · [jump to message](${newMessage.url})`,
      })
      .setFooter({ text: `Message ID: ${newMessage.id}` })
      .setTimestamp();

    await sendLog(newMessage.guild, embed, 'messages');
  },
};
