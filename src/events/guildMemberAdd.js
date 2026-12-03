'use strict';

const { Events, PermissionsBitField } = require('discord.js');
const config = require('../config');
const embeds = require('../core/embeds');
const logger = require('../core/logger');
const { guilds } = require('../core/store');
const { formatTemplate } = require('../services/greetings');
const { sendLog } = require('../services/modlog');
const { isEnabled } = require('../core/modules');
const automod = require('../services/automod');
const { timestamp } = require('../core/util');

module.exports = {
  name: Events.GuildMemberAdd,

  async execute(member) {
    if (await automod.handleJoin(member)) return; // kicked by anti raid

    const settings = guilds.get(member.guild.id);
    const me = member.guild.members.me;
    const nexus = isEnabled(member.guild.id, 'nexus');

    // ── Welcome message ──────────────────────────────────────────────────────
    if (nexus && settings.welcomeChannel) {
      const channel =
        member.guild.channels.cache.get(settings.welcomeChannel) ??
        (await member.guild.channels.fetch(settings.welcomeChannel).catch(() => null));

      if (channel?.isTextBased() &&
          channel.permissionsFor(me)?.has(PermissionsBitField.Flags.SendMessages)) {
        const embed = embeds
          .blank(config.colors.success)
          .setDescription(formatTemplate(settings.welcomeMessage, member))
          .setThumbnail(member.user.displayAvatarURL({ size: 128 }))
          .setFooter({ text: `Member #${member.guild.memberCount}` });

        await channel.send({ content: `<@${member.id}>`, embeds: [embed] }).catch(() => {});
      } else {
        guilds.set(member.guild.id, { welcomeChannel: null });
      }
    }

    // ── Autorole ─────────────────────────────────────────────────────────────
    if (nexus && settings.autoRole) {
      const role = member.guild.roles.cache.get(settings.autoRole);

      if (!role) {
        guilds.set(member.guild.id, { autoRole: null });
      } else if (
        me.permissions.has(PermissionsBitField.Flags.ManageRoles) &&
        role.position < me.roles.highest.position
      ) {
        await member.roles
          .add(role, 'Autorole on join')
          .catch((err) => logger.debug(`Autorole failed in ${member.guild.id}: ${err.message}`));
      } else {
        logger.warn(
          `Cannot assign autorole "${role.name}" in ${member.guild.name}: ` +
            'my role must sit above it and I need Manage Roles.',
        );
      }
    }

    // ── Mod log ──────────────────────────────────────────────────────────────
    await sendLog(
      member.guild,
      embeds
        .blank(config.colors.success)
        .setAuthor({ name: 'Member joined', iconURL: member.user.displayAvatarURL() })
        .setDescription(`${member} · \`${member.user.tag}\``)
        .addFields({
          name: 'Account created',
          value: timestamp(member.user.createdAt),
          inline: true,
        })
        .setFooter({ text: `ID: ${member.id}` })
        .setTimestamp(),
      'members',
    );
  },
};
