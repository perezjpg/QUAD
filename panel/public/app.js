'use strict';

const $ = (sel) => document.querySelector(sel);

function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else node.setAttribute(k, v);
  }
  node.append(...children.map((c) => (c instanceof Node ? c : document.createTextNode(String(c)))));
  return node;
}

function toast(msg, kind = 'ok') {
  const t = el('div', { class: `toast ${kind}` }, msg);
  $('#toasts').append(t);
  setTimeout(() => t.remove(), 4000);
}

async function api(path, { method = 'GET', body } = {}) {
  const opts = { method, headers: {} };
  if (method !== 'GET') opts.headers['X-Panel-Request'] = '1';
  if (body !== undefined) {
    opts.headers['Content-Type'] = 'application/json';
    opts.body = JSON.stringify(body);
  }
  const res = await fetch(path, opts);
  if (res.status === 401) {
    location.href = '/login';
    throw new Error('Not logged in');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

async function busy(btn, fn) {
  btn.disabled = true;
  try {
    await fn();
  } catch (err) {
    toast(err.message, 'error');
  } finally {
    btn.disabled = false;
  }
}

const fmtMB = (n) => `${Math.round(n / 1024 / 1024)} MB`;
function fmtDuration(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60);
  return d ? `${d}d ${h}h` : h ? `${h}h ${m}m` : m ? `${m}m` : `${s}s`;
}

// ─── Pages ───────────────────────────────────────────────────────────────────
let current = 'dashboard';
function show(page) {
  current = page;
  for (const btn of document.querySelectorAll('.nav-btn')) btn.classList.toggle('active', btn.dataset.page === page);
  for (const name of ['dashboard', 'console', 'custom']) $(`#page-${name}`).classList.toggle('hidden', name !== page);
  if (page === 'custom') loadGuilds();
  if (page === 'console') scrollConsole();
}
document.querySelectorAll('.nav-btn').forEach((b) => b.addEventListener('click', () => show(b.dataset.page)));

$('#logout').addEventListener('click', async () => {
  await api('/api/logout', { method: 'POST' }).catch(() => {});
  location.href = '/login';
});

// ─── Dashboard ───────────────────────────────────────────────────────────────
const STATE_TEXT = { running: 'online', starting: 'starting', stopping: 'stopping', stopped: 'offline', crashed: 'crashed' };

function drawChart(history) {
  const canvas = $('#chart');
  const dpr = window.devicePixelRatio || 1;
  const w = canvas.clientWidth, h = canvas.clientHeight;
  canvas.width = w * dpr; canvas.height = h * dpr;
  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);
  const css = getComputedStyle(document.documentElement);
  const pad = { l: 46, r: 6, t: 8, b: 8 };
  const iw = w - pad.l - pad.r, ih = h - pad.t - pad.b;

  const maxRss = Math.max(256 * 1024 * 1024, ...history.map((p) => p.rss)) * 1.15;
  ctx.strokeStyle = css.getPropertyValue('--border');
  ctx.fillStyle = css.getPropertyValue('--muted');
  ctx.font = '11px system-ui';
  ['100%', '50%', '0%'].forEach((label, i) => {
    const y = pad.t + (ih * i) / 2;
    ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(w - pad.r, y); ctx.stroke();
    ctx.fillText(label, 4, y + 4);
  });

  const series = [
    { values: history.map((p) => p.cpu), color: css.getPropertyValue('--teal').trim() },
    { values: history.map((p) => p.rss / maxRss), color: css.getPropertyValue('--purple').trim() },
  ];
  for (const s of series) {
    const n = s.values.length;
    if (n < 2) continue;
    const x = (i) => pad.l + (iw * i) / (n - 1);
    const y = (v) => pad.t + ih * (1 - Math.max(0, Math.min(1, v)));
    ctx.beginPath();
    s.values.forEach((v, i) => (i ? ctx.lineTo(x(i), y(v)) : ctx.moveTo(x(i), y(v))));
    ctx.strokeStyle = s.color; ctx.lineWidth = 2; ctx.stroke();
  }
}

async function refresh() {
  let st;
  try {
    st = await api('/api/status');
  } catch {
    return;
  }
  const pill = $('#state');
  pill.className = `pill ${st.state}`;
  pill.textContent = STATE_TEXT[st.state] || st.state;

  const s = st.stats;
  $('#s-tag').textContent = s?.tag || (st.state === 'running' || st.state === 'starting' ? 'connecting…' : 'offline');
  $('#s-uptime').textContent = st.startedAt ? `Up for ${fmtDuration(Date.now() - st.startedAt)}` : '';
  $('#s-guilds').textContent = s ? s.guilds : '–';
  $('#s-members').textContent = s ? `about ${s.members} members · ${s.commands} commands` : '';
  $('#s-cpu').textContent = s ? `${s.cpuPercent}%` : '–';
  $('#s-ram').textContent = s ? fmtMB(s.rss) : '–';
  $('#s-ping').textContent = s?.ping != null ? `Discord ping ${s.ping} ms · ${s.voice} playing music` : '';

  const up = Boolean(st.startedAt);
  $('#b-start').disabled = up;
  $('#b-stop').disabled = !up;
  $('#b-restart').disabled = !up;
  $('#autorestart').checked = st.autoRestart;
  if (current === 'dashboard') drawChart(st.history);
}

