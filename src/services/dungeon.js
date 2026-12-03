'use strict';

const { dungeon } = require('../core/store');
const { MONSTERS, LOOT, EMPTY_ROOMS } = require('../data/dungeon');
const { randomInt, pick } = require('../core/util');

const ROOMS_PER_FLOOR = 5;
const START_HP = 40;
const START_ATTACK = 6;
const POTION_HEAL = 0.4;
const POTION_COST = 25;
const CRIT_CHANCE = 10;
const FLEE_CHANCE = 55;
/** Consolation coins per floor reached, paid out even on a death. */
const DEATH_BOUNTY = 10;

const key = (guildId, userId) => `${guildId}:${userId}`;

const isActive = (run) => Boolean(run) && run.state !== 'dead' && run.state !== 'escaped';

function load(guildId, userId) {
  const run = dungeon.get(key(guildId, userId));
  return run?.state ? run : null;
}

function save(guildId, userId, run) {
  dungeon.replace(key(guildId, userId), run);
  return run;
}

function clear(guildId, userId) {
  dungeon.delete(key(guildId, userId));
}

function newRun() {
  return {
    hp: START_HP,
    maxHp: START_HP,
    attack: START_ATTACK,
    defense: 0,
    potions: 2,
    gold: 0,
    floor: 1,
    room: 0,
    kills: 0,
    weapon: 'Bare Fists',
    armour: 'Rags',
    state: 'exploring',
    enemy: null,
    startedAt: Date.now(),
  };
}

/** Anything unlocked at or below the current depth, hardest-first. */
function tierPool(table, floor) {
  const eligible = table.filter((entry) => entry.tier <= floor);
  return eligible.length ? eligible : [table[0]];
}

function spawnEnemy(floor) {
  const base = pick(tierPool(MONSTERS, floor));
  // Scale slightly with depth so a tier-1 monster on floor 6 is still a threat.
  const scale = 1 + (floor - base.tier) * 0.15;
  const hp = Math.round(base.hp * scale);

  return {
    name: base.name,
    emoji: base.emoji,
    hp,
    maxHp: hp,
    attack: Math.round(base.attack * scale),
    gold: Math.round(base.gold * scale),
  };
}

/**
 * Advance into the next room and return a log of what happened. The run object
 * is mutated in place; the caller saves it.
 */
function enterRoom(run) {
  run.room += 1;

  if (run.room > ROOMS_PER_FLOOR) {
    run.state = 'stairs';
    return { type: 'stairs', lines: ['A stone staircase spirals down into the dark.'] };
  }

  const roll = randomInt(1, 100);

  if (roll <= 55) {
    run.enemy = spawnEnemy(run.floor);
    run.state = 'combat';
    return {
      type: 'monster',
      lines: [`A **${run.enemy.name}** ${run.enemy.emoji} blocks the way.`],
    };
  }

  if (roll <= 72) {
    const item = pick(tierPool(LOOT, run.floor));
    const lines = [`You find a **${item.name}** ${item.emoji}.`];

    // Only swap when it is actually an upgrade; otherwise sell it for scrap.
    if (item.attack && item.attack > run.attack - START_ATTACK) {
      run.attack = START_ATTACK + item.attack;
      run.weapon = item.name;
      lines.push(`Attack is now **${run.attack}**.`);
    } else if (item.defense && item.defense > run.defense) {
      run.defense = item.defense;
      run.armour = item.name;
      lines.push(`Defence is now **${run.defense}**.`);
    } else {
      const scrap = randomInt(8, 18);
      run.gold += scrap;
      lines.push(`It is worse than what you carry. Sold for **${scrap}** gold.`);
    }

    run.state = 'exploring';
    return { type: 'treasure', lines };
  }

  if (roll <= 84) {
    const healed = Math.min(run.maxHp - run.hp, Math.round(run.maxHp * 0.35));
    run.hp += healed;
    run.state = 'exploring';
    return {
      type: 'shrine',
      lines: [
        'A cracked fountain still runs clean.',
        healed ? `Restored **${healed}** HP.` : 'You are already at full health.',
      ],
    };
  }

  if (roll <= 92) {
    run.state = 'merchant';
    return {
      type: 'merchant',
      lines: [`A hooded figure sells potions for **${POTION_COST}** gold each.`],
    };
  }

  run.state = 'exploring';
  return { type: 'empty', lines: [pick(EMPTY_ROOMS)] };
}

function damage(attack, defense) {
  const swing = attack + randomInt(-2, 2) - defense;
  const crit = randomInt(1, 100) <= CRIT_CHANCE;
  return { amount: Math.max(1, Math.round(crit ? swing * 1.5 : swing)), crit };
}

