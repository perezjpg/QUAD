'use strict';

const { SlashCommandBuilder } = require('discord.js');
const embeds = require('../../core/embeds');
const { requireSharedPlayer } = require('../../music/manager');
const { UserError } = require('../../core/errors');
const { formatDuration } = require('../../core/util');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('grab')
    .setDescription('Send the current track to your DMs so you can find it later'),

  aliases: ['bookmark'],
  category: 'music',
  cooldown: 10,

  async execute(ctx) {
    const player = requireSharedPlayer(ctx);
    const track = player.current;
    if (!track) throw new UserError('Nothing is playing to grab.');

    const embed = embeds
      .music(track.link, `🔖 Saved from ${ctx.guild.name}`)
      .addFields(
        { name: 'Artist', value: track.author || 'Unknown', inline: true },
        { name: 'Length', value: track.durationText, inline: true },
        { name: 'Grabbed at', value: `\`${formatDuration(player.position)}\``, inline: true },
      );

    if (track.thumbnail) embed.setThumbnail(track.thumbnail);
    if (track.url) embed.setURL(track.url);

    try {
      await ctx.user.send({ embeds: [embed] });
    } catch {
      // Closed DMs are the usual cause and are not worth a stack trace.
      throw new UserError('I could not DM you. Check that DMs from server members are allowed.');
    }

    return ctx.reply({
      embeds: [embeds.success(`Sent **${track.title}** to your DMs.`)],
      ephemeral: true,
    });
  },
};
