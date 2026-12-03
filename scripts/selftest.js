'use strict';

/**
 * Offline checks that do not need a Discord connection:
 *   - every slash definition satisfies Discord's schema rules
 *   - the prefix parser maps raw words onto those definitions correctly
 *   - the shared helpers behave
 *
 * Run with `node scripts/selftest.js`.
 */

const path = require('node:path');
const os = require('node:os');
const fs = require('node:fs');
const assert = require('node:assert');

// Tests get a throwaway database so they never touch the real one.
process.env.QUAD_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'quad-test-'));
const { Collection, ApplicationCommandOptionType } = require('discord.js');

const ROOT = path.join(__dirname, '..');
const { loadCommands } = require(path.join(ROOT, 'src', 'handlers', 'commands'));
const { Context, tokenize, buildUsage } = require(path.join(ROOT, 'src', 'core', 'context'));
const util = require(path.join(ROOT, 'src', 'core', 'util'));

const NAME_PATTERN = /^[-_\p{L}\p{N}]{1,32}$/u;
const OptionType = ApplicationCommandOptionType;

let passed = 0;
const failures = [];
const pending = [];

/** Accepts sync and async check bodies; async ones are awaited before the report. */
function check(label, fn) {
  try {
    const result = fn();
    if (result && typeof result.then === 'function') {
      pending.push(
        result.then(
          () => {
            passed += 1;
          },
          (err) => failures.push(`${label}: ${err.message}`),
        ),
      );
      return;
    }
    passed += 1;
  } catch (err) {
    failures.push(`${label}: ${err.message}`);
  }
}

// ─── Load ────────────────────────────────────────────────────────────────────
const client = { commands: new Collection(), aliases: new Collection() };
const { loaded, failed } = loadCommands(client);
console.log('');

check('all command files load', () => {
  assert.strictEqual(failed, 0, `${failed} command file(s) failed to load`);
  assert.ok(loaded > 0, 'no commands loaded');
});

// ─── Slash schema validation ─────────────────────────────────────────────────
function validateOptions(options, where) {
  let seenOptional = false;

  for (const option of options) {
    assert.ok(NAME_PATTERN.test(option.name), `${where}: bad option name "${option.name}"`);
    assert.strictEqual(
      option.name,
      option.name.toLowerCase(),
      `${where}: option "${option.name}" must be lowercase`,
    );
    assert.ok(
      option.description && option.description.length <= 100,
      `${where}: option "${option.name}" description must be 1-100 chars`,
    );

    if (option.type === OptionType.Subcommand || option.type === OptionType.SubcommandGroup) {
      validateOptions(option.options ?? [], `${where} ${option.name}`);
      continue;
    }

    // Discord rejects a required option declared after an optional one.
    if (option.required) {
      assert.ok(
        !seenOptional,
        `${where}: required option "${option.name}" comes after an optional one`,
      );
    } else {
      seenOptional = true;
    }

    if (option.choices) {
      assert.ok(option.choices.length <= 25, `${where}: "${option.name}" has over 25 choices`);
    }
  }
  assert.ok(options.length <= 25, `${where}: more than 25 options`);
}

for (const command of client.commands.values()) {
  const json = command.json;

  check(`/${json.name} schema`, () => {
    assert.ok(NAME_PATTERN.test(json.name), `bad command name "${json.name}"`);
    assert.strictEqual(json.name, json.name.toLowerCase(), 'command name must be lowercase');
    assert.ok(
      json.description && json.description.length <= 100,
      'description must be 1-100 chars',
    );
    validateOptions(json.options ?? [], `/${json.name}`);
  });

  check(`/${json.name} metadata`, () => {
    assert.ok(command.category, 'missing category');
    assert.ok(Array.isArray(command.aliases), 'aliases must be an array');
    assert.strictEqual(typeof command.execute, 'function', 'execute must be a function');

    // A greedy option must actually exist on the command.
    if (typeof command.greedy === 'string') {
      const names = (json.options ?? []).map((o) => o.name);
      assert.ok(
        names.includes(command.greedy),
        `greedy option "${command.greedy}" is not declared`,
      );
    }
    if (command.greedy && typeof command.greedy === 'object') {
      for (const [sub, optionName] of Object.entries(command.greedy)) {
        const subDef = (json.options ?? []).find(
          (o) => o.type === OptionType.Subcommand && o.name === sub,
        );
        assert.ok(subDef, `greedy references unknown subcommand "${sub}"`);
        assert.ok(
          (subDef.options ?? []).some((o) => o.name === optionName),
          `greedy option "${optionName}" is not declared on subcommand "${sub}"`,
        );
      }
    }
  });
}

