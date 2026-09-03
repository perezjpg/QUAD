'use strict';

const { SlashCommandBuilder, PermissionsBitField } = require('discord.js');
const config = require('../../config');
const embeds = require('../../core/embeds');
const { auditReason, logAction } = require('../../services/moderation');
const { UserError } = require('../../core/errors');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('role')
    .setDescription('Give or take a role')
    .addSubcommand((s) =>
      s
        .setName('add')
        .setDescription('Give a role to a member')
        .addUserOption((o) => o.setName('member').setDescription('Who').setRequired(true))
        .addRoleOption((o) => o.setName('role').setDescription('Which role').setRequired(true)),
    )
    .addSubcommand((s) =>
      s
        .setName('remove')
        .setDescription('Take a role away from a member')
        .addUserOption((o) => o.setName('member').setDescription('Who').setRequired(true))
        .addRoleOption((o) => o.setName('role').setDescription('Which role').setRequired(true)),
    ),

  category: 'moderation',
  userPermissions: [PermissionsBitField.Flags.ManageRoles],
  botPermissions: [PermissionsBitField.Flags.ManageRoles],

  async execute(ctx) {
    const action = ctx.getSubcommand();
    const target = ctx.getMember('member');
    const role = ctx.getRole('role', true);

    if (!target) throw new UserError('That member is not in this server.');

    const me = ctx.guild.members.me;
    if (role.position >= me.roles.highest.position) {
      throw new UserError(
        `I cannot manage **${role.name}** — it sits at or above my highest role. ` +
          'Move my role up in Server Settings → Roles.',
      );
    }
    if (
      ctx.user.id !== ctx.guild.ownerId &&
      role.position >= ctx.member.roles.highest.position
    ) {
      throw new UserError(`You cannot manage **${role.name}** — it is at or above your own rank.`);
    }
    if (role.managed) {
      throw new UserError(`**${role.name}** is managed by an integration and cannot be assigned.`);
    }

    const has = target.roles.cache.has(role.id);

    if (action === 'add') {
      if (has) throw new UserError(`**${target.user.tag}** already has ${role}.`);
      await target.roles.add(role, auditReason(ctx, 'Role added'));
    } else {
      if (!has) throw new UserError(`**${target.user.tag}** does not have ${role}.`);
      await target.roles.remove(role, auditReason(ctx, 'Role removed'));
    }

    await logAction(ctx, {
      action: action === 'add' ? 'Role added' : 'Role removed',
      target,
      reason: `${action === 'add' ? 'Gave' : 'Took'} ${role.name}`,
      color: action === 'add' ? config.colors.success : config.colors.warning,
    });

    return ctx.reply({
      embeds: [
        embeds.success(
          action === 'add'
            ? `Gave ${role} to **${target.user.tag}**.`
            : `Removed ${role} from **${target.user.tag}**.`,
        ),
      ],
    });
  },
};
