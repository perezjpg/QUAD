'use strict';

/**
 * QUAD Panel: a small web panel that runs the bot as a child process.
 * No extra dependencies. Start it with `npm run panel`.
 */
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { fork } = require('node:child_process');

const ROOT = path.join(__dirname, '..');
require('dotenv').config({ path: path.join(ROOT, '.env'), quiet: true });

const PASSWORD = process.env.PANEL_PASSWORD || '';
const PORT = Number(process.env.PANEL_PORT) || 3030;
const HOST = process.env.PANEL_HOST || '0.0.0.0';
const AUTOSTART = process.env.PANEL_AUTOSTART !== 'false';
const PUBLIC = path.join(__dirname, 'public');
const SESSION_MS = 7 * 24 * 3600 * 1000;

if (!PASSWORD) {
  console.error('Set PANEL_PASSWORD in .env before starting the panel.');
  process.exit(1);
}

// ─── Bot process ─────────────────────────────────────────────────────────────

const LOG_LIMIT = 1000;
const HISTORY_LIMIT = 360; // 30 minutes at one sample every 5 seconds

const bot = {
  child: null,
  state: 'stopped', // stopped | starting | running | stopping | crashed
  startedAt: null,
  stopping: false,
  autoRestart: true,
  crashes: [],
  logs: [],
  history: [],
  lastCpu: null,
  stats: null,
};

const listeners = new Set();
let pending = new Map();
let nextId = 1;

function log(line, source = 'bot') {
  const entry = { t: Date.now(), line, source };
  console.log(source === 'panel' ? `[panel] ${line}` : line); // so journalctl still sees everything
  bot.logs.push(entry);
  if (bot.logs.length > LOG_LIMIT) bot.logs.shift();
  for (const send of listeners) send(entry);
}

