'use strict';

const { SlashCommandBuilder } = require('discord.js');
const embeds = require('../../core/embeds');
const { leaderboard } = require('../../services/leveling');
const { richest } = require('../../services/economy');

const MEDALS = ['🥇', '🥈', '🥉'];
const SIZE = 10;

module.exports = {
  data: new SlashCommandBuilder()
    .setName('leaderboard')
    .setDescription('Who is winning at chatting, or at coins')
    .addStringOption((o) =>
      o
        .setName('board')
        .setDescription('Which ranking (default: XP)')
        .addChoices({ name: 'Chat XP', value: 'xp' }, { name: 'Coins', value: 'coins' }),
    ),

  aliases: ['lb', 'top'],
  category: 'levels',
  cooldown: 5,

  async execute(ctx) {
    const board = ctx.getString('board') ?? 'xp';
    const rows = board === 'coins' ? richest(ctx.guild.id, SIZE) : leaderboard(ctx.guild.id, SIZE);

    if (!rows.length) {
      return ctx.reply({
        embeds: [
          embeds.info(
            board === 'coins'
              ? 'Nobody has any coins yet. Try `/daily`.'
              : 'No XP recorded yet. Chat a little and check back.',
          ),
        ],
      });
    }

    // Names come from the member cache where possible so the list reads well
    // without a fetch per row.
    const lines = rows.map((row, index) => {
      const badge = MEDALS[index] ?? `\`${String(index + 1).padStart(2, ' ')}.\``;
      const member = ctx.guild.members.cache.get(row.userId);
      const name = member?.displayName ?? `Unknown (${row.userId})`;
      const value =
        board === 'coins'
          ? `🪙 ${row.balance.toLocaleString()}`
          : `Level ${row.level} · ${row.xp.toLocaleString()} XP`;
      return `${badge} **${name}** — ${value}`;
    });

    return ctx.reply({
      embeds: [
        embeds
          .info(lines.join('\n'), board === 'coins' ? '🪙 Richest members' : '📈 Top chatters')
          .setFooter({ text: `${ctx.guild.name} · top ${rows.length}` }),
      ],
    });
  },
};
