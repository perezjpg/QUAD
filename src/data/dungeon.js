'use strict';

/**
 * Content tables for the roguelike. Everything scales off floor depth, so one
 * table serves the whole run rather than needing a bestiary per level.
 */

/** `tier` is the shallowest floor a monster can appear on. */
const MONSTERS = [
  { tier: 1, name: 'Giant Rat', emoji: '🐀', hp: 12, attack: 4, gold: 6 },
  { tier: 1, name: 'Goblin', emoji: '👺', hp: 16, attack: 5, gold: 9 },
  { tier: 1, name: 'Slime', emoji: '🟢', hp: 20, attack: 3, gold: 7 },
  { tier: 2, name: 'Skeleton', emoji: '💀', hp: 24, attack: 7, gold: 14 },
  { tier: 2, name: 'Giant Spider', emoji: '🕷️', hp: 22, attack: 8, gold: 16 },
  { tier: 3, name: 'Orc Brute', emoji: '👹', hp: 34, attack: 10, gold: 24 },
  { tier: 3, name: 'Wraith', emoji: '👻', hp: 28, attack: 12, gold: 28 },
  { tier: 4, name: 'Golem', emoji: '🗿', hp: 48, attack: 13, gold: 40 },
  { tier: 4, name: 'Basilisk', emoji: '🐍', hp: 42, attack: 15, gold: 44 },
  { tier: 5, name: 'Dragon Whelp', emoji: '🐲', hp: 60, attack: 18, gold: 70 },
  { tier: 6, name: 'Lich', emoji: '🧙', hp: 75, attack: 22, gold: 100 },
];

/** Weapons and armour found in treasure rooms, again gated by depth. */
const LOOT = [
  { tier: 1, name: 'Rusty Dagger', emoji: '🗡️', attack: 2 },
  { tier: 1, name: 'Leather Scraps', emoji: '🥋', defense: 1 },
  { tier: 2, name: 'Iron Sword', emoji: '⚔️', attack: 3 },
  { tier: 2, name: 'Chain Mail', emoji: '🛡️', defense: 2 },
  { tier: 3, name: 'Silver Axe', emoji: '🪓', attack: 5 },
  { tier: 3, name: 'Tower Shield', emoji: '🛡️', defense: 3 },
  { tier: 4, name: 'Runed Blade', emoji: '🔮', attack: 7 },
  { tier: 5, name: 'Dragonscale', emoji: '🐉', defense: 5 },
  { tier: 5, name: 'Executioner', emoji: '☠️', attack: 9 },
];

/** Flavour lines for empty rooms, purely cosmetic. */
const EMPTY_ROOMS = [
  'Dust, cobwebs, and the sound of dripping water.',
  'An abandoned campfire, long cold.',
  'Scratches on the wall count days no one finished counting.',
  'A collapsed passage. Something moved behind it. Probably nothing.',
  'Bones, picked clean, arranged too neatly.',
  'The air here tastes of iron.',
];

module.exports = { MONSTERS, LOOT, EMPTY_ROOMS };
