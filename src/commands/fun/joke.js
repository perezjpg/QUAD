'use strict';

const { SlashCommandBuilder } = require('discord.js');
const embeds = require('../../core/embeds');
const logger = require('../../core/logger');
const { pick } = require('../../core/util');

/** Used when the API is unreachable, so the command never simply fails. */
const OFFLINE_JOKES = [
  { setup: 'Why do programmers prefer dark mode?', punchline: 'Because light attracts bugs.' },
  { setup: 'How many programmers does it take to change a light bulb?', punchline: 'None — that\'s a hardware problem.' },
  { setup: 'Why did the developer go broke?', punchline: 'Because he used up all his cache.' },
  { setup: 'What\'s a programmer\'s favourite hangout spot?', punchline: 'The Foo Bar.' },
  { setup: 'Why do Java developers wear glasses?', punchline: 'Because they don\'t C#.' },
  { setup: 'What did the router say to the doctor?', punchline: '"It hurts when IP."' },
  { setup: 'Why was the function sad after a successful first call?', punchline: 'It didn\'t get a callback.' },
  { setup: 'What is the object-oriented way to become wealthy?', punchline: 'Inheritance.' },
];

async function fetchJoke() {
  const res = await fetch('https://official-joke-api.appspot.com/random_joke', {
    signal: AbortSignal.timeout(6000),
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);

  const data = await res.json();
  if (!data?.setup || !data?.punchline) throw new Error('unexpected payload');
  return { setup: data.setup, punchline: data.punchline };
}

module.exports = {
  data: new SlashCommandBuilder().setName('joke').setDescription('Tell a (bad) joke'),

  aliases: ['dadjoke'],
  category: 'fun',
  cooldown: 3,
  guildOnly: false,

  async execute(ctx) {
    await ctx.deferReply();

    let joke;
    let offline = false;
    try {
      joke = await fetchJoke();
    } catch (err) {
      logger.debug(`Joke API unavailable (${err.message}); using the built-in list.`);
      joke = pick(OFFLINE_JOKES);
      offline = true;
    }

    const embed = embeds.info(`${joke.setup}\n\n||${joke.punchline}||`, '😄 Here you go');
    if (offline) embed.setFooter({ text: 'From the built-in list — the joke API was unreachable.' });

    return ctx.editReply({ embeds: [embed] });
  },
};