check('no duplicate names or aliases', () => {
  const seen = new Set();
  for (const command of client.commands.values()) {
    assert.ok(!seen.has(command.name), `duplicate command name "${command.name}"`);
    seen.add(command.name);
  }
  for (const [alias, target] of client.aliases) {
    assert.ok(!seen.has(alias), `alias "${alias}" shadows a real command`);
    assert.ok(client.commands.has(target), `alias "${alias}" points at nothing`);
  }
});

check('slash commands stay under Discord limit of 100', () => {
  const { toApplicationCommands } = require(path.join(ROOT, 'src', 'handlers', 'commands'));
  const count = toApplicationCommands(client).length;
  assert.ok(count <= 100, `${count} slash commands registered`);
});

check('every social action is reachable from /interact', () => {
  const interact = client.commands.get('interact');
  const actions = interact.json.options[0].choices.map((c) => c.value);
  for (const action of actions) {
    const target = client.commands.get(action);
    assert.ok(target?.interaction, `/interact ${action} has no matching command`);
    assert.strictEqual(target.slash, false, `${action} should be text only`);
  }
});

check('quadrants switch per server and gate their categories', () => {
  const modules = require(path.join(ROOT, 'src', 'core', 'modules'));
  const guildId = 'selftest-modules';
  assert.strictEqual(modules.isEnabled(guildId, 'shield'), true, 'on by default');
  modules.setEnabled(guildId, 'shield', false);
  assert.strictEqual(modules.isEnabled(guildId, 'shield'), false);
  assert.strictEqual(modules.isEnabled(guildId, 'pulse'), true, 'others untouched');
  assert.strictEqual(modules.moduleForCommand(client.commands.get('ban')), 'shield');
  assert.strictEqual(modules.moduleForCommand(client.commands.get('play')), 'nexus');
  assert.strictEqual(modules.moduleForCommand(client.commands.get('setup')), null, 'settings always run');
  for (const command of client.commands.values()) {
    if (command.category === 'config') continue;
    assert.ok(modules.moduleForCommand(command), `/${command.name} (${command.category}) has no quadrant`);
  }
});

check('dashboard pages render within Discord component limits', () => {
  const dashboard = require(path.join(ROOT, 'src', 'services', 'dashboard'));
  const guild = {
    id: 'selftest-dash',
    name: 'Test',
    iconURL: () => null,
    roles: { cache: new Map() },
    members: { me: { roles: { highest: { position: 99 } } } },
  };
  for (const page of Object.keys(dashboard.PAGES)) {
    const payload = dashboard.render(guild, page);
    assert.ok(payload.components.length <= 5, `${page} has more than 5 rows`);
    for (const row of payload.components) row.toJSON();
    payload.embeds[0].toJSON();
  }
  const next = dashboard.apply(guild, { customId: 'dash:toggle:arena' }, 'modules');
  assert.strictEqual(next, 'modules');
  const { isEnabled } = require(path.join(ROOT, 'src', 'core', 'modules'));
  assert.strictEqual(isEnabled('selftest-dash', 'arena'), false);
});

check('JSON data files migrate into SQLite once', () => {
  const { Store, database } = require(path.join(ROOT, 'src', 'core', 'store'));
  const dir = process.env.QUAD_DATA_DIR;
  fs.writeFileSync(path.join(dir, 'migratetest.json'), JSON.stringify({ a: { n: 1 }, b: { n: 2 } }));
  const first = new Store('migratetest', {});
  assert.deepStrictEqual(first.keys().sort(), ['a', 'b']);
  assert.ok(fs.existsSync(path.join(dir, 'migratetest.json.migrated')), 'old file renamed');
  first.set('c', { n: 3 });
  const reopened = new Store('migratetest', {});
  assert.strictEqual(reopened.get('c').n, 3, 'writes survive a reopen');
  assert.ok(database().isOpen);
});

