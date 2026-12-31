'use strict';
{
// ---------- What the planner page holds ----------
const MEALS = ['Breakfast', 'Lunch', 'Dinner', 'Snacks'];
const NUTS = [['a', 'Amt.', 'Amount'], ['c', 'Cal.', 'Calories'], ['f', 'Fat', 'Fat'], ['b', 'Carbs', 'Carbs'], ['i', 'Fiber', 'Fiber'], ['r', 'Prot.', 'Protein']];
const SUMMED = ['c', 'f', 'b', 'i', 'r'];
const CARDIO = [['t', 'Time'], ['d', 'Distance'], ['i', 'Intensity'], ['k', 'Calories']];
const MIN = { f: 5, x: 14, c: 3 };
const MOODS = [['Great', 'M7 13h10q-1 6-5 6t-5-6z'], ['Good', 'M8 14q4 4 8 0'], ['Okay', 'M8 15.500h8'], ['Unsure', 'M8 16q2-2 4 0t4 0'], ['Sad', 'M8 17q4-4 8 0'], ['Tired', 'M10 16.500a2 2 0 104 0a2 2 0 10-4 0']];
const STAR = 'M12 3l2.7 5.9 6.3.700-4.7 4.3 1.3 6.300L12 17l-5.6 3.2 1.3-6.300L3 9.600l6.3-.700z';
const DROP = 'M12 3q7 8 7 12a7 7 0 01-14 0q0-4 7-12z';
const BOX = 'M4 7h16v10H4z';

const $ = id => document.getElementById(id);
const all = (s, r = document) => [...r.querySelectorAll(s)];
const pad = n => String(n).padStart(2, '0');
const iso = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const shift = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
const num = v => { const n = parseFloat(String(v ?? '').replace(/,(?=\d{3}(\D|$))/g, '').replace(',', '.')); return isFinite(n) ? n : 0; };
const show = n => n ? String(Math.round(n * 10) / 10) : '';
const isDay = s => /^\d{4}-\d\d-\d\d$/.test(s) && iso(parse(s)) === s;

// ---------- Saving: one entry per day, on this device ----------
const PRE = 'day:';
const read = d => { try { return JSON.parse(localStorage.getItem(PRE + d)) || {}; } catch { return {}; } };
const write = (d, o) => {
  try {
    const keep = Object.fromEntries(Object.entries(o).filter(([, v]) => v !== '' && v !== 0 && v !== false && v != null));
    if (Object.keys(keep).length) localStorage.setItem(PRE + d, JSON.stringify(keep));
    else localStorage.removeItem(PRE + d);
    return true;
  } catch { toast('Not saved: this device has no room left for the planner.'); return false; }
};
const listDays = () => { try { return Object.keys(localStorage).filter(k => k.startsWith(PRE)).map(k => k.slice(4)).filter(isDay).sort().reverse(); } catch { return []; } };

let now = iso(new Date()), cur = now, D = {}, shown = 60, timer, pending;

// ---------- Drawing the page ----------
const cell = (k, label, mode) => `<input data-k="${k}" aria-label="${label}" autocomplete="off" enterkeyhint="next"${mode ? ' inputmode="decimal"' : ''}>`;
const foodRow = (m, r) => `<div class="row">${cell(`f${m}_${r}_p`, `${MEALS[m]} product ${r + 1}`)}${NUTS.map(([c, , n]) => cell(`f${m}_${r}_${c}`, `${MEALS[m]} ${r + 1} ${n}`, c !== 'a')).join('')}</div>`;
const liftRow = r => `<div class="row">${cell(`x${r}_n`, `Exercise ${r + 1}`)}${[1, 2, 3, 4, 5, 6].map(s => cell(`x${r}_${s}`, `Exercise ${r + 1} set ${s}`)).join('')}</div>`;
const cardioRow = r => `<div class="row">${cell(`c${r}_n`, `Cardio ${r + 1}`)}${CARDIO.map(([c, n]) => cell(`c${r}_${c}`, `Cardio ${r + 1} ${n}`, c === 'k')).join('')}</div>`;
const sums = id => NUTS.map(([c]) => `<span id="${id}${c}"></span>`).join('');
const rowsFor = (pre, min) => Object.keys(D).reduce((n, k) => { const m = k.match(/^(f\d_|x|c)(\d+)_/); return m && m[1] === pre && D[k] ? Math.max(n, +m[2] + 2) : n; }, min);
const times = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('');

function draw() {
  $('meals').className = 'food';
  $('meals').innerHTML = `<div class="meal"><span></span><div class="row hd"><span>Products</span>${NUTS.map(n => `<span>${n[1]}</span>`).join('')}</div></div>` +
    MEALS.map((n, m) => `<div class="meal m${m}"><div class="lab">${n}</div><div data-g="f${m}_">${times(rowsFor(`f${m}_`, MIN.f), r => foodRow(m, r))}</div>
      <div class="row sub"><span>Subtotal<input data-k="mt${m}" placeholder="time" aria-label="${n} time" autocomplete="off"></span>${sums('s' + m)}</div></div>`).join('') +
    `<div class="row tot"><span>Total</span>${sums('t')}</div>`;
  $('lift').innerHTML = `<div class="row hd"><span>Exercise</span>${times(6, i => `<span>Set ${i + 1}</span>`)}</div><div data-g="x">${times(rowsFor('x', MIN.x), liftRow)}</div>`;
  $('cardio').innerHTML = `<div class="row hd"><span>Cardio</span>${CARDIO.map(c => `<span>${c[1]}</span>`).join('')}</div><div data-g="c">${times(rowsFor('c', MIN.c), cardioRow)}</div>`;
  fill(document);
  rates(); totals(); again(); week();
  const d = parse(cur), t = { weekday: 'long', month: 'long', day: 'numeric' };
  if (cur.slice(0, 4) !== now.slice(0, 4)) t.year = 'numeric';
  if (innerWidth < 620) t.weekday = t.month = 'short';
  $('title').textContent = d.toLocaleDateString(undefined, t);
  $('pick').value = cur; $('today').disabled = cur === now;
}
const fill = root => all('[data-k]', root).forEach(e => { const v = D[e.dataset.k]; if (e.type === 'checkbox') e.checked = !!v; else e.value = v ?? ''; });

function makeRates() {
  const svg = d => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
  const steps = (key, n, name, d) => all(`[data-r=${key}]`).forEach(e => e.innerHTML = times(n, i => `<button data-n="${i + 1}" aria-label="${name} ${i + 1} of ${n}">${svg(`<path d="${d}"/>`)}</button>`));
  all('[data-r=mood]').forEach(e => e.innerHTML = MOODS.map(([n, m], i) => `<button data-n="${i + 1}" title="${n}" aria-label="Mood: ${n}">${svg(`<circle cx="12" cy="12" r="10"/>${n === 'Tired' ? '<path d="M7 9.500h3M14 9.500h3"/>' : '<path d="M9 8.500v1.500M15 8.500v1.5"/>'}<path d="${m}"/>`)}</button>`).join(''));
  steps('en', 7, 'Energy', BOX); steps('act', 7, 'Activity', BOX); steps('h2o', 8, 'Water', DROP); steps('rate', 5, 'Workout rating', STAR);
}
function rates() {
  all('.rate').forEach(e => { const k = e.dataset.r, v = D[k] || 0; all('button', e).forEach(b => { const n = +b.dataset.n, on = k === 'mood' ? n === v : n <= v; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }); });
}
const total = (o, c, m = '\\d') => { const re = new RegExp(`^f${m}_\\d+_${c}$`); return Object.keys(o).reduce((s, k) => re.test(k) ? s + num(o[k]) : s, 0); };
function totals() {
  for (const c of SUMMED) { MEALS.forEach((_, m) => $('s' + m + c).textContent = show(total(D, c, m))); $('t' + c).textContent = show(total(D, c)); }
}
function week() {
  const s = shift(cur, -parse(cur).getDay()), have = new Set(listDays());
  $('week').innerHTML = times(7, i => { const d = shift(s, i); return `<button data-d="${d}" class="${have.has(d) ? 'has' : ''}" ${d === cur ? 'aria-current="date"' : ''} aria-label="${parse(d).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}">${'SMTWTFS'[i]}<b>${parse(d).getDate()}</b><i></i></button>`; });
}

// ---------- Repeat the last workout ----------
const hasLift = o => Object.keys(o).some(k => /^[xc]\d+_n$/.test(k) && o[k]);
const lastLift = () => listDays().find(d => d < cur && hasLift(read(d)));
function again() {
  const d = hasLift(D) ? null : lastLift();
  $('again').hidden = !d;
  if (d) { $('again').dataset.d = d; $('again').textContent = `Copy exercises from ${read(d).wn || parse(d).toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' })}`; }
}
$('again').onclick = () => {
  const from = read($('again').dataset.d), day = cur, put = [];
  for (const k in from) if ((/^[xc]\d+_n$/.test(k) || k === 'wn') && !D[k]) { D[k] = from[k]; put.push(k); }
  write(cur, D); draw();
  toast('Exercises copied', () => { const o = read(day); put.forEach(k => { if (o[k] === from[k]) delete o[k]; }); write(day, o); open(day); });
};

// ---------- Heart rate copied from Apple Health by the Shortcuts app: one reading per line ----------
const HR = ['hra', 'hrl', 'hrh'];
function readings(text) {
  const parts = String(text).split(/[\r\n;]+|,\s+/).map(s => s.trim()).filter(Boolean);
  const nums = parts.map(s => { const m = s.match(/^(\d{2,3}(?:[.,]\d+)?)\s*(?:bpm|count\/min)?$/i); return m ? parseFloat(m[1].replace(',', '.')) : NaN; });
  return nums.length && nums.every(n => n >= 20 && n <= 260) ? nums : null;
}
function heart(text) {
  const n = readings(text);
  if (!n) { toast(String(text).trim() ? 'That is not heart rate from Health. Run the shortcut, then paste again.' : 'Nothing copied. Run the shortcut first; Health may have no heart rate for that time.'); return false; }
  const day = cur, before = HR.map(k => D[k]);
  const now3 = [n.reduce((a, b) => a + b) / n.length, n.reduce((a, b) => Math.min(a, b)), n.reduce((a, b) => Math.max(a, b))].map(v => String(Math.round(v)));
  HR.forEach((k, i) => D[k] = now3[i]);
  if (!write(cur, D)) return false;
  fill($('heart')); week();
  toast(`Heart rate added to ${parse(day).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}`, () => {
    const o = read(day); HR.forEach((k, i) => { if (o[k] === now3[i]) o[k] = before[i]; }); write(day, o); open(day);
  });
  return true;
}
$('health').onclick = async () => {
  let text;
  try { text = await navigator.clipboard.readText(); } catch { $('hbox').hidden = false; $('hpaste').focus(); return; }
  if (heart(text)) $('hbox').hidden = true;
};
// A one-line box would run the readings together, so take the pasted text directly.
$('hpaste').onpaste = e => { e.preventDefault(); if (heart(e.clipboardData.getData('text'))) $('hbox').hidden = true; };

// ---------- Typing and tapping ----------
function grow(k) {
  const m = k.match(/^(f(\d)_|x|c)(\d+)_/); if (!m) return;
  const g = document.querySelector(`[data-g="${m[1]}"]`), n = g.children.length;
  if (+m[3] === n - 1) g.insertAdjacentHTML('beforeend', m[2] ? foodRow(+m[2], n) : m[1] === 'x' ? liftRow(n) : cardioRow(n));
}
document.addEventListener('input', e => {
  const k = e.target.dataset?.k; if (!k) return;
  const had = Object.values(D).some(Boolean);
  D[k] = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
  all(`[data-k="${k}"]`).forEach(o => { if (o !== e.target) o.value = D[k]; });
  write(cur, D);
  if (D[k]) grow(k);
  if (k[0] === 'f') totals();
  if (/^[xc]\d+_n$/.test(k)) again();
  if (had !== Object.values(D).some(Boolean)) week();
});
document.addEventListener('keydown', e => {
  if (e.key !== 'Enter' || e.isComposing || !e.target.matches('.page input[data-k]:not([type=checkbox])')) return;
  e.preventDefault();
  const f = all('input[data-k],textarea', e.target.closest('.page')); f[f.indexOf(e.target) + 1]?.focus();
});
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  const r = b.closest('.rate');
  if (r) { const n = +b.dataset.n, k = r.dataset.r; D[k] = D[k] === n ? (k === 'mood' ? 0 : n - 1) : n; write(cur, D); rates(); week(); }
  else if (b.dataset.d && b.id !== 'again') { open(b.dataset.d); if (document.body.dataset.v === 'hist') go('food'); }
  else if (b.dataset.go) go(b.dataset.go);
});
function open(d) { cur = d; D = read(d); draw(); }
function go(v) {
  document.body.dataset.v = v;
  const wide = matchMedia('(min-width:1000px)').matches;
  all('[data-go]').forEach(b => { const on = b.dataset.go === v || (wide && v === 'fit' && b.dataset.go === 'food'); on ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'); });
  if (v === 'hist') history();
  scrollTo(0, 0);
}
matchMedia('(min-width:1000px)').addEventListener('change', () => go(document.body.dataset.v));
$('prev').onclick = () => open(shift(cur, -1));
$('next').onclick = () => open(shift(cur, 1));
$('today').onclick = () => { now = iso(new Date()); open(now); };
$('pick').onclick = () => { try { $('pick').showPicker(); } catch { /* the iPad opens its own picker */ } };
$('pick').onchange = () => { if (isDay($('pick').value)) open($('pick').value); };
// Left open overnight: move on to the new day.
document.addEventListener('visibilitychange', () => {
  const t = iso(new Date()); if (document.hidden || t === now) return;
  const follow = cur === now; now = t; follow ? open(t) : draw();
});
// Same planner open in a second window.
addEventListener('storage', e => { if (e.key === PRE + cur) open(cur); });

// ---------- History ----------
function history() {
  const days = listDays().filter(d => d <= now), data = days.map(d => [d, read(d)]);
  const wk = data.filter(([d]) => d > shift(now, -7)), cals = wk.map(([, o]) => total(o, 'c')).filter(Boolean);
  const wts = data.filter(([d, o]) => d > shift(now, -30) && num(o.wt)).map(([, o]) => num(o.wt));
  const diff = wts.length > 1 ? Math.round((wts[0] - wts[wts.length - 1]) * 10) / 10 : null;
  const stat = [['Average calories, last 7 days', cals.length ? Math.round(cals.reduce((a, b) => a + b) / cals.length).toLocaleString() : '–'],
    ['Workouts, last 7 days', wk.filter(([, o]) => hasLift(o)).length], ['Weight change, last 30 days', diff === null ? '–' : (diff > 0 ? '+' : diff < 0 ? '−' : '') + Math.abs(diff)]];
  $('sum').innerHTML = stat.map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('');
  const list = data.slice(0, shown), max = Math.max(1, ...list.map(([, o]) => total(o, 'c')));
  $('days').replaceChildren(...list.map(([d, o]) => {
    const b = document.createElement('button'), c = total(o, 'c'); b.dataset.d = d;
    const add = (t, cls) => { const s = document.createElement('span'); s.className = cls || ''; s.textContent = t; b.append(s); return s; };
    add(parse(d).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }));
    const bar = add(c ? Math.round(c).toLocaleString() + ' cal' : 'No calories', 'bar');
    if (c) { const i = document.createElement('i'); i.style.width = c / max * 55 + '%'; bar.prepend(i); }
    add(o.wt ? 'Wt ' + o.wt : ''); add(o.hra ? '♥ ' + o.hra : '').title = 'Average heart rate'; add([o.wn || (hasLift(o) ? 'Workout' : ''), o.rate ? '★'.repeat(Math.min(5, o.rate)) : ''].filter(Boolean).join('  '), 'w');
    return b;
  }));
  if (!list.length) $('days').textContent = 'Nothing here yet. Days show up as soon as you write on them.';
  $('more').hidden = data.length <= shown;
}
$('more').onclick = () => { shown += 60; history(); };