/** One exchange of blows. */
function strike(run) {
  if (run.state !== 'combat' || !run.enemy) return { lines: ['There is nothing to fight.'] };

  const lines = [];
  const hit = damage(run.attack, 0);
  run.enemy.hp -= hit.amount;
  lines.push(
    hit.crit
      ? `**Critical!** You hit the ${run.enemy.name} for **${hit.amount}**.`
      : `You hit the ${run.enemy.name} for **${hit.amount}**.`,
  );

  if (run.enemy.hp <= 0) {
    run.gold += run.enemy.gold;
    run.kills += 1;
    lines.push(`The **${run.enemy.name}** falls. Looted **${run.enemy.gold}** gold.`);
    run.enemy = null;
    run.state = 'exploring';
    return { lines, victory: true };
  }

  const back = damage(run.enemy.attack, run.defense);
  run.hp -= back.amount;
  lines.push(
    back.crit
      ? `**It lands a heavy blow** for **${back.amount}**.`
      : `It hits back for **${back.amount}**.`,
  );

  if (run.hp <= 0) {
    run.hp = 0;
    run.state = 'dead';
    lines.push(`The ${run.enemy.name} stands over you. **You died on floor ${run.floor}.**`);
    return { lines, died: true };
  }

  return { lines };
}

function flee(run) {
  if (run.state !== 'combat') return { lines: ['Nothing to flee from.'] };

  if (randomInt(1, 100) <= FLEE_CHANCE) {
    const name = run.enemy.name;
    run.enemy = null;
    run.state = 'exploring';
    return { lines: [`You slip away from the ${name}.`], fled: true };
  }

  // A failed escape costs you a free hit.
  const back = damage(run.enemy.attack, run.defense);
  run.hp -= back.amount;
  const lines = [`You stumble. The ${run.enemy.name} catches you for **${back.amount}**.`];

  if (run.hp <= 0) {
    run.hp = 0;
    run.state = 'dead';
    lines.push(`**You died on floor ${run.floor}.**`);
    return { lines, died: true };
  }
  return { lines };
}

function drink(run) {
  if (!run.potions) return { lines: ['You have no potions left.'] };
  if (run.hp >= run.maxHp) return { lines: ['You are already at full health.'] };

  run.potions -= 1;
  const healed = Math.min(run.maxHp - run.hp, Math.round(run.maxHp * POTION_HEAL));
  run.hp += healed;

  const lines = [`You drink a potion and recover **${healed}** HP.`];

  // Drinking mid-fight gives the enemy a free swing.
  if (run.state === 'combat' && run.enemy) {
    const back = damage(run.enemy.attack, run.defense);
    run.hp -= back.amount;
    lines.push(`The ${run.enemy.name} takes the opening for **${back.amount}**.`);

    if (run.hp <= 0) {
      run.hp = 0;
      run.state = 'dead';
      lines.push(`**You died on floor ${run.floor}.**`);
      return { lines, died: true };
    }
  }
  return { lines };
}

function buyPotion(run) {
  if (run.gold < POTION_COST) return { lines: [`You cannot afford it — ${POTION_COST} gold.`] };
  run.gold -= POTION_COST;
  run.potions += 1;
  return { lines: [`Bought a potion. You carry **${run.potions}**.`] };
}

function descend(run) {
  run.floor += 1;
  run.room = 0;
  run.state = 'exploring';
  // A short breather between floors, so depth stays survivable.
  const healed = Math.min(run.maxHp - run.hp, Math.round(run.maxHp * 0.15));
  run.hp += healed;
  run.maxHp += 5;
  return {
    lines: [
      `You descend to **floor ${run.floor}**.`,
      healed ? `The rest restores **${healed}** HP.` : 'You catch your breath.',
      'Maximum HP increased by **5**.',
    ],
  };
}

/** Leave with your gold. The only way to actually bank a haul. */
function escape(run) {
  run.state = 'escaped';
  return { lines: [`You climb out alive with **${run.gold}** gold from floor ${run.floor}.`] };
}

/** Coins paid into the economy when a run ends, either way. */
function payout(run) {
  return run.state === 'escaped' ? run.gold : run.floor * DEATH_BOUNTY;
}

module.exports = {
  load,
  save,
  clear,
  isActive,
  newRun,
  enterRoom,
  strike,
  flee,
  drink,
  buyPotion,
  descend,
  escape,
  payout,
  ROOMS_PER_FLOOR,
  POTION_COST,
};