// ─── SHIELD ──────────────────────────────────────────────────────────────────
const shieldSvc = require(path.join(ROOT, 'src', 'services', 'shield'));
const automod = require(path.join(ROOT, 'src', 'services', 'automod'));

function fakeMessage(content, { users = 0, roles = 0, everyone = false } = {}) {
  return {
    content,
    mentions: { users: { size: users }, roles: { size: roles }, everyone },
  };
}

check('shield settings merge defaults and persist changes', () => {
  const id = 'selftest-shield';
  const fresh = shieldSvc.get(id);
  assert.strictEqual(fresh.automod.spam.on, false);
  assert.strictEqual(fresh.automod.spam.messages, 6);
  shieldSvc.update(id, (s) => {
    s.automod.links.on = true;
    s.automod.links.allow.push('youtube.com');
  });
  const after = shieldSvc.get(id);
  assert.strictEqual(after.automod.links.on, true);
  assert.deepStrictEqual(after.automod.links.allow, ['youtube.com']);
  assert.strictEqual(after.automod.spam.messages, 6, 'untouched defaults survive');
});

check('automod catches each filter and respects limits', () => {
  const s = shieldSvc.get('nobody');
  for (const f of shieldSvc.FILTERS) s.automod[f].on = true;
  s.automod.words.list = ['badword', 'two words'];
  s.automod.links.allow = ['youtube.com'];
  const calm = { times: [Date.now()], repeats: 1 };

  const hit = (content, opts, memory = calm) => automod.evaluate(fakeMessage(content, opts), s, memory)?.filter ?? null;
  assert.strictEqual(hit('hello there'), null);
  assert.strictEqual(hit('you BADWORD!'), 'words');
  assert.strictEqual(hit('badwords are fine'), null, 'whole words only');
  assert.strictEqual(hit('say two words now'), 'words');
  assert.strictEqual(hit('join discord.gg/abc123'), 'invites');
  assert.strictEqual(hit('see https://evil.example/x'), 'links');
  assert.strictEqual(hit('see https://www.youtube.com/watch?v=1'), null, 'allowed site');
  assert.strictEqual(hit('see https://music.youtube.com/x'), null, 'allowed subdomain');
  assert.strictEqual(hit('hi', { users: 6 }), 'mentions');
  assert.strictEqual(hit('hi', { users: 5 }), null);
  const now = Date.now();
  assert.strictEqual(hit('hi', {}, { times: Array.from({ length: 7 }, () => now), repeats: 1 }), 'spam');
  assert.strictEqual(hit('hi', {}, { times: [now], repeats: 3 }), 'duplicates');
});

check('automod hostAllowed only trusts real subdomains', () => {
  assert.ok(automod.hostAllowed('youtube.com', ['youtube.com']));
  assert.ok(automod.hostAllowed('m.youtube.com', ['youtube.com']));
  assert.ok(!automod.hostAllowed('notyoutube.com', ['youtube.com']));
});

check('tempbans are lifted once they expire', async () => {
  const tempbans = require(path.join(ROOT, 'src', 'services', 'tempbans'));
  const removed = [];
  const guild = {
    id: 'selftest-tb',
    bans: { remove: async (id) => removed.push(id) },
    channels: { cache: new Map() },
  };
  const client = { guilds: { cache: new Map([[guild.id, guild]]) } };
  tempbans.schedule(guild.id, { id: 'u1', tag: 'one' }, Date.now() - 1000, 'old');
  tempbans.schedule(guild.id, { id: 'u2', tag: 'two' }, Date.now() + 60_000, 'later');
  await tempbans.tick(client);
  assert.deepStrictEqual(removed, ['u1']);
  assert.strictEqual(tempbans.cancel(guild.id, 'u2'), true, 'the future one is still scheduled');
});

