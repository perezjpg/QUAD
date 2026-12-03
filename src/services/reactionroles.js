'use strict';

const { PermissionsBitField } = require('discord.js');
const { reactionRoles } = require('../core/store');
const { isEnabled } = require('../core/modules');
const logger = require('../core/logger');

/** Custom emoji are keyed by ID; unicode emoji by the character itself. */
function emojiKey(emoji) {
  return emoji.id ?? emoji.name;
}

/** Parse `<:name:id>`, `<a:name:id>` or a raw unicode emoji into a storage key. */
function parseEmojiInput(input) {
  const custom = String(input).match(/^<a?:\w+:(\d{15,25})>$/);
  if (custom) return custom[1];
  return String(input).trim();
}

/** Shared by the add and remove events. */
async function handleReaction(reaction, user, client, shouldAdd) {
  if (user.bot) return;

  try {
    if (reaction.partial) await reaction.fetch();
    if (!isEnabled(reaction.message.guildId, 'nexus')) return;
    if (reaction.message.partial) await reaction.message.fetch();
  } catch {
    return; // message deleted, or we cannot see it
  }

  const binding = reactionRoles.get(reaction.message.id);
  if (!binding?.roles) return;

  const roleId = binding.roles[emojiKey(reaction.emoji)];
  if (!roleId) return;

  const guild = reaction.message.guild ?? client.guilds.cache.get(binding.guildId);
  if (!guild) return;

  const role = guild.roles.cache.get(roleId);
  if (!role) {
    logger.debug(`Reaction role ${roleId} no longer exists; dropping the binding.`);
    delete binding.roles[emojiKey(reaction.emoji)];
    reactionRoles.replace(reaction.message.id, binding);
    return;
  }

  const me = guild.members.me;
  if (!me.permissions.has(PermissionsBitField.Flags.ManageRoles)) {
    logger.warn(`Reaction roles need Manage Roles in ${guild.name}.`);
    return;
  }
  if (role.position >= me.roles.highest.position) {
    logger.warn(
      `Cannot assign "${role.name}" in ${guild.name}: my highest role must sit above it.`,
    );
    return;
  }

  const member = await guild.members.fetch(user.id).catch(() => null);
  if (!member) return;

  try {
    if (shouldAdd) await member.roles.add(role, 'Reaction role');
    else await member.roles.remove(role, 'Reaction role');
  } catch (err) {
    logger.debug(`Reaction role update failed for ${user.tag}: ${err.message}`);
  }
}

module.exports = { handleReaction, emojiKey, parseEmojiInput };
