'use strict';

const { SlashCommandBuilder } = require('discord.js');
const embeds = require('../../core/embeds');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('avatar')
    .setDescription('Show someone\'s avatar at full size')
    .addUserOption((o) => o.setName('member').setDescription('Who (defaults to you)'))
    .addBooleanOption((o) =>
      o.setName('server').setDescription('Show their server-specific avatar, if they have one'),
    ),

  aliases: ['pfp', 'av'],
  category: 'utility',

  async execute(ctx) {
    const user = ctx.getUser('member') ?? ctx.user;
    const member = ctx.getMember('member') ?? (user.id === ctx.user.id ? ctx.member : null);
    const preferServer = ctx.getBoolean('server') ?? false;

    const serverAvatar = member?.avatarURL({ size: 4096 });
    const url =
      (preferServer && serverAvatar) || serverAvatar || user.displayAvatarURL({ size: 4096 });

    const links = ['png', 'jpg', 'webp']
      .map((ext) => `[${ext}](${url.replace(/\.(png|jpg|webp|gif)/, `.${ext}`)})`)
      .join(' · ');

    const embed = embeds
      .info(links, `${user.tag}'s avatar`)
      .setImage(url)
      .setFooter({
        text: serverAvatar
          ? 'This member has a server-specific avatar.'
          : `Requested by ${ctx.user.tag}`,
      });

    return ctx.reply({ embeds: [embed] });
  },
};
