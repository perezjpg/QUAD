'use strict';

const { Events, PermissionsBitField } = require('discord.js');
const config = require('../config');
const embeds = require('../core/embeds');
const { guilds } = require('../core/store');
const { formatTemplate } = require('../services/greetings');
const { sendLog } = require('../services/modlog');
const { isEnabled } = require('../core/modules');
const { timestamp } = require('../core/util');

module.exports = {
  name: Events.GuildMemberRemove,

  async execute(member) {
    const settings = guilds.get(member.guild.id);
    const me = member.guild.members.me;

    if (settings.goodbyeChannel && isEnabled(member.guild.id, 'nexus')) {
      const channel =
        member.guild.channels.cache.get(settings.goodbyeChannel) ??
        (await member.guild.channels.fetch(settings.goodbyeChannel).catch(() => null));

      if (channel?.isTextBased() &&
          channel.permissionsFor(me)?.has(PermissionsBitField.Flags.SendMessages)) {
        const embed = embeds
          .blank(config.colors.warning)
          .setDescription(formatTemplate(settings.goodbyeMessage, member))
          .setThumbnail(member.user.displayAvatarURL({ size: 128 }));

        await channel.send({ embeds: [embed] }).catch(() => {});
      } else {
        guilds.set(member.guild.id, { goodbyeChannel: null });
      }
    }

    await sendLog(
      member.guild,
      embeds
        .blank(config.colors.warning)
        .setAuthor({ name: 'Member left', iconURL: member.user.displayAvatarURL() })
        .setDescription(`${member.user} · \`${member.user.tag}\``)
        .addFields({
          name: 'Joined',
          value: member.joinedAt ? timestamp(member.joinedAt) : 'Unknown',
          inline: true,
        })
        .setFooter({ text: `ID: ${member.id}` })
        .setTimestamp(),
      'members',
    );
  },
};