// ---------- Backup ----------
$('save').onclick = async () => {
  const body = JSON.stringify({ app: 'planner', version: 1, days: Object.fromEntries(listDays().map(d => [d, read(d)])) });
  const file = new File([body], `planner-backup-${iso(new Date())}.json`, { type: 'application/json' });
  if (navigator.maxTouchPoints > 1 && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
};
$('load').onclick = () => $('file').click();
$('file').onchange = async () => {
  const f = $('file').files[0]; $('file').value = ''; if (!f) return;
  try {
    const j = JSON.parse(await f.text()); if (j.app !== 'planner') throw 0;
    pending = Object.entries(j.days).filter(([d, o]) => isDay(d) && o && typeof o === 'object')
      .map(([d, o]) => [d, Object.fromEntries(Object.entries(o).filter(([k, v]) => /^\w{1,12}$/.test(k) && ['string', 'number', 'boolean'].includes(typeof v)))]);
    const have = new Set(listDays()), over = pending.filter(([d]) => have.has(d)).length;
    $('askt').textContent = `This backup has ${pending.length} ${pending.length === 1 ? 'day' : 'days'}. ` + (over ? `${over} of them already on this device will be replaced by the backup.` : 'Nothing on this device will be replaced.');
    $('ask').hidden = false;
  } catch { toast('That file is not a planner backup.'); }
};
$('no').onclick = () => { $('ask').hidden = true; pending = null; };
$('yes').onclick = () => {
  const ok = pending.every(([d, o]) => write(d, o)); $('ask').hidden = true; pending = null;
  open(cur); history(); if (ok) toast('Backup restored');
};

function toast(t, undo) {
  const e = $('toast'), b = e.lastElementChild; e.firstElementChild.textContent = t; e.hidden = false; b.hidden = !undo;
  b.onclick = () => { e.hidden = true; undo(); };
  clearTimeout(timer); timer = setTimeout(() => e.hidden = true, 6000);
}

// ---------- Start ----------
makeRates(); open(now); go('food');
const apple = /iPad|iPhone/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
let tipped; try { tipped = localStorage.getItem('tip'); } catch { /* storage is off */ }
$('tip').hidden = !apple || navigator.standalone || !!tipped;
$('tipx').onclick = () => { $('tip').hidden = true; try { localStorage.setItem('tip', '1'); } catch { /* storage is off */ } };
navigator.storage?.persist?.().catch(() => {});
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(() => $('off').textContent = 'Could not set up offline use. Open the app once more with internet.');
  navigator.serviceWorker.ready.then(() => $('off').textContent = 'Ready: this app opens and saves without internet.');
} else $('off').textContent = 'This browser cannot open the app without internet.';
}