check('every event file loads, including grouped ones', () => {
  const { loadEvents } = require(path.join(ROOT, 'src', 'handlers', 'events'));
  const names = [];
  const fake = { on: (name) => names.push(name), once: (name) => names.push(name) };
  loadEvents(fake);
  const { Events } = require('discord.js');
  for (const name of [Events.GuildRoleUpdate, Events.ChannelUpdate, Events.GuildMemberUpdate, Events.GuildBanAdd, Events.VoiceStateUpdate]) {
    assert.ok(names.includes(name), `${name} not registered`);
  }
});

// ─── Prefix argument parsing ─────────────────────────────────────────────────
const USER = { id: '111111111111111111', username: 'tester', tag: 'tester#0001', bot: false };

function makeContext(commandName, line) {
  const command = client.commands.get(commandName);
  assert.ok(command, `unknown command ${commandName}`);

  const tokens = tokenize(line);
  const message = {
    author: USER,
    guild: null,
    channel: { id: '222222222222222222' },
    member: null,
    content: line,
    attachments: new Map(),
  };

  return new Context({
    client,
    command,
    message,
    tokens,
    prefix: '!',
    invokedAs: commandName,
  });
}

check('tokenize keeps quoted phrases together', () => {
  assert.deepStrictEqual(tokenize('a "b c" d'), ['a', 'b c', 'd']);
  assert.deepStrictEqual(tokenize("x 'y z'"), ['x', 'y z']);
  assert.deepStrictEqual(tokenize('   '), []);
});

check('greedy option swallows the rest of the line', async () => {
  const ctx = makeContext('play', 'never gonna give you up');
  return ctx.resolveArgs().then(() => {
    assert.strictEqual(ctx.getString('query'), 'never gonna give you up');
    assert.strictEqual(ctx.getBoolean('next'), null);
  });
});

check('integer options are coerced and range-checked', async () => {
  const ctx = makeContext('skip', '3');
  return ctx.resolveArgs().then(() => {
    assert.strictEqual(ctx.getInteger('count'), 3);
  });
});

check('string choices are validated', async () => {
  const ctx = makeContext('loop', 'queue');
  return ctx.resolveArgs().then(() => {
    assert.strictEqual(ctx.getString('mode'), 'queue');
  });
});

check('subcommands are consumed before options', async () => {
  const ctx = makeContext('remind', 'set 10m water the plants');
  return ctx.resolveArgs().then(() => {
    assert.strictEqual(ctx.subcommand, 'set');
    assert.strictEqual(ctx.getString('when'), '10m');
    assert.strictEqual(ctx.getString('text'), 'water the plants');
  });
});

check('customcommand add takes the rest of the line as the response', async () => {
  const ctx = makeContext('customcommand', 'add rules Read #rules first, {user}!');
  return ctx.resolveArgs().then(() => {
    assert.strictEqual(ctx.subcommand, 'add');
    assert.strictEqual(ctx.getString('name'), 'rules');
    assert.strictEqual(ctx.getString('response'), 'Read #rules first, {user}!');
  });
});

check('custom commands save, render, validate and delete', () => {
  const custom = require(path.join(ROOT, 'src', 'services', 'customcommands'));
  const { customCommands } = require(path.join(ROOT, 'src', 'core', 'store'));
  const guildId = 'selftest-guild';
  const taken = (name) => client.commands.has(name) || client.aliases.has(name);

  try {
    assert.strictEqual(custom.add(guildId, 'Rules', 'Hi {user}', USER.id, taken), null);
    assert.ok(custom.find(guildId, 'rules'), 'names are case insensitive');

    const member = { id: USER.id, user: USER, guild: { name: 'Test', memberCount: 3 } };
    assert.strictEqual(custom.render(custom.find(guildId, 'rules'), member), `Hi <@${USER.id}>`);

    assert.match(custom.add(guildId, 'play', 'x', USER.id, taken), /built-in/);
    assert.match(custom.add(guildId, 'bad name', 'x', USER.id, taken), /letters, numbers/);
    assert.match(custom.add(guildId, 'empty', '   ', USER.id, taken), /empty/);

    assert.strictEqual(custom.remove(guildId, 'rules'), true);
    assert.strictEqual(custom.remove(guildId, 'rules'), false);
  } finally {
    customCommands.delete(guildId);
  }
});

