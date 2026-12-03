'use strict';

const {
  SlashCommandBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ComponentType,
} = require('discord.js');
const embeds = require('../../core/embeds');
const { marriages } = require('../../core/store');
const { UserError } = require('../../core/errors');

const PROPOSAL_MS = 60_000;

const key = (guildId, userId) => `${guildId}:${userId}`;

/** The existing partner id for a member, or null. */
function partnerOf(guildId, userId) {
  return marriages.get(key(guildId, userId)).partnerId ?? null;
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('marry')
    .setDescription('Propose to someone in this server')
    .addUserOption((o) => o.setName('member').setDescription('Your intended').setRequired(true)),

  aliases: ['propose'],
  category: 'social',
  cooldown: 15,

  async execute(ctx) {
    const target = ctx.getUser('member', true);

    if (target.id === ctx.user.id) throw new UserError('You cannot marry yourself. Admirable, but no.');
    if (target.bot) throw new UserError('I am flattered on their behalf, but bots do not marry.');

    const yourPartner = partnerOf(ctx.guild.id, ctx.user.id);
    if (yourPartner) {
      throw new UserError(`You are already married to <@${yourPartner}>. Try \`/divorce\` first.`);
    }

    const theirPartner = partnerOf(ctx.guild.id, target.id);
    if (theirPartner) {
      throw new UserError(`${target.username} is already married to <@${theirPartner}>.`);
    }

    const row = (disabled) =>
      new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId('marry:yes')
          .setLabel('Accept')
          .setEmoji('💍')
          .setStyle(ButtonStyle.Success)
          .setDisabled(disabled),
        new ButtonBuilder()
          .setCustomId('marry:no')
          .setLabel('Decline')
          .setEmoji('💔')
          .setStyle(ButtonStyle.Secondary)
          .setDisabled(disabled),
      );

    const message = await ctx.reply({
      content: `${target}`,
      embeds: [
        embeds
          .blank(0xffb3c6)
          .setTitle('💍 A proposal')
          .setDescription(
            `**${ctx.member?.displayName ?? ctx.user.username}** has proposed to **${target.username}**.\n\nWhat is it going to be?`,
          )
          .setFooter({ text: `${target.username} has one minute to answer.` }),
      ],
      components: [row(false)],
    });

    const collector = message.createMessageComponentCollector({
      componentType: ComponentType.Button,
      time: PROPOSAL_MS,
      filter: (i) => i.customId.startsWith('marry:'),
    });

    let settled = false;

    collector.on('collect', async (interaction) => {
      if (interaction.user.id !== target.id) {
        return interaction
          .reply({
            embeds: [embeds.error('This is not your proposal to answer.')],
            ephemeral: true,
          })
          .catch(() => {});
      }

      settled = true;
      collector.stop();

      if (interaction.customId === 'marry:no') {
        return interaction
          .update({
            embeds: [
              embeds
                .blank(0x9aa0a6)
                .setTitle('💔 Turned down')
                .setDescription(`**${target.username}** has declined. The server saw everything.`),
            ],
            components: [row(true)],
          })
          .catch(() => {});
      }

      // Re-check on accept: either of them could have married in the meantime.
      if (partnerOf(ctx.guild.id, ctx.user.id) || partnerOf(ctx.guild.id, target.id)) {
        return interaction
          .update({
            embeds: [embeds.error('One of you got married while this was pending. Awkward.')],
            components: [row(true)],
          })
          .catch(() => {});
      }

      const since = Date.now();
      marriages.replace(key(ctx.guild.id, ctx.user.id), { partnerId: target.id, since });
      marriages.replace(key(ctx.guild.id, target.id), { partnerId: ctx.user.id, since });

      await interaction
        .update({
          embeds: [
            embeds
              .blank(0xffd700)
              .setTitle('💒 Married')
              .setDescription(
                `**${ctx.member?.displayName ?? ctx.user.username}** and **${target.username}** are now married.\n\nCongratulations to the happy pair.`,
              )
              .setFooter({ text: `Since ${new Date(since).toDateString()}` }),
          ],
          components: [],
        })
        .catch(() => {});
    });

    collector.on('end', () => {
      if (settled) return;
      ctx
        .editReply({
          embeds: [
            embeds
              .blank(0x9aa0a6)
              .setTitle('💤 No answer')
              .setDescription(`**${target.username}** left them hanging. Brutal.`),
          ],
          components: [row(true)],
        })
        .catch(() => {});
    });
  },
};

