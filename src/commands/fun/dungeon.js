'use strict';

const {
  SlashCommandBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ComponentType,
} = require('discord.js');
const embeds = require('../../core/embeds');
const config = require('../../config');
const game = require('../../services/dungeon');
const { add } = require('../../services/economy');

const SESSION_MS = 600_000;
const BAR_LENGTH = 12;

function hpBar(current, max) {
  const filled = Math.max(0, Math.min(BAR_LENGTH, Math.round((current / max) * BAR_LENGTH)));
  return '█'.repeat(filled) + '░'.repeat(BAR_LENGTH - filled);
}

/** Buttons for whatever the run can legally do right now. */
function controls(run) {
  const button = (action, label, emoji, style = ButtonStyle.Secondary, disabled = false) =>
    new ButtonBuilder()
      .setCustomId(`dg:${action}`)
      .setLabel(label)
      .setEmoji(emoji)
      .setStyle(style)
      .setDisabled(disabled);

  const buttons = [];

  switch (run.state) {
    case 'combat':
      buttons.push(
        button('strike', 'Attack', '⚔️', ButtonStyle.Danger),
        button('flee', 'Flee', '🏃', ButtonStyle.Secondary),
        button('drink', `Potion (${run.potions})`, '🧪', ButtonStyle.Success, !run.potions),
      );
      break;

    case 'merchant':
      buttons.push(
        button('buy', `Buy potion (${game.POTION_COST}g)`, '🧪', ButtonStyle.Success, run.gold < game.POTION_COST),
        button('explore', 'Move on', '🚶', ButtonStyle.Primary),
      );
      break;

    case 'stairs':
      buttons.push(
        button('descend', 'Descend', '🪜', ButtonStyle.Primary),
        button('escape', 'Leave with gold', '🚪', ButtonStyle.Success),
      );
      break;

    default:
      buttons.push(
        button('explore', 'Explore', '🔦', ButtonStyle.Primary),
        button('drink', `Potion (${run.potions})`, '🧪', ButtonStyle.Success, !run.potions || run.hp >= run.maxHp),
        button('escape', 'Leave with gold', '🚪', ButtonStyle.Secondary),
      );
  }

  return [new ActionRowBuilder().addComponents(buttons)];
}

function render(ctx, run, lines) {
  const over = run.state === 'dead' || run.state === 'escaped';
  const colour = run.state === 'dead'
    ? config.colors.error
    : run.state === 'escaped'
      ? config.colors.success
      : config.colors.primary;

  const embed = embeds
    .blank(colour)
    .setTitle(over ? (run.state === 'dead' ? '💀 Run over' : '🚪 Escaped') : `🏰 Floor ${run.floor} · Room ${Math.min(run.room, game.ROOMS_PER_FLOOR)}/${game.ROOMS_PER_FLOOR}`)
    .setDescription(lines.join('\n'))
    .setAuthor({ name: ctx.user.username, iconURL: ctx.user.displayAvatarURL() });

  if (!over) {
    embed.addFields(
      {
        name: `❤️ Health · ${run.hp}/${run.maxHp}`,
        value: `\`${hpBar(run.hp, run.maxHp)}\``,
        inline: false,
      },
      { name: 'Attack', value: `\`${run.attack}\` · ${run.weapon}`, inline: true },
      { name: 'Defence', value: `\`${run.defense}\` · ${run.armour}`, inline: true },
      { name: 'Gold', value: `\`${run.gold}\``, inline: true },
    );

    if (run.state === 'combat' && run.enemy) {
      embed.addFields({
        name: `${run.enemy.emoji} ${run.enemy.name} · ${Math.max(0, run.enemy.hp)}/${run.enemy.maxHp}`,
        value: `\`${hpBar(Math.max(0, run.enemy.hp), run.enemy.maxHp)}\``,
      });
    }
  } else {
    embed.addFields(
      { name: 'Floor reached', value: `\`${run.floor}\``, inline: true },
      { name: 'Monsters slain', value: `\`${run.kills}\``, inline: true },
      { name: 'Gold', value: `\`${run.gold}\``, inline: true },
    );
  }

  return embed;
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('dungeon')
    .setDescription('Delve a randomly generated dungeon — start a run, or resume one'),

  aliases: ['delve', 'rogue'],
  category: 'fun',
  cooldown: 5,

  async execute(ctx) {
    const existing = game.load(ctx.guild.id, ctx.user.id);
    const resuming = game.isActive(existing);
    const run = resuming ? existing : game.newRun();

    let lines = resuming
      ? ['You pick up where you left off.']
      : ['You light a torch and step through the door.', 'Escape with your gold, or push deeper for more.'];

    game.save(ctx.guild.id, ctx.user.id, run);

    const message = await ctx.reply({
      embeds: [render(ctx, run, lines)],
      components: controls(run),
    });

    const collector = message.createMessageComponentCollector({
      componentType: ComponentType.Button,
      time: SESSION_MS,
      filter: (i) => i.customId.startsWith('dg:'),
    });

    /** Pay out and tidy up when a run ends. */
    const settle = () => {
      const coins = game.payout(run);
      const balance = add(ctx.guild.id, ctx.user.id, coins);
      game.clear(ctx.guild.id, ctx.user.id);
      return run.state === 'escaped'
        ? `\n\nBanked **🪙 ${coins.toLocaleString()}** · balance ${balance.toLocaleString()}`
        : `\n\nYou kept **🪙 ${coins.toLocaleString()}** for reaching floor ${run.floor} · balance ${balance.toLocaleString()}`;
    };

    collector.on('collect', async (interaction) => {
      if (interaction.user.id !== ctx.user.id) {
        return interaction
          .reply({
            embeds: [embeds.error('That is not your run. Start your own with `/dungeon`.')],
            ephemeral: true,
          })
          .catch(() => {});
      }

      const action = interaction.customId.split(':')[1];
      let result;

      switch (action) {
        case 'strike': result = game.strike(run); break;
        case 'flee': result = game.flee(run); break;
        case 'drink': result = game.drink(run); break;
        case 'buy': result = game.buyPotion(run); break;
        case 'descend': result = game.descend(run); break;
        case 'escape': result = game.escape(run); break;
        default: {
          // Leaving a merchant simply continues the crawl.
          if (run.state === 'merchant') run.state = 'exploring';
          result = game.enterRoom(run);
        }
      }

      lines = result.lines;
      const over = run.state === 'dead' || run.state === 'escaped';

      if (over) {
        lines = [...lines, settle()];
        collector.stop();
      } else {
        game.save(ctx.guild.id, ctx.user.id, run);
      }

      await interaction
        .update({
          embeds: [render(ctx, run, lines)],
          components: over ? [] : controls(run),
        })
        .catch(() => {});
    });

    collector.on('end', (_collected, reason) => {
      // The run itself is saved, so a timeout is a pause rather than a loss.
      if (reason !== 'time') return;
      ctx
        .editReply({
          embeds: [
            render(ctx, run, [...lines, '\n_Session paused — run `/dungeon` to pick it back up._']),
          ],
          components: [],
        })
        .catch(() => {});
    });
  },
};
