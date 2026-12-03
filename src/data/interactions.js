'use strict';

/**
 * Flavour text for the social commands.
 *
 * `{a}` is whoever ran the command, `{b}` is the target. Every action needs
 * `lines`; `self` covers aiming at yourself and `bot` covers aiming at QUAD,
 * because both are the first thing anyone tries.
 *
 * House style: warm, a bit dry, never mean about the target. These run in
 * friend servers, so the joke should land on the situation rather than a person.
 */
module.exports = {
  hug: {
    emoji: '🤗',
    label: 'hug',
    noun: 'hug',
    nounPlural: 'hugs',
    past: 'hugged',
    colour: 0xffb3c6,
    lines: [
      '{a} wraps {b} up in a proper, unhurried hug.',
      '{a} hugs {b} like they have not seen them in years.',
      '{a} gives {b} the kind of hug that fixes about 30% of a bad day.',
      '{a} hugs {b}. Neither of them lets go first.',
      '{b} gets ambushed by a hug from {a}. No warning. No escape.',
      '{a} hugs {b} a little too long, and honestly, good.',
    ],
    self: [
      '{a} hugs themselves. Self-care counts, and it still goes on the tally.',
      '{a} gives themselves a hug. Somebody had to.',
    ],
    bot: [
      '{a} hugs me. I am a collection of if-statements and I still felt that.',
      '{a} hugs me. Logging this as the highlight of my uptime.',
    ],
  },

  pat: {
    emoji: '🫳',
    label: 'headpat',
    noun: 'headpat',
    nounPlural: 'headpats',
    past: 'patted',
    colour: 0xffd6a5,
    lines: [
      '{a} pats {b} on the head. Correctly. Gently.',
      '{a} gives {b} a headpat and {b} pretends not to enjoy it.',
      '{a} pats {b}. Morale up. Stats improved. No notes.',
      '{b} receives a headpat from {a} and immediately feels better about everything.',
      '{a} pats {b} twice. The second one was the important one.',
    ],
    self: ['{a} pats their own head. Deserved, frankly.'],
    bot: ['{a} pats me. My fans spun up. That is my version of purring.'],
  },

  highfive: {
    emoji: '🙏',
    label: 'high five',
    noun: 'high five',
    nounPlural: 'high fives',
    past: 'high-fived',
    colour: 0xa0e7a0,
    lines: [
      '{a} and {b} land a perfect high five. Crisp. Audible.',
      '{a} high fives {b}. That one echoed.',
      '{a} goes for the high five and {b} meets them halfway. Flawless.',
      '{a} and {b} high five so cleanly that everyone nearby looks over.',
      '{a} high fives {b}. Somewhere, a coach nods.',
    ],
    self: ['{a} high fives the air. It was still a good high five.'],
    bot: ['{a} high fives me. I do not have hands, so I logged it at INFO level instead.'],
  },

  fistbump: {
    emoji: '👊',
    label: 'fist bump',
    noun: 'fist bump',
    nounPlural: 'fist bumps',
    past: 'fist-bumped',
    colour: 0xa5c8ff,
    lines: [
      '{a} bumps fists with {b}. Understated. Respectful.',
      '{a} fist bumps {b}. No words needed. None given.',
      '{a} and {b} bump fists like two people who already know.',
      '{a} offers a fist. {b} bumps it. The contract is sealed.',
    ],
    self: ['{a} bumps their own fists together. Ominous, but fine.'],
    bot: ['{a} fist bumps me. Consider us square.'],
  },

  poke: {
    emoji: '👉',
    label: 'poke',
    noun: 'poke',
    nounPlural: 'pokes',
    past: 'poked',
    colour: 0xffe08a,
    lines: [
      '{a} pokes {b}. No reason. Just poking.',
      '{a} pokes {b} repeatedly until acknowledged.',
      '{b} is poked by {a}, who then looks away innocently.',
      '{a} pokes {b} once and somehow that was the most annoying possible number.',
      '{a} pokes {b}. This is now a whole thing.',
    ],
    self: ['{a} pokes themselves. Yes, that is still you.'],
    bot: ['{a} pokes me. I am awake. I am always awake.'],
  },

  boop: {
    emoji: '👃',
    label: 'boop',
    noun: 'boop',
    nounPlural: 'boops',
    past: 'booped',
    colour: 0xffc0e0,
    lines: [
      '{a} boops {b} right on the nose.',
      '{a} boops {b}. {b} short-circuits for a second.',
      'Direct hit — {a} boops {b} squarely on the snoot.',
      '{a} boops {b} and takes zero responsibility for what follows.',
    ],
    self: ['{a} boops their own nose. A rare self-boop.'],
    bot: ['{a} boops me. Nose not found, but the gesture is appreciated.'],
  },

  bonk: {
    emoji: '🔨',
    label: 'bonk',
    noun: 'bonk',
    nounPlural: 'bonks',
    past: 'bonked',
    colour: 0xd0a0ff,
    lines: [
      '{a} bonks {b}. Gently. Lovingly. But bonked.',
      '{b} has been bonked by {a}. Take a moment. Reflect.',
      '{a} bonks {b} with a rolled-up newspaper of justice.',
      '{a} bonks {b}. We all saw what {b} said. It was earned.',
      'BONK. {a} has sent {b} to think about it.',
    ],
    self: ['{a} bonks themselves. Self-aware, at least.'],
    bot: ['{a} bonks me. Rude. Deserved. Moving on.'],
  },

  cheers: {
    emoji: '🥂',
    label: 'cheers',
    noun: 'toast',
    nounPlural: 'toasts',
    past: 'toasted',
    colour: 0xffd700,
    lines: [
      '{a} raises a glass to {b}. Clink.',
      '{a} and {b} toast to absolutely nothing in particular.',
      '{a} cheers {b}. Eye contact maintained throughout, as is proper.',
      '{a} toasts {b} — to the bit, to the group, to whatever this is.',
    ],
    self: ['{a} toasts themselves. Honestly? Earned.'],
    bot: ['{a} toasts me. I will raise my heap usage in return.'],
  },

  wave: {
    emoji: '👋',
    label: 'wave',
    noun: 'wave',
    nounPlural: 'waves',
    past: 'waved at',
    colour: 0xa5e5ff,
    lines: [
      '{a} waves at {b} from across the server.',
      '{a} waves at {b} with entirely too much enthusiasm.',
      '{a} waves. {b} waves back. Society functions.',
      '{a} waves at {b} like they just spotted them in a crowd.',
    ],
    self: ['{a} waves at their own reflection. Confident.'],
    bot: ['{a} waves at me. Hello. I have been here the whole time.'],
  },

  dance: {
    emoji: '💃',
    label: 'dance',
    noun: 'dance',
    nounPlural: 'dances',
    past: 'danced with',
    colour: 0xff9ecf,
    lines: [
      '{a} pulls {b} into a dance nobody asked for and everybody enjoys.',
      '{a} and {b} are dancing. Badly. Committedly.',
      '{a} dances with {b}. The rhythm is a suggestion. The vibe is undeniable.',
      '{a} spins {b} around once and calls it choreography.',
    ],
    self: ['{a} dances alone, which is the purest form of dancing.'],
    bot: ['{a} dances with me. I am rendering this at 4 frames per second internally.'],
  },
};