function pipeLines(stream) {
  let buffer = '';
  stream.setEncoding('utf8');
  stream.on('data', (chunk) => {
    buffer += chunk;
    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop();
    for (const line of lines) log(line.replace(/\x1b\[[0-9;]*m/g, ''));
  });
}

function request(type, payload, timeoutMs = 5000) {
  return new Promise((resolve, reject) => {
    if (!bot.child?.connected) return reject(new Error('The bot is not running.'));
    const id = nextId++;
    const timer = setTimeout(() => {
      pending.delete(id);
      reject(new Error('The bot did not answer in time.'));
    }, timeoutMs);
    pending.set(id, { resolve, reject, timer });
    bot.child.send({ id, type, payload });
  });
}

function startBot() {
  if (bot.child) return false;
  bot.state = 'starting';
  bot.stopping = false;
  bot.startedAt = Date.now();
  bot.lastCpu = null;
  log('Starting the bot…', 'panel');

  const child = fork(path.join(ROOT, 'src', 'index.js'), [], {
    cwd: ROOT,
    stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
    env: { ...process.env, NO_COLOR: '1' },
  });
  bot.child = child;
  pipeLines(child.stdout);
  pipeLines(child.stderr);

  child.on('message', (msg) => {
    const waiter = msg && pending.get(msg.id);
    if (!waiter) return;
    pending.delete(msg.id);
    clearTimeout(waiter.timer);
    if (msg.ok) waiter.resolve(msg.data);
    else waiter.reject(new Error(msg.error));
  });

  child.on('exit', (code, signal) => {
    for (const waiter of pending.values()) {
      clearTimeout(waiter.timer);
      waiter.reject(new Error('The bot stopped.'));
    }
    pending = new Map();
    bot.child = null;
    bot.stats = null;

    if (bot.stopping) {
      bot.state = 'stopped';
      log('Bot stopped.', 'panel');
      return;
    }

    bot.state = 'crashed';
    log(`Bot exited unexpectedly (code ${code ?? signal}).`, 'panel');

    // Restart after a crash, but give up if it keeps dying so a bad token
    // does not loop forever.
    const now = Date.now();
    bot.crashes = bot.crashes.filter((t) => now - t < 5 * 60_000);
    bot.crashes.push(now);
    if (bot.autoRestart && bot.crashes.length <= 3) {
      log('Restarting in 5 seconds…', 'panel');
      setTimeout(() => {
        if (bot.state === 'crashed') startBot();
      }, 5000);
    } else if (bot.autoRestart) {
      log('Crashed 3 times in 5 minutes. Not restarting until you press Start.', 'panel');
    }
  });

  return true;
}

function stopBot() {
  const child = bot.child;
  if (!child) return Promise.resolve(false);
  bot.stopping = true;
  bot.state = 'stopping';
  log('Stopping the bot…', 'panel');

  return new Promise((resolve) => {
    const force = setTimeout(() => child.kill(), 8000);
    child.once('exit', () => {
      clearTimeout(force);
      resolve(true);
    });
    // Ask nicely so it saves its data. Windows has no real SIGTERM.
    request('shutdown').catch(() => child.kill());
  });
}

async function sample() {
  if (!bot.child?.connected) return;
  try {
    const s = await request('stats');
    if (s.ready && bot.state === 'starting') {
      bot.state = 'running';
      bot.crashes = [];
    }
    let cpu = 0;
    if (bot.lastCpu) {
      const used = s.cpu.user + s.cpu.system - (bot.lastCpu.user + bot.lastCpu.system);
      cpu = Math.max(0, used / 1000 / (s.at - bot.lastCpu.at)); // fraction of one core
    }
    bot.lastCpu = { ...s.cpu, at: s.at };
    bot.stats = { ...s, cpuPercent: Math.round(cpu * 1000) / 10 };
    bot.history.push({ t: s.at, cpu, rss: s.rss });
    if (bot.history.length > HISTORY_LIMIT) bot.history.shift();
  } catch {
    // The bot is busy starting or stopping. The next sample will catch up.
  }
}
setInterval(sample, 5000).unref();

function runDeploy() {
  return new Promise((resolve) => {
    log('Registering slash commands…', 'panel');
    const child = fork(path.join(ROOT, 'src', 'deploy-commands.js'), [], {
      cwd: ROOT,
      stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
      env: { ...process.env, NO_COLOR: '1' },
    });
    pipeLines(child.stdout);
    pipeLines(child.stderr);
    child.on('exit', (code) => resolve(code === 0));
  });
}

// ─── Sessions ────────────────────────────────────────────────────────────────

const sessions = new Map();
const attempts = new Map();

function cookies(req) {
  const out = {};
  for (const part of (req.headers.cookie || '').split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k) out[k] = decodeURIComponent(v.join('='));
  }
  return out;
}

function authed(req) {
  const token = cookies(req).quad_session;
  const expires = token && sessions.get(token);
  if (!expires) return false;
  if (expires < Date.now()) {
    sessions.delete(token);
    return false;
  }
  return true;
}

function passwordMatches(given) {
  const a = crypto.createHash('sha256').update(String(given ?? '')).digest();
  const b = crypto.createHash('sha256').update(PASSWORD).digest();
  return crypto.timingSafeEqual(a, b);
}

function tooManyAttempts(ip) {
  const now = Date.now();
  const recent = (attempts.get(ip) || []).filter((t) => now - t < 60_000);
  attempts.set(ip, recent);
  return recent.length >= 5;
}

// ─── HTTP ────────────────────────────────────────────────────────────────────

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
};

function send(res, status, body, headers = {}) {
  const isJson = typeof body !== 'string' && !Buffer.isBuffer(body);
  res.writeHead(status, {
    'Content-Type': isJson ? 'application/json' : 'text/plain; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    ...headers,
  });
  res.end(isJson ? JSON.stringify(body) : body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (c) => {
      raw += c;
      if (raw.length > 64_000) {
        reject(new Error('Body too large'));
        req.destroy();
      }
    });
    req.on('end', () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(new Error('Invalid JSON'));
      }
    });
  });
}

function serveStatic(res, file) {
  const full = path.join(PUBLIC, file);
  if (!full.startsWith(PUBLIC)) return send(res, 404, 'Not found');
  fs.readFile(full, (err, data) => {
    if (err) return send(res, 404, 'Not found');
    res.writeHead(200, {
      'Content-Type': TYPES[path.extname(full)] || 'application/octet-stream',
      'Cache-Control': 'no-cache',
      'X-Content-Type-Options': 'nosniff',
    });
    res.end(data);
  });
}