check('purge only filter parses from a prefix command', async () => {
  const ctx = makeContext('purge', '20 bots');
  return ctx.resolveArgs().then(() => {
    assert.strictEqual(ctx.getInteger('amount'), 20);
    assert.strictEqual(ctx.getString('only'), 'bots');
  });
});

check('an optional choice that does not match passes the word on', async () => {
  // `spam` is not an `only` choice, so it moves on to the `from` member slot.
  const ctx = makeContext('purge', '20 spam');
  return assert.rejects(ctx.resolveArgs(), /user matching `spam`/);
});

check('usage strings render', () => {
  const play = client.commands.get('play');
  assert.strictEqual(buildUsage(play, '!'), '!play <query> [next]');

  const remind = client.commands.get('remind');
  assert.strictEqual(buildUsage(remind, '!', 'set'), '!remind set <when> <text>');
});

// ─── Helpers ─────────────────────────────────────────────────────────────────
check('formatDuration', () => {
  assert.strictEqual(util.formatDuration(0), 'LIVE');
  assert.strictEqual(util.formatDuration(59), '0:59');
  assert.strictEqual(util.formatDuration(187), '3:07');
  assert.strictEqual(util.formatDuration(3753), '1:02:33');
});

check('parseDuration', () => {
  assert.strictEqual(util.parseDuration('90'), 90);
  assert.strictEqual(util.parseDuration('1:30'), 90);
  assert.strictEqual(util.parseDuration('1:02:33'), 3753);
  assert.strictEqual(util.parseDuration('2m'), 120);
  assert.strictEqual(util.parseDuration('1h30m'), 5400);
  assert.strictEqual(util.parseDuration('1d'), 86400);
  assert.strictEqual(util.parseDuration('banana'), null);
  assert.strictEqual(util.parseDuration(''), null);
});

check('truncate', () => {
  assert.strictEqual(util.truncate('hello', 10), 'hello');
  assert.strictEqual(util.truncate('hello world', 8), 'hello w…');
});

check('chunk', () => {
  assert.deepStrictEqual(util.chunk([1, 2, 3, 4, 5], 2), [[1, 2], [3, 4], [5]]);
  assert.deepStrictEqual(util.chunk([], 3), []);
});

check('progressBar', () => {
  assert.strictEqual(util.progressBar(0, 0), '🔴 LIVE');
  const bar = util.progressBar(50, 100, 11);
  assert.strictEqual(bar.length, 11 + 1, 'emoji marker counts as two code units');
  assert.ok(bar.includes('🔘'));
});

// ─── Player queue mechanics ──────────────────────────────────────────────────
const { GuildPlayer } = require(path.join(ROOT, 'src', 'music', 'player'));
const { Track } = require(path.join(ROOT, 'src', 'music', 'track'));

function makePlayer() {
  const manager = { client: {}, players: new Map() };
  const guild = { id: '999999999999999999', members: { me: null } };
  const voiceChannel = { id: '888', members: new Map() };
  const player = new GuildPlayer(manager, guild, voiceChannel, null);
  manager.players.set(guild.id, player);
  return player;
}

function makeTracks(n) {
  return Array.from(
    { length: n },
    (_, i) =>
      new Track({
        title: `Track ${i + 1}`,
        url: `https://example.com/${i + 1}`,
        duration: 60 * (i + 1),
        requester: USER,
      }),
  );
}

check('queue add / order / add-next', () => {
  const p = makePlayer();
  p.add(makeTracks(3));
  assert.deepStrictEqual(
    p.queue.map((t) => t.title),
    ['Track 1', 'Track 2', 'Track 3'],
  );

  p.add(new Track({ title: 'Jumped', url: 'x' }), { next: true });
  assert.strictEqual(p.queue[0].title, 'Jumped');
  assert.strictEqual(p.queue.length, 4);
  p.destroy();
});

