'use strict';

/**
 * English strings — the source of truth for every other locale.
 *
 * Keys are dotted paths (`errors.guildOnly`). Anything a translation is missing
 * falls back to the value here, so this file must stay complete.
 * `{placeholders}` are filled in at call time.
 */
module.exports = {
  errors: {
    guildOnly: 'That command only works inside a server.',
    moduleOffline: '{module} is offline in this server. An admin can turn it on with /setup.',
    ownerOnly: 'That command is restricted to the bot owner.',
    userPermissions: 'You need these permissions: **{perms}**.',
    botPermissions: 'I need these permissions: **{perms}**.',
    cooldown: 'Slow down — try that again in **{seconds}s**.',
    unexpectedTitle: 'Unexpected error',
    unexpected: 'Something went wrong running that command. The details are in the bot console.',
    slashOnly: 'Use `/{command}` for that one.',
  },

  help: {
    tagline: 'Music, mischief and a memory of everything you have said.',
    startHere: 'Start here',
    startBlurb: 'Queue something with {play}, take a run at {dungeon}, see where you stand with {rank} — or just **@ me** and I will say something back.',
    rightNow: 'Right now',
    nowPlaying: 'Playing **{track}**',
    inDungeon: 'You are on floor **{floor}** of a run',
    isAfk: 'You are marked AFK',
    listening: 'Listening in {channel}',
    yourLine: 'level **{level}** · **{coins}** coins · **{given}** given, **{received}** received',
    newHere: 'You have not started yet — {daily} is free coins and {rank} tracks the rest.',
    more: '+{count} more',
    details: '{prefix}help <command> for details',
    browse: 'Jump to a category',
    quiet: 'Quiet in here.',
  },

  categories: {
    music: 'Music',
    musicBlurb: 'Play from YouTube, Spotify and SoundCloud.',
    moderation: 'Moderation',
    moderationBlurb: 'Keep the server tidy.',
    utility: 'Utility',
    utilityBlurb: 'Everyday helpers.',
    fun: 'Fun',
    funBlurb: 'Dice, coins and nonsense.',
    levels: 'Levels & coins',
    levelsBlurb: 'Chat XP, ranks and the coin economy.',
    social: 'Social',
    socialBlurb: 'Hugs, high fives and friendly nonsense.',
    config: 'Server setup',
    configBlurb: 'Welcome messages, roles and logging.',
  },

  language: {
    name: 'language',
    description: 'Change the language this server speaks',
    optionName: 'language',
    optionDescription: 'Which language to use',
    current: 'This server is set to **{language}**.',
    changed: 'This server now speaks **{language}**.',
    unchanged: 'Already set to **{language}**.',
    note: 'Slash command descriptions follow each person’s own Discord language automatically.',
  },

  social: {
    give: 'Give someone a {label} {emoji}',
    target: 'Who to {label}',
    tally: '{name} has received {count} {noun}.',
    tallyPair: 'That is the {ordinal} time — {name} has received {count} {noun} overall.',
  },

  markov: {
    name: 'imitate',
    description: 'Splice together something the server has actually said',
    notEnough: 'I have not heard enough in here yet. Keep chatting and mention me again.',
    notEnoughFrom: 'Not enough from {name} yet — I have {have} of the {need} messages I need.',
    overheard: 'Overheard in {server}',
    soundsLike: 'Sounds like {name}',
    forgot: 'Forgotten **{count}** lines.',
    forgotNothing: 'There was nothing of theirs to forget.',
    corpusStats: 'I have **{lines}** lines and **{words}** words to work from, out of a {capacity} line memory.',
    privacy: 'Only ordinary chat is remembered — never commands, links or mentions.',
  },
  tts: {
    name: 'tts',
    description: 'Have me read something out loud in your voice channel',
    optionText: 'text',
    optionTextDescription: 'What should I say?',
    speaking: 'Speaking in {channel}.',
    tooLong: 'Keep it under {max} characters — that is a lot to read out.',
    empty: 'Give me something to say.',
    busy: 'I am already speaking. Give me a moment.',
    failed: 'The speech service did not answer. Try again in a moment.',
    musicPaused: 'Music paused while I speak, then resumed.',
  },
};
