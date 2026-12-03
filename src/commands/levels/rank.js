'use strict';

const { SlashCommandBuilder } = require('discord.js');
const embeds = require('../../core/embeds');
const { getStats, leaderboard } = require('../../services/leveling');

const BAR_LENGTH = 18;

/** A filled progress bar — the shared one is a position slider, not a gauge. */
function bar(percent) {
  const filled = Math.round((percent / 100) * BAR_LENGTH);
  return '█'.repeat(filled) + '░'.repeat(BAR_LENGTH - filled);
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('rank')
    .setDescription('Your chat level, or someone else’s')
    .addUserOption((o) => o.setName('member').setDescription('Whose rank (default: yours)')),

  aliases: ['level', 'xp'],
  category: 'levels',

  async execute(ctx) {
    const user = ctx.getUser('member') ?? ctx.user;
    const stats = getStats(ctx.guild.id, user.id);

    // Rank is worked out from the same list the leaderboard uses, so the two
    // can never disagree about who is ahead.
    const board = leaderboard(ctx.guild.id, Number.MAX_SAFE_INTEGER);
    const position = board.findIndex((row) => row.userId === user.id) + 1;

    const embed = embeds
      .info(null, `📈 ${user.username}`)
      .setThumbnail(user.displayAvatarURL())
      .addFields(
        { name: 'Level', value: `\`${stats.level}\``, inline: true },
        { name: 'Rank', value: position ? `\`#${position}\`` : '_Unranked_', inline: true },
        { name: 'Messages', value: `\`${stats.messages}\``, inline: true },
        {
          name: `Progress · ${stats.into} / ${stats.needed} XP`,
          value: `\`${bar(stats.percent)}\` ${stats.percent}%`,
        },
        { name: 'Total XP', value: `\`${stats.xp}\``, inline: true },
      );

    if (!stats.xp) {
      embed.setFooter({ text: 'No XP yet — send a few messages and check back.' });
    }

    return ctx.reply({ embeds: [embed] });
  },
};
