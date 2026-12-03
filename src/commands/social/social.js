'use strict';

const { SlashCommandBuilder } = require('discord.js');
const embeds = require('../../core/embeds');
const { stats, closest, actionFor } = require('../../services/interactions');

/** "🤗 12 hugs · 👊 4 fist bumps" from a { action: count } bucket. */
function summarise(bucket, locale) {
  const rows = Object.entries(bucket)
    .filter(([, count]) => count > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([action, count]) => {
      const meta = actionFor(action, locale);
      const noun = count === 1 ? meta.noun : meta.nounPlural;
      return `${meta.emoji} **${count}** ${noun}`;
    });

  return rows.length ? rows.join('\n') : '_Nothing yet._';
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('social')
    .setDescription('Someone’s interaction history in this server')
    .addUserOption((o) => o.setName('member').setDescription('Whose history (default: yours)')),

  aliases: ['hugs', 'interactions'],
  category: 'social',
  cooldown: 5,

  async execute(ctx) {
    const target = ctx.getUser('member') ?? ctx.user;
    const record = stats(ctx.guild.id, target.id);
    const friend = closest(ctx.guild.id, target.id);

    const embed = embeds
      .blank(0xffc0e0)
      .setTitle(`💬 ${target.username}`)
      .setThumbnail(target.displayAvatarURL())
      .addFields(
        { name: `Given · ${record.totalGiven}`, value: summarise(record.given, ctx.locale), inline: true },
        { name: `Received · ${record.totalReceived}`, value: summarise(record.received, ctx.locale), inline: true },
      );

    if (friend) {
      const member = ctx.guild.members.cache.get(friend.userId);
      embed.addFields({
        name: 'Partner in crime',
        value: `${member ?? `<@${friend.userId}>`} — **${friend.count}** interactions together`,
      });
    }

    if (!record.totalGiven && !record.totalReceived) {
      embed.setFooter({ text: 'No history yet. Try /hug, /highfive or /bonk to get started.' });
    }

    return ctx.reply({ embeds: [embed] });
  },
};
