/* app.js: Monie in one page. Money is stored as integer cents. Storage key "money_app_v2" (v1 data is migrated). */
(() => {
'use strict';
const $ = s => document.querySelector(s);
const KEY = 'money_app_v2', OLD = 'money_app_v1', CURK = 'money_app_currency';
const CATS = ['food', 'transport', 'bills', 'clothes', 'fun', 'other'];
const MIG = { Food: 'food', Bills: 'bills', Fun: 'fun', Gear: 'other', Transport: 'transport', Other: 'other' };
const CURRENCIES = ['EUR', 'USD', 'GBP', 'CHF', 'JPY', 'CNY', 'CAD', 'AUD', 'INR', 'TRY'];
const LANGS = { en: ['English', 'en-US'], sq: ['Shqip', 'sq-AL'], it: ['Italiano', 'it-IT'], de: ['Deutsch', 'de-DE'] };
const P = {
  home: 'M3 11l9-8 9 8M5 10v11h14V10M10 21v-6h4v6', months: 'M5 21V11M12 21V4M19 21v-7', savings: 'M4 8h16v12H4zM4 8l3-4h10l3 4M12 12v4M10 14h4',
  settings: 'M4 7h10M18 7h2M4 17h2M10 17h10M14 4v6M10 14v6', plus: 'M12 5v14M5 12h14', x: 'M6 6l12 12M18 6L6 18', sort: 'M8 4v16M4 16l4 4 4-4M16 20V4m-4 4l4-4 4 4',
  transport: 'M6 3h12v14H6zM6 10h12M9 14h.01M15 14h.01M8 21l2-4M16 21l-2-4', food: 'M4 3v6a3 3 0 0 0 6 0V3M7 3v18M18 21V3c-3 2-4 5-4 10h4', bills: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6',
  clothes: 'M8 3L3 6l2 4 3-1v12h8V9l3 1 2-4-5-3a4 4 0 0 1-8 0z', fun: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M8 14q4 4 8 0M9 9h.01M15 9h.01',
  other: 'M5 12h.01M12 12h.01M19 12h.01', house: 'M3 11l9-8 9 8M5 10v11h14V10M10 21v-6h4v6', logo: 'M6 18V7l6 7 6-7v11'
};
const ic = n => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${P[n]}"/></svg>`;

/* ---------- helpers ---------- */
const pad = n => String(n).padStart(2, '0');
const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const today = () => iso(new Date()), cur = () => today().slice(0, 7);
const isMonth = s => /^\d{4}-(0[1-9]|1[0-2])$/.test(s);
const isDate = s => /^\d{4}-\d{2}-\d{2}$/.test(s) && iso(new Date(s + 'T00:00:00')) === s;
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2, 8));
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const shift = (k, n) => { const d = new Date(+k.slice(0, 4), +k.slice(5) - 1 + n, 1); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; };
const ls = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); return true; } catch (_) { return null; } };
const plain = c => `${Math.floor(c / 100)}.${pad(c % 100)}`;
function toCents(input) { // "12", "12,5", "1,234.56" -> cents or null
  let s = String(input).trim().replace(/\s/g, '');
  s = s.includes(',') && s.includes('.') ? s.replace(/,/g, '') : s.replace(',', '.');
  if (!/^(\d+(\.\d{1,2})?|\.\d{1,2})$/.test(s)) return null;
  const [w, f = ''] = s.split('.');
  return w.length > 10 ? null : parseInt(w || '0', 10) * 100 + parseInt((f + '00').slice(0, 2), 10);
}
let money, ccy;
function useCurrency(c) { ccy = CURRENCIES.includes(c) ? c : 'EUR'; money = new Intl.NumberFormat('en-US', { style: 'currency', currency: ccy, minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
useCurrency(ls(CURK));
const fmt = c => money.format(c / 100), sym = () => money.formatToParts(0).find(p => p.type === 'currency').value;

/* ---------- data ---------- */
const empty = () => ({ v: 2, user: { name: '', lang: 'en', done: false }, months: {}, savings: [], goals: [] });
function norm(o) { // validates v2 data or migrates v1; throws on bad input
  if (!o || typeof o !== 'object' || !o.months || typeof o.months !== 'object') throw new Error('bad');
  const d = empty(), pos = x => (Number.isInteger(x) && x > 0 ? x : 0);
  if (o.v === 2 && o.user) d.user = { name: String(o.user.name || '').slice(0, 30), lang: LANGS[o.user.lang] ? o.user.lang : 'en', done: !!o.user.done };
  for (const [k, m] of Object.entries(o.months)) {
    if (!isMonth(k) || !m || !Array.isArray(m.expenses)) throw new Error('bad month');
    const r = m.resolved && typeof m.resolved === 'object' ? { save: pos(m.resolved.save), carry: pos(m.resolved.carry) } : null;
    d.months[k] = { income: pos(m.income) || null, carry: pos(m.carry), resolved: r, expenses: m.expenses.map(e => {
      if (!e || !pos(e.cents) || !isDate(e.date) || e.date.slice(0, 7) !== k) throw new Error('bad expense');
      return { id: String(e.id || uid()), cents: e.cents, title: String(e.title || '').slice(0, 80), cat: CATS.includes(e.cat) ? e.cat : MIG[e.cat] || 'other', date: e.date };
    }) };
  }
  if (o.v === 2 && Array.isArray(o.savings)) d.savings = o.savings.filter(x => x && pos(x.cents) && isDate(x.date) && ['in', 'out'].includes(x.dir))
    .map(x => ({ id: String(x.id || uid()), cents: x.cents, dir: x.dir, date: x.date, month: isMonth(x.month) ? x.month : x.date.slice(0, 7), src: x.src === 'end' ? 'end' : 'manual' }));
  if (o.v === 2 && Array.isArray(o.goals)) d.goals = o.goals.filter(g => g && typeof g.title === 'string' && pos(g.target))
    .map(g => ({ id: String(g.id || uid()), title: g.title.slice(0, 40), target: g.target, saved: Math.min(pos(g.saved), g.target) }));
  return d;
}
function load() {
  for (const k of [KEY, OLD]) {
    const raw = ls(k);
    if (raw) try { return norm(JSON.parse(raw)); } catch (_) { ls(k + '_corrupt', raw); }
  }
  return empty();
}
let data = load(), real = null, tour = null, view = 'home', month = cur(), filter = null, newestFirst = true, draft = '';
function save() { if (!tour && ls(KEY, JSON.stringify(data)) === null) toast(t('saveFail')); }

function demo() {
  const d = empty(), n = cur(), td = new Date().getDate();
  const mk = (k, inc, rows) => { d.months[k] = { income: inc * 100, carry: 0, resolved: null, expenses: rows.map(([day, c, title, cat]) => ({ id: uid(), cents: Math.round(c * 100), title, cat, date: `${k}-${pad(k === n ? Math.min(day, td) : day)}` })) }; };
  mk(n, 3200, [[1, 950, 'Rent', 'bills'], [2, 9.6, 'Metro card', 'transport'], [2, 49, 'Internet', 'bills'], [3, 86.4, 'Weekly groceries', 'food'], [4, 129, 'Sneakers', 'clothes'], [5, 24.5, 'Ramen with Alex', 'food'], [6, 38, 'Cinema', 'fun']]);
  mk(shift(n, -1), 3200, [[1, 950, 'Rent', 'bills'], [9, 410, 'Groceries', 'food'], [15, 220, 'Jacket', 'clothes'], [20, 180, 'Concert', 'fun']]);
  d.months[shift(n, -1)].resolved = { save: 90000, carry: 54000 }; d.months[n].carry = 54000;
  d.savings = [{ id: uid(), cents: 90000, dir: 'in', date: `${shift(n, -1)}-28`, month: shift(n, -1), src: 'end' }];
  d.goals = [{ id: uid(), title: 'New laptop', target: 120000, saved: 45000 }, { id: uid(), title: 'Trip to Italy', target: 80000, saved: 15000 }];
  return d;
}

const get = k => data.months[k] || { income: null, carry: 0, resolved: null, expenses: [] };
const ensure = k => data.months[k] || (data.months[k] = { income: null, carry: 0, resolved: null, expenses: [] });
const keys = () => Object.keys(data.months).filter(k => { const m = data.months[k]; return m.income || m.carry || m.expenses.length; }).sort();
function tot(k) {
  const m = get(k), spent = m.expenses.reduce((a, e) => a + e.cents, 0);
  const moved = data.savings.reduce((a, s) => a + (s.month === k && s.src === 'manual' ? (s.dir === 'in' ? s.cents : -s.cents) : 0), 0);
  const has = m.income != null || m.carry > 0 || moved < 0;
  return { income: m.income, carry: m.carry, spent, count: m.expenses.length, left: has ? (m.income || 0) + m.carry - spent - moved : null };
}
const free = () => Math.max(0, bal() - data.goals.reduce((a, g) => a + g.saved, 0));
const bal = () => data.savings.reduce((a, s) => a + (s.dir === 'in' ? s.cents : -s.cents), 0);
const addExp = e => ensure(e.date.slice(0, 7)).expenses.push({ id: e.id || uid(), cents: e.cents, title: e.title, cat: e.cat, date: e.date });
const delExp = (k, id) => { const m = data.months[k]; if (m) m.expenses = m.expenses.filter(e => e.id !== id); };
function pending() { // a month whose leftover still needs a decision
  if (tour === TOUR.length) return { k: cur(), left: tot(cur()).left, days: 2 };
  for (const k of keys()) if (k < cur() && !data.months[k].resolved && tot(k).left > 0) return { k, left: tot(k).left };
  const m = data.months[cur()], dl = new Date(+cur().slice(0, 4), +cur().slice(5), 0).getDate() - new Date().getDate();
  if (m && !m.resolved && tot(cur()).left > 0 && dl < 3) return { k: cur(), left: tot(cur()).left, days: dl + 1 };
  return null;
}

/* ---------- i18n ---------- */
function t(key, v = {}) { const s = (T[data.user.lang] || T.en)[key] ?? T.en[key] ?? key; return s.replace(/\{(\w+)\}/g, (_, k) => v[k] ?? ''); }
const loc = () => LANGS[data.user.lang][1];
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const mLong = k => cap(new Date(+k.slice(0, 4), +k.slice(5) - 1, 1).toLocaleDateString(loc(), { month: 'long', year: 'numeric' }));
const mShort = k => cap(new Date(+k.slice(0, 4), +k.slice(5) - 1, 1).toLocaleDateString(loc(), { month: 'short' }).replace('.', ''));
const dShort = d => `${+d.slice(8)} ${mShort(d.slice(0, 7))}`;

/* ---------- ui helpers ---------- */
const sh = $('#sheet');
function sheet(title, body, mount) {
  sh.innerHTML = `<div class="dhead"><h2>${title}</h2><button type="button" class="round" data-act="close" aria-label="${t('close')}">${ic('x')}</button></div>${body}`;
  if (!sh.open) sh.showModal();
  if (mount) mount(sh);
}
sh.addEventListener('click', e => { if (e.target === sh) sh.close(); });
const err = m => { const e = $('#err'); if (e) e.textContent = m; };
let toastTimer;
function toast(msg, undo) {
  let el = $('#toast');
  if (!el) { el = document.createElement('div'); el.id = 'toast'; el.className = 'toast glass'; el.setAttribute('role', 'status'); document.body.append(el); }
  el.textContent = msg; el.hidden = false;
  if (undo) { const b = document.createElement('button'); b.className = 'link'; b.textContent = t('undo'); b.onclick = () => { el.hidden = true; undo(); }; el.append(b); }
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { el.hidden = true; }, undo ? 5000 : 2400);
}

/* ---------- views ---------- */
const head = (right = '') => `<header class="bar"><h1>${t('hi', { name: esc(data.user.name) })}</h1>${right}</header>`;
function rows() { return [...get(month).expenses].sort((a, b) => b.date.localeCompare(a.date)); }
function listHTML() {
  const q = ($('#q') || {}).value ? $('#q').value.trim().toLowerCase() : '';
  const all = rows(), shown = all.filter(e => (!filter || e.cat === filter) && `${e.title} ${t(e.cat)}`.toLowerCase().includes(q));
  const n = shown.length;
  return { shown, all, count: n !== all.length ? t('of', { a: n, b: all.length }) : t(n === 1 ? 'entry' : 'entries', { n }),
    html: shown.map(e => `<li><button class="exp" data-act="edit" data-id="${esc(e.id)}"><i>${ic(/\b(rent|qira|affitto)\b/i.test(e.title) ? 'house' : e.cat)}</i><span>${esc(e.title || t(e.cat))}<small>${e.date === today() ? t('today') : dShort(e.date)} · ${t(e.cat)}</small></span><b>${fmt(e.cents)}</b></button></li>`).join('') };
}
function fillList() {
  const L = listHTML(); $('#list').innerHTML = L.html; $('#count').textContent = L.count;
  $('#empty').hidden = !!L.shown.length; $('#empty').textContent = L.all.length ? t('noMatch') : t('nothing', { month: mLong(month) });
}
function banner() {
  const p = pending(); if (!p) return '';
  return `<button class="banner" data-act="decide" data-k="${p.k}"><span>${p.days ? t('endSoon', { n: p.days, amt: fmt(p.left) }) : t('ended', { month: mLong(p.k), amt: fmt(p.left) })}</span><b>${t('decide')} ›</b></button>`;
}
function homeV() {
  const T0 = tot(month), all = rows(), sums = {};
  all.forEach(e => { sums[e.cat] = (sums[e.cat] || 0) + e.cents; });
  if (!sums[filter]) filter = null;
  const dl = new Date(+month.slice(0, 4), +month.slice(5), 0).getDate() - new Date().getDate() + 1;
  return head(`<div class="mnav"><button data-act="prev" aria-label="‹">‹</button><label>${mShort(month)} ${month.slice(0, 4)}<input type="month" id="mp" value="${month}"></label><button data-act="next" aria-label="›">›</button></div>`) + `
  <section class="card glass hero"><div class="row">${t('totalSpent')}<span class="badge">${ccy}</span></div>
    <div class="big">${fmt(T0.spent)}</div>
    <div class="row split">${t('left')}<b class="gold ${T0.left < 0 ? 'bad' : ''}">${T0.left == null ? '—' : fmt(T0.left)}</b></div>
    <div class="row sm"><span>${t('income')} ${T0.income == null ? t('notSet') : fmt(T0.income)}${T0.carry ? ` · ${t('carried', { amt: fmt(T0.carry) })}` : ''}</span><button class="link" data-act="income">${T0.income == null ? t('addIncome') : t('editIncome')}</button></div>
  </section>${banner()}
  ${month === cur() && T0.left > 0 ? `<p class="note">${t('perDay', { amt: fmt(Math.floor(T0.left / dl)), n: dl })}</p>` : ''}
  ${all.length ? `<div class="row head"><h2>${t('whereWent')}</h2><small>${t('tapFilter')}</small></div><div id="bd">${Object.entries(sums).sort((a, b) => b[1] - a[1]).map(([c, v]) => `<button type="button" data-act="filter" data-c="${c}" aria-pressed="${filter === c}"><span>${t(c)}</span><i><u style="width:${v / T0.spent * 100}%"></u></i><b>${fmt(v)}</b></button>`).join('')}</div>
  <input type="search" id="q" class="search glass" placeholder="${t('search')}" aria-label="${t('search')}">` : ''}
  <div class="row head"><h2>${t('expenses')}</h2><small id="count"></small></div><ul class="list" id="list"></ul><p class="note" id="empty" hidden></p>`;
}
function monthsV() {
  const ks = keys(), ys = [...new Set(ks.map(k => k.slice(0, 4)))], nm = k => mShort(k) + (ys.length > 1 ? ` ${k.slice(2, 4)}` : '');
  const sum = ks.reduce((a, k) => a + tot(k).spent, 0), rec = ks.slice(-6), max = Math.max(1, ...rec.map(k => tot(k).spent));
  const order = newestFirst ? [...ks].reverse() : ks;
  return head(`<button class="iconbtn glass" data-act="sort" aria-label="${t(newestFirst ? 'sortNew' : 'sortOld')}">${ic('sort')}</button>`) + `
  <section class="card glass"><div>${t('allTotal')}</div><div class="big">${fmt(sum)}</div><small>${ks.length ? t('tracked', { n: ks.length }) : t('noData')}</small></section>
  ${ks.length ? `<div class="chart glass" aria-hidden="true">${rec.map(k => `<div${k === cur() ? ' class="now"' : ''}>${sym()}${Math.round(tot(k).spent / 100).toLocaleString('en-US')}<u style="height:${Math.max(4, tot(k).spent / max * 64)}px"></u>${nm(k)}</div>`).join('')}</div>
  <div class="row head"><h2>${t('monthByMonth')}</h2><small>${ys.length > 1 ? ys[0] + ' – ' + ys[ys.length - 1] : ys[0]}</small></div>
  <div class="tbl glass"><table><thead><tr><th>${t('colMonth')}</th><th>${t('colIncome')}</th><th>${t('colSpent')}</th><th>${t('colLeft')}</th></tr></thead><tbody>${order.map(k => { const x = tot(k); return `<tr class="${k === cur() ? 'now' : ''}" data-act="open" data-k="${k}"><td>${nm(k)}</td><td>${x.income == null ? '–' : fmt(x.income)}</td><td>${fmt(x.spent)}</td><td class="${x.left < 0 ? 'bad' : ''}">${x.left == null ? '–' : fmt(x.left)}</td></tr>`; }).join('')}</tbody></table></div>
  <p class="note">${t('incomeNote')}</p>` : ''}`;
}
function savingsV() {
  const txs = [...data.savings].sort((a, b) => b.date.localeCompare(a.date));
  const label = x => x.src === 'end' ? t('txEnd', { month: mLong(x.month) }) : t(x.dir === 'in' ? 'txIn' : 'txOut');
  const goals = data.goals.map(g => { const p = Math.min(100, Math.floor(g.saved / g.target * 100));
    return `<li><button class="goal glass" data-act="goal" data-id="${esc(g.id)}"><span class="row"><span>${esc(g.title)}</span><b class="${p >= 100 ? 'gold' : ''}">${p >= 100 ? t('goalDone') : p + '%'}</b></span><i class="track"><u class="${p >= 100 ? 'full' : ''}" style="width:${p}%"></u></i><small>${t('goalOf', { a: fmt(g.saved), b: fmt(g.target) })}</small></button></li>`; }).join('');
  return head() + `<section class="card glass sav-hero"><div>${t('savBalance')}</div><div class="big gold">${fmt(bal())}</div>${data.goals.length ? `<small>${t('free', { amt: fmt(free()) })}</small>` : ''}
    <div class="btns"><button class="primary" data-act="sIn">${t('addMoney')}</button><button class="ghost" data-act="sOut">${t('withdraw')}</button></div></section>
  <div class="row head"><h2>${t('goals')}</h2><button class="link" data-act="newGoal">+ ${t('newGoal')}</button></div>
  <div class="goals">${goals ? `<ul class="list">${goals}</ul>` : `<p class="note">${t('noGoals')}</p>`}</div>
  <div class="row head"><h2>${t('savHist')}</h2></div>${txs.length ? `<ul class="list">${txs.map(x => `<li class="exp"><span>${label(x)}<small>${dShort(x.date)}</small></span><b class="${x.dir === 'in' ? 'gold' : ''}">${x.dir === 'in' ? '+' : '−'}${fmt(x.cents)}</b></li>`).join('')}</ul>` : `<p class="note">${t('savEmpty')}</p>`}`;
}
function settingsV() {
  const opt = (list, v) => list.map(([val, lab]) => `<option value="${val}"${val === v ? ' selected' : ''}>${lab}</option>`).join('');
  return head() + `<div class="group glass">
    <button class="item" data-act="rename"><span>${t('name')}</span><small>${esc(data.user.name)}</small></button>
    <label class="item"><span>${t('language')}</span><select id="lang">${opt(Object.entries(LANGS).map(([k, v]) => [k, v[0]]), data.user.lang)}</select></label>
    <label class="item"><span>${t('currency')}</span><select id="cur">${opt(CURRENCIES.map(c => [c, c]), ccy)}</select></label>
    <button class="item" data-act="export">${t('export')}</button><button class="item" data-act="import">${t('import')}</button>
    <button class="item" data-act="tour">${t('tour')}</button><button class="item bad" data-act="reset">${t('reset')}</button></div>
  <details class="adv"><summary>${t('advanced')}</summary><details><summary>${t('developer')}</summary><button class="item" data-act="demo">${t('demo')}</button></details></details>
  <input type="file" id="file" accept="application/json,.json" hidden>`;
}
function welcomeV() {
  return `<div class="welcome"><div class="logo">${ic('logo')}</div><h1>Monie</h1>
  <div class="chips">${Object.entries(LANGS).map(([k, v]) => `<button class="chip" data-act="lang" data-l="${k}" aria-pressed="${data.user.lang === k}">${v[0]}</button>`).join('')}</div>
  <label class="box">${t('askName')}<input id="nm" maxlength="30" autocomplete="given-name" placeholder="${t('namePh')}" value="${esc(draft)}"></label>
  <button class="primary" id="go" data-act="go"${draft.trim() ? '' : ' disabled'}>${t('cont')}</button></div>`;
}
const VIEWS = { home: homeV, months: monthsV, savings: savingsV, settings: settingsV };

const TOUR = [{ v: 'home', sel: '.hero' }, { v: 'home', sel: '#list' }, { v: 'savings', sel: '.sav-hero' }, { v: 'savings', sel: '.goals' }, { v: 'home', sel: '.banner' }];
function render() {
  document.documentElement.lang = data.user.lang;
  const dock = $('#dock');
  if (!data.user.done) { $('#app').innerHTML = welcomeV(); dock.hidden = true; $('#coach').hidden = true; return; }
  $('#app').innerHTML = VIEWS[view]();
  if (view === 'home') fillList();
  dock.hidden = false;
  dock.innerHTML = [['home', 'home'], ['months', 'months'], ['add', 'plus'], ['savings', 'savings'], ['settings', 'settings']].map(([k, i]) => k === 'add'
    ? `<button class="plus" data-act="add" aria-label="${t('add')}">${ic(i)}</button>`
    : `<button data-act="go:${k}"${view === k ? ' aria-current="page"' : ''}>${ic(i)}${t(k)}</button>`).join('');
  document.body.classList.toggle('tour', !!tour);
  const c = $('#coach'); c.hidden = !tour;
  if (tour) {
    c.innerHTML = `<small>${tour}/${TOUR.length}</small><p>${t('tour' + tour)}</p><div><button class="link" data-act="skip">${t('skip')}</button><button class="primary" data-act="tnext">${t(tour === TOUR.length ? 'start' : 'next')}</button></div>`;
    const el = $(TOUR[tour - 1].sel); if (el) { el.classList.add('spot'); el.scrollIntoView({ block: 'center' }); }
  }
}

/* ---------- tour ---------- */
function startTour() { real = data; data = demo(); data.user = real.user; month = cur(); tour = 1; view = TOUR[0].v; render(); }
function endTour(msg = true) { data = real; real = null; tour = null; month = cur(); view = 'home'; render(); if (msg) toast(t('tourDone')); }

/* ---------- sheets ---------- */
function expSheet(e) {
  let cat = e ? e.cat : '';
  sheet(t(e ? 'editExp' : 'newExp'), `<label class="amt">${t('amount')}<span><b>${sym()}</b><input id="am" inputmode="decimal" autocomplete="off" placeholder="0.00" value="${e ? plain(e.cents) : ''}"></span></label>
  <label class="box">${t('title')}<input id="ti" maxlength="80" autocomplete="off" placeholder="${t('optional')}" value="${e ? esc(e.title) : ''}"></label>
  <div class="flab">${t('category')}<div class="chips">${CATS.map(c => `<button type="button" class="chip" data-c="${c}" aria-pressed="${c === cat}">${t(c)}</button>`).join('')}</div></div>
  <label class="daterow">${t('date')}<span id="dt"></span><input type="date" id="da" value="${e ? e.date : today()}"></label>
  <p class="bad" id="err" role="alert"></p><button class="primary" id="ok">✓ ${t('save')}</button>${e ? `<button class="link bad" id="rm">${t('del')}</button>` : ''}`, s => {
    const da = $('#da'), showD = () => { $('#dt').textContent = isDate(da.value) ? (da.value === today() ? t('today') + ', ' : '') + dShort(da.value) + ' ' + da.value.slice(0, 4) + '  ›' : '—'; };
    showD(); da.oninput = showD; da.onclick = () => { try { da.showPicker(); } catch (_) { /* unsupported */ } };
    s.querySelectorAll('.chip').forEach(b => { b.onclick = () => { cat = b.dataset.c; s.querySelectorAll('.chip').forEach(x => x.setAttribute('aria-pressed', x === b)); }; });
    $('#ok').onclick = () => {
      const c = toCents($('#am').value); if (!c) return err(t('errAmount'));
      if (!isDate(da.value)) return err(t('date'));
      if (e) delExp(e.date.slice(0, 7), e.id);
      addExp({ id: e && e.id, cents: c, title: $('#ti').value.trim(), cat: cat || 'other', date: da.value });
      month = da.value.slice(0, 7); filter = null; save(); sh.close(); render();
    };
    if (e) $('#rm').onclick = () => { const k = e.date.slice(0, 7); delExp(k, e.id); save(); sh.close(); render(); toast(t('deleted'), () => { addExp(e); save(); render(); }); };
    if (!e) $('#am').focus();
  });
}
function incomeSheet() {
  const v = get(month).income;
  sheet(t('incomeTitle'), `<label class="box">${t('incomeLbl')}<input id="inc" inputmode="decimal" autocomplete="off" value="${v ? plain(v) : ''}"></label><p class="bad" id="err" role="alert"></p><button class="primary" id="ok">${t('save')}</button>`, () => {
    $('#ok').onclick = () => { const s = $('#inc').value.trim(), c = s === '' ? null : toCents(s); if (s !== '' && c === null) return err(t('errAmount')); ensure(month).income = c || null; save(); sh.close(); render(); };
    $('#inc').select();
  });
}
function xfer(dir) {
  const k = cur(), max = dir === 'in' ? Math.max(0, tot(k).left || 0) : free();
  sheet(t(dir === 'in' ? 'addMoney' : 'withdraw'), `<p class="note">${t(dir === 'in' ? 'inWallet' : 'inSavings', { amt: fmt(max) })}</p><label class="amt">${t('amount')}<span><b>${sym()}</b><input id="am" inputmode="decimal" autocomplete="off" placeholder="0.00"></span></label><p class="bad" id="err" role="alert"></p><button class="primary" id="ok">${t('confirm')}</button>`, () => {
    $('#am').focus();
    $('#ok').onclick = () => {
      const c = toCents($('#am').value); if (!c) return err(t('errAmount'));
      if (c > max) return err(t('tooMuch', { amt: fmt(max) }));
      const s = { id: uid(), cents: c, dir, date: today(), month: k, src: 'manual' };
      data.savings.push(s); save(); sh.close(); render();
      toast(t('moved'), () => { data.savings = data.savings.filter(x => x.id !== s.id); save(); render(); });
    };
  });
}
function goalSheet(g) {
  sheet(t(g ? 'editGoal' : 'newGoal'), `<label class="box">${t('goalName')}<input id="gt" maxlength="40" autocomplete="off" placeholder="${t('goalNamePh')}" value="${g ? esc(g.title) : ''}"></label>
  <label class="box">${t('goalTarget')}<input id="gm" inputmode="decimal" autocomplete="off" value="${g ? plain(g.target) : ''}"></label>
  <p class="bad" id="err" role="alert"></p><button class="primary" id="ok">${t('save')}</button>
  ${g ? `<p class="note">${t('free', { amt: fmt(free()) })}</p><label class="box">${t('amount')}<input id="ga" inputmode="decimal" autocomplete="off" placeholder="0.00"></label>
  <div class="btns"><button class="ghost" id="gin">${t('goalAdd')}</button><button class="ghost" id="gout">${t('goalTake')}</button></div><button class="link bad" id="gdel">${t('goalDel')}</button>` : ''}`, () => {
    const done = () => { save(); sh.close(); render(); };
    $('#ok').onclick = () => {
      const title = $('#gt').value.trim(), target = toCents($('#gm').value); if (!title || !target) return err(t('errGoal'));
      if (g) { g.title = title; g.target = target; g.saved = Math.min(g.saved, target); } else data.goals.push({ id: uid(), title, target, saved: 0 });
      done();
    };
    if (!g) return;
    const move = (dir, max) => { const c = toCents($('#ga').value); if (!c) return err(t('errAmount')); if (c > max) return err(t('tooMuch', { amt: fmt(max) })); g.saved += dir * c; done(); };
    $('#gin').onclick = () => move(1, Math.min(free(), g.target - g.saved)); $('#gout').onclick = () => move(-1, g.saved);
    $('#gdel').onclick = () => { data.goals = data.goals.filter(x => x !== g); done(); toast(t('goalGone'), () => { data.goals.push(g); save(); render(); }); };
  });
}
function decideSheet(k) {
  const L = tot(k).left;
  sheet(t('endTitle'), `<div><small>${mLong(k)} · ${t('left')}</small><div class="big">${fmt(L)}</div></div>
  <label class="box">${t('toSavings')}<input id="sv" inputmode="decimal" autocomplete="off" value="${plain(L)}"></label><p class="note" id="cr"></p>
  <div class="chips"><button class="chip" data-v="${plain(L)}">${t('allSave')}</button><button class="chip" data-v="0">${t('allCarry')}</button></div>
  <p class="bad" id="err" role="alert"></p><button class="primary" id="ok">${t('confirm')}</button>`, s => {
    const val = () => toCents($('#sv').value), upd = () => { const v = val(); $('#cr').textContent = v == null || v > L ? '' : t('carries', { amt: fmt(L - v) }); };
    upd(); $('#sv').oninput = upd;
    s.querySelectorAll('.chip').forEach(b => { b.onclick = () => { $('#sv').value = b.dataset.v; upd(); }; });
    $('#ok').onclick = () => {
      const v = val(); if (v == null || v > L) return err(t('tooMuch', { amt: fmt(L) }));
      if (v > 0) data.savings.push({ id: uid(), cents: v, dir: 'in', date: today(), month: k, src: 'end' });
      if (L - v > 0) ensure(shift(k, 1)).carry += L - v;
      ensure(k).resolved = { save: v, carry: L - v }; save(); sh.close(); render();
    };
  });
}
function resetSheet() {
  sheet(t('resetQ'), `<p class="note">${t('resetText')}</p><button class="primary danger" data-act="reset2">${t('cont')}</button><button class="ghost" data-act="close">${t('cancel')}</button>`);
}
function reset2() {
  const word = data.user.name || 'RESET';
  sheet(t('resetQ'), `<label class="box">${t('resetType', { name: esc(word) })}<input id="rt" autocomplete="off" autocapitalize="off"></label><button class="primary danger" id="rgo" disabled>${t('resetBtn')}</button>`, () => {
    $('#rt').oninput = () => { $('#rgo').disabled = $('#rt').value.trim().toLowerCase() !== word.toLowerCase(); };
    $('#rgo').onclick = () => { [KEY, OLD, CURK].forEach(k => ls(k, null)); useCurrency(); data = empty(); month = cur(); view = 'home'; draft = ''; sh.close(); render(); };
  });
}

/* ---------- actions ---------- */
const acts = {
  close: () => sh.close(), add: () => expSheet(), income: incomeSheet, sIn: () => xfer('in'), sOut: () => xfer('out'),
  edit: b => expSheet(get(month).expenses.find(e => e.id === b.dataset.id)),
  prev: () => { month = shift(month, -1); filter = null; render(); }, next: () => { month = shift(month, 1); filter = null; render(); },
  filter: b => { filter = filter === b.dataset.c ? null : b.dataset.c; render(); },
  sort: () => { newestFirst = !newestFirst; render(); }, open: b => { month = b.dataset.k; filter = null; view = 'home'; render(); },
  decide: b => decideSheet(b.dataset.k), newGoal: () => goalSheet(), goal: b => goalSheet(data.goals.find(g => g.id === b.dataset.id)),
  lang: b => { data.user.lang = b.dataset.l; render(); $('#nm').focus(); },
  go: () => { data.user.name = draft.trim().slice(0, 30); data.user.done = true; save(); startTour(); },
  tnext: () => { if (tour < TOUR.length) { tour++; view = TOUR[tour - 1].v; render(); } else endTour(); },
  skip: () => endTour(false), tour: startTour,
  rename: () => sheet(t('name'), `<label class="box">${t('name')}<input id="nn" maxlength="30" value="${esc(data.user.name)}"></label><button class="primary" id="ok">${t('save')}</button>`, () => { $('#ok').onclick = () => { const v = $('#nn').value.trim(); if (v) { data.user.name = v.slice(0, 30); save(); sh.close(); render(); } }; }),
  export: () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })); a.download = `monie-${today()}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); },
  import: () => $('#file').click(),
  demo: () => { if (confirm(t('confirmDemo'))) { const u = data.user; data = demo(); data.user = u; save(); render(); } },
  reset: resetSheet, reset2
};
document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]'); if (!b) return;
  const a = b.dataset.act;
  if (a.startsWith('go:')) { view = a.slice(3); filter = null; render(); scrollTo(0, 0); } else if (acts[a]) acts[a](b);
});
document.addEventListener('input', e => {
  if (e.target.id === 'nm') { draft = e.target.value; $('#go').disabled = !draft.trim(); }
  if (e.target.id === 'q') fillList();
});
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'nm' && draft.trim()) acts.go(); });
document.addEventListener('change', async e => {
  const el = e.target;
  if (el.id === 'lang') { data.user.lang = el.value; save(); render(); }
  if (el.id === 'cur') { useCurrency(el.value); ls(CURK, ccy); render(); }
  if (el.id === 'mp' && isMonth(el.value)) { month = el.value; filter = null; render(); }
  if (el.id === 'file' && el.files[0]) {
    try { const n = norm(JSON.parse(await el.files[0].text())); if (confirm(t('importQ', { n: Object.keys(n.months).length }))) { n.user = data.user; data = n; save(); render(); } } catch (_) { toast(t('badFile')); }
    el.value = '';
  }
});
render();
})();