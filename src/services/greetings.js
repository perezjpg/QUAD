'use strict';

/**
 * Placeholders usable in welcome/goodbye messages.
 * Kept deliberately small so the /config help text can list them all.
 */
const PLACEHOLDERS = {
  '{user}': (member) => `<@${member.id}>`,
  '{username}': (member) => member.user.username,
  '{tag}': (member) => member.user.tag,
  '{displayname}': (member) => member.displayName ?? member.user.username,
  '{id}': (member) => member.id,
  '{server}': (member) => member.guild.name,
  '{membercount}': (member) => String(member.guild.memberCount),
};

const PLACEHOLDER_LIST = Object.keys(PLACEHOLDERS).join(', ');

function formatTemplate(template, member) {
  let output = String(template ?? '');
  for (const [token, resolve] of Object.entries(PLACEHOLDERS)) {
    if (!output.toLowerCase().includes(token)) continue;
    const pattern = new RegExp(token.replace(/[{}]/g, '\\$&'), 'gi');
    output = output.replace(pattern, () => resolve(member));
  }
  return output;
}

module.exports = { formatTemplate, PLACEHOLDERS, PLACEHOLDER_LIST };
