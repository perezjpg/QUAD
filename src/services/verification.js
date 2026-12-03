'use strict';

/**
 * The verification panel. Its button lives on a normal message, so it is
 * handled here from interactionCreate and keeps working after restarts.
 */
const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  MessageFlags,
  ModalBuilder,
  PermissionsBitField,
  TextInputBuilder,
  TextInputStyle,
} = require('discord.js');
const config = require('../config');
const embeds = require('../core/embeds');
const { verified } = require('../core/store');
const { isEnabled } = require('../core/modules');
const { timestamp } = require('../core/util');
const shield = require('./shield');
const { sendLog } = require('./modlog');

const CAPTCHA_MS = 5 * 60_000;
const pending = new Map(); // guild:user → { answer, expires }

function panel(guild, { title, text } = {}) {
  return {
    embeds: [
      embeds
        .info(
          text ||
            'Press **Verify** to get access to the rest of the server.\n' +
              'It only takes a second and keeps bots and raiders out.',
          title || `🛡️ Welcome to ${guild.name}`,
        )
        .setFooter({ text: 'Protected by QUAD SHIELD' }),
    ],
    components: [
      new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId('verify:start').setLabel('Verify').setEmoji('✅').setStyle(ButtonStyle.Success),
      ),
    ],
  };
}

/** Why the bot could not hand out this role, or null when it can. */
function roleProblem(guild, role) {
  const me = guild.members.me;
  if (!me.permissions.has(PermissionsBitField.Flags.ManageRoles)) return 'I need the **Manage Roles** permission.';
  if (role.managed) return `**${role.name}** is managed by an integration.`;
  if (role.position >= me.roles.highest.position) return `Move my role above **${role.name}** in Server Settings, Roles.`;
  return null;
}

const ephemeral = (embed) => ({ embeds: [embed], flags: MessageFlags.Ephemeral });

async function grant(interaction, settings) {
  const { guild, member } = interaction;
  const role = guild.roles.cache.get(settings.roleId);
  const problem = role ? roleProblem(guild, role) : 'The verified role was deleted. Ask an admin to run /verify setup.';
  if (problem) return interaction.reply(ephemeral(embeds.error(problem)));

  await member.roles.add(role, 'QUAD verification');
  verified.replace(`${guild.id}:${member.id}`, { at: Date.now() });
  await sendLog(
    guild,
    embeds
      .blank(config.colors.success)
      .setAuthor({ name: 'Member verified', iconURL: member.displayAvatarURL() })
      .setDescription(`${member} · \`${member.user.tag}\``)
      .addFields({ name: 'Account created', value: timestamp(member.user.createdAt), inline: true })
      .setTimestamp(),
    'members',
  );
  return interaction.reply(ephemeral(embeds.success(`You are verified. Welcome to **${guild.name}**!`)));
}

async function handleButton(interaction) {
  const { guild, member } = interaction;
  if (!guild || !isEnabled(guild.id, 'shield')) {
    return interaction.reply(ephemeral(embeds.error('Verification is turned off in this server.')));
  }
  const settings = shield.get(guild.id).verification;
  if (!settings.roleId) return interaction.reply(ephemeral(embeds.error('Verification is not set up yet.')));
  if (member.roles.cache.has(settings.roleId)) {
    return interaction.reply(ephemeral(embeds.info('You are already verified.')));
  }

  const ageDays = (Date.now() - member.user.createdTimestamp) / 86_400_000;
  if (ageDays < settings.minAccountDays) {
    await sendLog(
      guild,
      embeds
        .blank(config.colors.warning)
        .setAuthor({ name: 'Verification refused: account too new', iconURL: member.displayAvatarURL() })
        .setDescription(`${member} · \`${member.user.tag}\``)
        .addFields({ name: 'Account created', value: timestamp(member.user.createdAt) }),
      'automod',
    );
    return interaction.reply(
      ephemeral(embeds.error(`Your account must be at least **${settings.minAccountDays} days** old to join this server.`)),
    );
  }

  if (!settings.captcha) return grant(interaction, settings);

  const a = 2 + Math.floor(Math.random() * 9);
  const b = 2 + Math.floor(Math.random() * 9);
  pending.set(`${guild.id}:${member.id}`, { answer: a + b, expires: Date.now() + CAPTCHA_MS });

  return interaction.showModal(
    new ModalBuilder()
      .setCustomId('verify:answer')
      .setTitle('Quick check')
      .addComponents(
        new ActionRowBuilder().addComponents(
          new TextInputBuilder()
            .setCustomId('answer')
            .setLabel(`What is ${a} + ${b}?`)
            .setStyle(TextInputStyle.Short)
            .setMaxLength(3)
            .setRequired(true),
        ),
      ),
  );
}

async function handleModal(interaction) {
  const { guild, member } = interaction;
  const key = `${guild.id}:${member.id}`;
  const challenge = pending.get(key);
  pending.delete(key);

  if (!challenge || challenge.expires < Date.now()) {
    return interaction.reply(ephemeral(embeds.error('That check expired. Press **Verify** again.')));
  }
  const given = Number.parseInt(interaction.fields.getTextInputValue('answer'), 10);
  if (given !== challenge.answer) {
    return interaction.reply(ephemeral(embeds.error('Not quite. Press **Verify** to try again.')));
  }
  return grant(interaction, shield.get(guild.id).verification);
}

/** Route any verify:* interaction. */
async function handle(interaction) {
  if (interaction.isButton()) return handleButton(interaction);
  if (interaction.isModalSubmit()) return handleModal(interaction);
  return null;
}

module.exports = { panel, handle, roleProblem };