function status() {
  return {
    state: bot.state,
    startedAt: bot.child ? bot.startedAt : null,
    autoRestart: bot.autoRestart,
    stats: bot.stats,
    history: bot.history,
  };
}

const routes = {
  'GET /api/status': () => status(),
  'GET /api/logs': () => bot.logs,
  'POST /api/start': () => ({ started: startBot() }),
  'POST /api/stop': async () => ({ stopped: await stopBot() }),
  'POST /api/restart': async () => {
    await stopBot();
    return { started: startBot() };
  },
  'POST /api/deploy': async () => ({ ok: await runDeploy() }),
  'POST /api/autorestart': (body) => {
    bot.autoRestart = Boolean(body.enabled);
    return { autoRestart: bot.autoRestart };
  },
  'GET /api/guilds': () => request('guilds'),
  'GET /api/custom': (_b, q) => request('customList', { guildId: q.get('guild') }),
  'POST /api/custom': (body) =>
    request('customAdd', { guildId: body.guild, name: body.name, response: body.response }),
  'DELETE /api/custom': (_b, q) =>
    request('customRemove', { guildId: q.get('guild'), name: q.get('name') }),
};

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://panel');
  const ip = req.socket.remoteAddress;

  if (req.method === 'POST' && url.pathname === '/api/login') {
    if (tooManyAttempts(ip)) return send(res, 429, { error: 'Too many tries. Wait a minute.' });
    const body = await readBody(req).catch(() => ({}));
    if (!passwordMatches(body.password)) {
      attempts.get(ip).push(Date.now());
      return send(res, 401, { error: 'Wrong password.' });
    }
    const token = crypto.randomBytes(32).toString('hex');
    sessions.set(token, Date.now() + SESSION_MS);
    return send(res, 200, { ok: true }, {
      'Set-Cookie': `quad_session=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${SESSION_MS / 1000}`,
    });
  }

  if (url.pathname === '/login') return serveStatic(res, 'login.html');
  if (url.pathname === '/style.css') return serveStatic(res, 'style.css');

  if (!authed(req)) {
    if (url.pathname.startsWith('/api/')) return send(res, 401, { error: 'Not logged in.' });
    res.writeHead(302, { Location: '/login' });
    return res.end();
  }

  if (url.pathname === '/api/logout' && req.method === 'POST') {
    sessions.delete(cookies(req).quad_session);
    return send(res, 200, { ok: true }, { 'Set-Cookie': 'quad_session=; Path=/; Max-Age=0' });
  }

  if (url.pathname === '/api/logs/stream') {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-store',
      Connection: 'keep-alive',
    });
    const push = (entry) => res.write(`data: ${JSON.stringify(entry)}\n\n`);
    listeners.add(push);
    const ping = setInterval(() => res.write(': ping\n\n'), 25_000);
    req.on('close', () => {
      clearInterval(ping);
      listeners.delete(push);
    });
    return;
  }

  const handler = routes[`${req.method} ${url.pathname}`];
  if (handler) {
    // Browsers will not add this header on a cross site form post.
    if (req.method !== 'GET' && req.headers['x-panel-request'] !== '1') {
      return send(res, 403, { error: 'Missing request header.' });
    }
    try {
      const body = req.method === 'POST' ? await readBody(req) : {};
      return send(res, 200, (await handler(body, url.searchParams)) ?? {});
    } catch (err) {
      return send(res, 400, { error: err.message });
    }
  }

  if (req.method === 'GET' && (url.pathname === '/' || url.pathname === '/app.js')) {
    return serveStatic(res, url.pathname === '/' ? 'index.html' : 'app.js');
  }
  send(res, 404, 'Not found');
});

server.listen(PORT, HOST, () => {
  console.log(`QUAD Panel on http://${HOST === '0.0.0.0' ? 'localhost' : HOST}:${PORT}`);
  if (AUTOSTART) startBot();
});

async function quit() {
  await stopBot();
  process.exit(0);
}
process.on('SIGINT', quit);
process.on('SIGTERM', quit);