$('#b-start').addEventListener('click', (e) => busy(e.target, () => api('/api/start', { method: 'POST' }).then(refresh)));
$('#b-stop').addEventListener('click', (e) => busy(e.target, () => api('/api/stop', { method: 'POST' }).then(refresh)));
$('#b-restart').addEventListener('click', (e) => busy(e.target, () => api('/api/restart', { method: 'POST' }).then(refresh)));
$('#b-deploy').addEventListener('click', (e) =>
  busy(e.target, async () => {
    const { ok } = await api('/api/deploy', { method: 'POST' });
    toast(ok ? 'Slash commands updated.' : 'Update failed. Check the console.', ok ? 'ok' : 'error');
  }),
);
$('#autorestart').addEventListener('change', (e) =>
  api('/api/autorestart', { method: 'POST', body: { enabled: e.target.checked } }).catch((err) => toast(err.message, 'error')),
);

// ─── Console ─────────────────────────────────────────────────────────────────
const consoleEl = $('#console');

function lineClass(entry) {
  if (entry.source === 'panel') return 'l-panel';
  if (/\bERROR\b/.test(entry.line)) return 'l-error';
  if (/\bWARN\b/.test(entry.line)) return 'l-warn';
  return 'l-info';
}
function addLine(entry) {
  consoleEl.append(el('div', { class: lineClass(entry) }, entry.line || ' '));
  while (consoleEl.childElementCount > 1000) consoleEl.firstChild.remove();
  if ($('#follow').checked) scrollConsole();
}
function scrollConsole() {
  consoleEl.scrollTop = consoleEl.scrollHeight;
}

async function startConsole() {
  const lines = await api('/api/logs').catch(() => []);
  consoleEl.replaceChildren();
  lines.forEach(addLine);
  const stream = new EventSource('/api/logs/stream');
  stream.onmessage = (e) => addLine(JSON.parse(e.data));
}

// ─── Custom commands ─────────────────────────────────────────────────────────
async function loadGuilds() {
  const select = $('#guild');
  try {
    const guilds = await api('/api/guilds');
    const keep = select.value;
    select.replaceChildren(...guilds.map((g) => el('option', { value: g.id }, g.name)));
    if (guilds.some((g) => g.id === keep)) select.value = keep;
    await loadCustom();
  } catch (err) {
    select.replaceChildren();
    $('#custom-rows').replaceChildren(el('tr', {}, el('td', { class: 'empty', colspan: 3 }, err.message)));
  }
}

async function loadCustom() {
  const guild = $('#guild').value;
  const rows = $('#custom-rows');
  if (!guild) return;
  const list = await api(`/api/custom?guild=${encodeURIComponent(guild)}`);
  const names = Object.keys(list).sort();
  if (!names.length) {
    rows.replaceChildren(el('tr', {}, el('td', { class: 'empty', colspan: 3 }, 'No custom commands yet.')));
    return;
  }
  rows.replaceChildren(
    ...names.map((name) =>
      el('tr', {},
        el('td', { class: 'name' }, name),
        el('td', { class: 'reply' }, list[name].response),
        el('td', { class: 'actions' },
          el('button', { class: 'btn btn-sm', onclick: () => {
            $('#c-name').value = name;
            $('#c-response').value = list[name].response;
            $('#c-response').focus();
          } }, 'Edit'),
          ' ',
          el('button', { class: 'btn btn-sm btn-danger', onclick: (e) => busy(e.target, async () => {
            await api(`/api/custom?guild=${encodeURIComponent(guild)}&name=${encodeURIComponent(name)}`, { method: 'DELETE' });
            toast(`Deleted ${name}.`);
            await loadCustom();
          }) }, 'Delete'),
        ),
      ),
    ),
  );
}

$('#guild').addEventListener('change', () => loadCustom().catch((err) => toast(err.message, 'error')));
$('#custom-form').addEventListener('submit', (e) => {
  e.preventDefault();
  busy(e.submitter, async () => {
    const name = $('#c-name').value.trim().toLowerCase();
    await api('/api/custom', {
      method: 'POST',
      body: { guild: $('#guild').value, name, response: $('#c-response').value },
    });
    toast(`Saved ${name}.`);
    $('#custom-form').reset();
    await loadCustom();
  });
});

// ─── Go ──────────────────────────────────────────────────────────────────────
refresh();
setInterval(refresh, 5000);
startConsole();
window.addEventListener('resize', refresh);
