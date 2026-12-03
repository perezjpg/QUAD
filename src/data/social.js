'use strict';

/**
 * Lines for /roast, /compliment and /vibecheck.
 *
 * The roasts are deliberately aimed at universally relatable behaviour —
 * browser tabs, sleep schedules, unread messages — and never at who someone
 * is. In a friend server the joke has to be one the target can laugh at.
 */

const ROASTS = [
  'has 47 browser tabs open and is actively using none of them.',
  'says "lol" without laughing. Every single time.',
  'has three unfinished projects and just started a fourth.',
  'texts back in 4 to 6 business days.',
  'sets six alarms and negotiates with all of them.',
  'has a playlist called "songs" with 900 songs in it.',
  'says "one more episode" like it is a binding legal agreement.',
  'has left 12 people on read and is somehow the victim in every retelling.',
  'opens the fridge, finds nothing, closes it, and tries again in 90 seconds.',
  'has been meaning to start going to the gym since roughly 2019.',
  'screenshots things instead of bookmarking them and never looks at them again.',
  'types a long message, deletes it, and sends "nvm".',
  'has 4,000 unread emails and a completely clear conscience.',
  'says "I am five minutes away" from their own bed.',
  'joins voice chat, says nothing for two hours, and leaves.',
  'has a to-do list whose first item is "make a to-do list".',
  'would rather rewatch a show they have seen four times than start something new.',
  'still has that one notification badge they refuse to clear.',
  'agrees to plans a month out purely because a month feels imaginary.',
  'has strong opinions about a game they have played for 20 minutes.',
];

const COMPLIMENTS = [
  'is the reason this server is actually fun to be in.',
  'somehow makes a random Tuesday feel like an occasion.',
  'has never once made anyone feel stupid for asking a question.',
  'is the person everyone checks the chat for.',
  'gives advice that people actually take.',
  'notices when someone has gone quiet, and does something about it.',
  'has genuinely excellent taste and never makes a thing of it.',
  'is the glue holding this entire friend group together.',
  'makes other people funnier just by being in the conversation.',
  'shows up. Consistently. That is rarer than it sounds.',
  'has the kind of laugh that makes a joke land twice.',
  'remembers the small things other people mentioned once.',
  'is unreasonably good at making people feel welcome.',
  'has never let a friend eat alone, metaphorically or otherwise.',
  'takes the hobby seriously and themselves lightly, which is the correct ratio.',
  'is proof that being kind and being funny are not a trade-off.',
];

/** Ordered worst-to-best; the index maps onto a score band. */
const VIBES = [
  { max: 9, emoji: '💀', label: 'No vibe detected', note: 'Diagnostics inconclusive. Recommend a nap.' },
  { max: 24, emoji: '🌧️', label: 'Overcast', note: 'Not terrible. Just a bit damp.' },
  { max: 44, emoji: '😐', label: 'Room temperature', note: 'Present. Accounted for. Unremarkable.' },
  { max: 64, emoji: '🙂', label: 'Perfectly decent', note: 'Solid, dependable, mid-tier vibes.' },
  { max: 79, emoji: '✨', label: 'Genuinely good', note: 'Something is going right today.' },
  { max: 92, emoji: '🔥', label: 'Immaculate', note: 'Whatever you are doing, keep doing it.' },
  { max: 99, emoji: '🌟', label: 'Transcendent', note: 'The server can feel this from here.' },
  { max: 100, emoji: '👑', label: 'Vibe singularity', note: 'This reading has never been recorded before.' },
];

module.exports = { ROASTS, COMPLIMENTS, VIBES };
