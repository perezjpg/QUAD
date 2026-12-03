'use strict';

const { Events, MessageFlags } = require('discord.js');
const logger = require('../core/logger');
const embeds = require('../core/embeds');
const { Context } = require('../core/context');
const { runCommand } = require('../handlers/runner');
const { UserError } = require('../core/errors');
const { requireSharedPlayer, requireDJ } = require('../music/manager');
const { formatDuration, truncate } = require('../core/util');
const verification = require('../services/verification');

/** Buttons on the now-playing message. */
async function handleMusicButton(interaction, client) {
  const action = interaction.customId.split(':')[1];

  // Reuse the command guards by faking just enough of a Context.
  const ctx = {
    client,
    guild: interaction.guild,
    member: interaction.member,
    user: interaction.user,
  };

  const player = requireSharedPlayer(ctx);

  switch (action) {
    case 'playpause': {
      requireDJ(ctx, player);
      if (player.paused) {
        player.resume();
        return `▶️ Resumed by ${interaction.user}.`;
      }
      player.pause();
      return `⏸️ Paused by ${interaction.user}.`;
    }

    case 'skip': {
      requireDJ(ctx, player);
      const skipped = player.skip();
      return `⏭️ Skipped **${truncate(skipped.title, 60)}** (${interaction.user}).`;
    }

    case 'stop': {
      requireDJ(ctx, player);
      player.destroy();
      return `⏹️ Stopped and left the channel (${interaction.user}).`;
    }

    case 'loop': {
      requireDJ(ctx, player);
      const mode = player.cycleLoop();
      const label = { off: 'off', track: 'this track', queue: 'the whole queue' }[mode];
      return `🔁 Loop is now **${label}**.`;
    }

    case 'queue': {
      const lines = player.queue
        .slice(0, 10)
        .map((t, i) => `\`${i + 1}.\` ${t.link} \`${t.durationText}\``);

      const embed = embeds.music(
        [
          player.current ? `**Now:** ${player.current.link}` : '_Nothing playing_',
          '',
          lines.length ? lines.join('\n') : '_Queue is empty._',
          player.queue.length > 10 ? `\n…and ${player.queue.length - 10} more.` : '',
        ].join('\n'),
        '📜 Queue',
      );

      if (player.queue.length) {
        embed.setFooter({
          text: `${player.queue.length} tracks · ${formatDuration(player.queueDuration)} remaining`,
        });
      }
      await interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
      return null;
    }

    default:
      throw new UserError('Unknown button.');
  }
}

module.exports = {
  name: Events.InteractionCreate,

  async execute(interaction, client) {
    // ── Slash commands ───────────────────────────────────────────────────────
    if (interaction.isChatInputCommand()) {
      const command = client.commands.get(interaction.commandName);
      if (!command) {
        logger.warn(`Received unknown slash command "${interaction.commandName}".`);
        return interaction.reply({
          embeds: [
            embeds.error('That command no longer exists. Try `npm run deploy` to refresh.'),
          ],
          flags: MessageFlags.Ephemeral,
        });
      }

      const ctx = new Context({ client, command, interaction, prefix: '/' });
      return runCommand(ctx, command);
    }

    // ── Autocomplete ─────────────────────────────────────────────────────────
    if (interaction.isAutocomplete()) {
      const command = client.commands.get(interaction.commandName);
      if (typeof command?.autocomplete !== 'function') return;
      try {
        await command.autocomplete(interaction, client);
      } catch (err) {
        logger.debug(`Autocomplete failed for /${interaction.commandName}: ${err.message}`);
      }
      return;
    }

    // ── Verification panel ───────────────────────────────────────────────────
    if ((interaction.isButton() || interaction.isModalSubmit()) && interaction.customId.startsWith('verify:')) {
      try {
        await verification.handle(interaction);
      } catch (err) {
        logger.error('Verification error:', err);
        const payload = { embeds: [embeds.error('Verification failed. Tell an admin.')], flags: MessageFlags.Ephemeral };
        if (interaction.replied || interaction.deferred) await interaction.followUp(payload).catch(() => {});
        else await interaction.reply(payload).catch(() => {});
      }
      return;
    }

    // ── Music control buttons ────────────────────────────────────────────────
    if (interaction.isButton() && interaction.customId.startsWith('music:')) {
      try {
        const notice = await handleMusicButton(interaction, client);
        if (notice === null) return; // the handler already replied
        await interaction.reply({ content: notice });
      } catch (err) {
        const message =
          err instanceof UserError
            ? err.message
            : 'Something went wrong with that button.';
        if (!(err instanceof UserError)) logger.error('Music button error:', err);

        if (interaction.replied || interaction.deferred) {
          await interaction.followUp({
            embeds: [embeds.error(message)],
            flags: MessageFlags.Ephemeral,
          }).catch(() => {});
        } else {
          await interaction.reply({
            embeds: [embeds.error(message)],
            flags: MessageFlags.Ephemeral,
          }).catch(() => {});
        }
      }
    }
  },
};