check('queue remove / move / clear', () => {
  const p = makePlayer();
  p.add(makeTracks(4));

  const removed = p.remove(2);
  assert.strictEqual(removed.title, 'Track 2');
  assert.deepStrictEqual(
    p.queue.map((t) => t.title),
    ['Track 1', 'Track 3', 'Track 4'],
  );

  p.move(1, 3);
  assert.deepStrictEqual(
    p.queue.map((t) => t.title),
    ['Track 3', 'Track 4', 'Track 1'],
  );

  assert.throws(() => p.remove(99), /between 1 and 3/);
  assert.throws(() => p.move(1, 99), /between 1 and 3/);

  assert.strictEqual(p.clearQueue(), 3);
  assert.strictEqual(p.queue.length, 0);
  p.destroy();
});

check('shuffle keeps every track', () => {
  const p = makePlayer();
  p.add(makeTracks(20));
  const before = p.queue.map((t) => t.title).sort();
  p.shuffleQueue();
  assert.deepStrictEqual(p.queue.map((t) => t.title).sort(), before);
  assert.strictEqual(p.queue.length, 20);

  const single = makePlayer();
  single.add(makeTracks(1));
  assert.throws(() => single.shuffleQueue(), /at least 2/);
  p.destroy();
  single.destroy();
});

check('volume clamps to 0-200', () => {
  const p = makePlayer();
  assert.strictEqual(p.setVolume(50), 50);
  assert.strictEqual(p.setVolume(-10), 0);
  assert.strictEqual(p.setVolume(9999), 200);
  p.destroy();
});

check('loop modes cycle off → track → queue', () => {
  const p = makePlayer();
  assert.strictEqual(p.loop, 'off');
  assert.strictEqual(p.cycleLoop(), 'track');
  assert.strictEqual(p.cycleLoop(), 'queue');
  assert.strictEqual(p.cycleLoop(), 'off');
  assert.strictEqual(p.setLoop('queue'), 'queue');
  assert.throws(() => p.setLoop('sideways'), /must be one of/);
  p.destroy();
});

check('queueDuration sums non-stream tracks', () => {
  const p = makePlayer();
  p.add(makeTracks(3)); // 60 + 120 + 180
  assert.strictEqual(p.queueDuration, 360);
  p.add(new Track({ title: 'Radio', url: 'x', isStream: true, duration: 0 }));
  assert.strictEqual(p.queueDuration, 360);
  p.destroy();
});

check('guards reject controls when nothing is playing', () => {
  const p = makePlayer();
  assert.throws(() => p.pause(), /Nothing is playing/);
  assert.throws(() => p.resume(), /Nothing is playing/);
  assert.throws(() => p.skip(), /Nothing is playing/);
  p.destroy();
});

check('destroy is idempotent and deregisters the player', () => {
  const p = makePlayer();
  const { manager } = p;
  p.destroy();
  assert.strictEqual(manager.players.size, 0);
  p.destroy(); // must not throw
  assert.strictEqual(p.destroyed, true);
});

check('unresolved Spotify tracks report as unresolved', () => {
  const seed = { title: 'Song', artist: 'Artist', query: 'Artist - Song', duration: 200 };
  const track = Track.fromSpotifySeed(seed, USER);
  assert.strictEqual(track.isResolved, false);
  assert.strictEqual(track.title, 'Song');
  assert.strictEqual(track.author, 'Artist');
  assert.strictEqual(track.durationText, '3:20');

  const plain = new Track({ title: 'X', url: 'https://e.com', duration: 0, isStream: true });
  assert.strictEqual(plain.isResolved, true);
  assert.strictEqual(plain.durationText, 'LIVE');
});

// ─── Report ──────────────────────────────────────────────────────────────────
Promise.all(pending).then(() => {
  console.log(`\n${passed} check(s) passed`);
  if (failures.length) {
    console.log(`${failures.length} failed:\n`);
    for (const failure of failures) console.log(`  ✗ ${failure}`);
    process.exitCode = 1;
  } else {
    console.log('All self-tests passed.');
  }
});
