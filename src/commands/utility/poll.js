'use strict';

const { SlashCommandBuilder, PermissionsBitField } = require('discord.js');
const embeds = require('../../core/embeds');
const { truncate } = require('../../core/util');
const { UserError } = require('../../core/errors');

const NUMBERS = ['1️⃣', '2️⃣', '3️⃣', '4️⃣', '5️⃣', '6️⃣', '7️⃣', '8️⃣', '9️⃣', '🔟'];
const YES_NO = ['👍', '👎'];

module.exports = {
  data: new SlashCommandBuilder()
    .setName('poll')
    .setDescription('Start a reaction poll')
    .addStringOption((o) =>
      o.setName('question').setDescription('What you are asking').setRequired(true),
    )
    .addStringOption((o) =>
      o
        .setName('options')
        .setDescription('Choices separated by | (leave empty for a yes/no poll)'),
    ),

  category: 'utility',
  greedy: 'options',
  cooldown: 5,
  botPermissions: [
    PermissionsBitField.Flags.AddReactions,
    PermissionsBitField.Flags.ReadMessageHistory,
  ],

  async execute(ctx) {
    const question = ctx.getString('question', true);
    const rawOptions = ctx.getString('options');

    const choices = rawOptions
      ? rawOptions
          .split('|')
          .map((s) => s.trim())
          .filter(Boolean)
      : [];

    if (choices.length === 1) {
      throw new UserError(
        'Give at least two choices separated by `|`, or none at all for a yes/no poll.',
      );
    }
    if (choices.length > NUMBERS.length) {
      throw new UserError(`A poll can have at most ${NUMBERS.length} choices.`);
    }

    const reactions = choices.length ? NUMBERS.slice(0, choices.length) : YES_NO;

    const body = choices.length
      ? choices.map((c, i) => `${NUMBERS[i]} ${truncate(c, 100)}`).join('\n\n')
      : `${YES_NO[0]} Yes\n\n${YES_NO[1]} No`;

    const embed = embeds
      .info(body, `📊 ${truncate(question, 240)}`)
      .setFooter({ text: `Poll by ${ctx.user.tag} · react to vote` })
      .setTimestamp();

    // replyMessage: we need a real Message to call .react() on.
    const message = await ctx.replyMessage({ embeds: [embed] });

    for (const emoji of reactions) {
      // Sequential: Discord rejects parallel reaction adds with 429s.
      await message.react(emoji).catch(() => {});
    }
  },
};
