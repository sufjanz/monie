/* store.js: data layer shared by every page.
 * All money is stored as integer cents, so 0.1 + 0.2 never drifts.
 * Schema (localStorage key "money_app_v1"):
 *   { v:1, months:{ "YYYY-MM": { income: cents|null, expenses:[{id,cents,title,cat,date}] } } } */
(() => {
  'use strict';
  const KEY = 'money_app_v1';
  const CUR_KEY = 'money_app_currency'; // display only, amounts are never converted
  const CURRENCIES = ['EUR', 'USD', 'GBP', 'CHF', 'JPY', 'CNY', 'CAD', 'AUD', 'INR', 'TRY'];
  const CATS = ['Food', 'Transport', 'Gear', 'Bills', 'Fun', 'Other'];

  const pad = n => String(n).padStart(2, '0');
  const isMonth = s => /^\d{4}-(0[1-9]|1[0-2])$/.test(s);
  const isoDate = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const isDate = s => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
    const d = new Date(s + 'T00:00:00');
    return !isNaN(d) && isoDate(d) === s;
  };
  const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2, 8));
  let currency, money;
  function useCurrency(c) {
    currency = CURRENCIES.includes(c) ? c : 'EUR';
    // always 2 decimals, so JPY does not hide stored cents
    money = new Intl.NumberFormat('en-US', { style: 'currency', currency, minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  const savedCurrency = () => { try { return localStorage.getItem(CUR_KEY); } catch (_) { return null; } };
  useCurrency(savedCurrency());
  const symbol = () => money.formatToParts(0).find(p => p.type === 'currency').value;
  const fmt = c => money.format(c / 100);
  const plain = c => `${Math.floor(c / 100)}.${pad(c % 100)}`; // 1250 -> "12.50"
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const currentMonth = () => isoDate(new Date()).slice(0, 7);
  const shiftMonth = (k, n) => {
    const [y, m] = k.split('-').map(Number);
    const d = new Date(y, m - 1 + n, 1);
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
  };
  const label = k => { const [y, m] = k.split('-').map(Number); return new Date(y, m - 1, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' }); };

  /** Parse "12", "12.5", "12,50", "1,234.56" into integer cents. Returns null if invalid. */
  function toCents(input) {
    let s = String(input).trim().replace(/\s/g, '');
    s = s.includes(',') && s.includes('.') ? s.replace(/,/g, '') : s.replace(',', '.');
    if (!/^(\d+(\.\d{1,2})?|\.\d{1,2})$/.test(s)) return null;
    const [w, f = ''] = s.split('.');
    if (w.length > 10) return null;
    return parseInt(w || '0', 10) * 100 + parseInt((f + '00').slice(0, 2), 10);
  }

  /** Validate and normalise a data object; throws a readable Error when it is not valid. */
  function sanitize(o) {
    if (!o || typeof o !== 'object' || o.v !== 1 || !o.months || typeof o.months !== 'object') throw new Error('This is not a money_app_v1 file.');
    const out = { v: 1, months: {} };
    for (const [k, m] of Object.entries(o.months)) {
      if (!isMonth(k)) throw new Error(`Invalid month "${k}".`);
      const inc = m && m.income;
      if (inc != null && !(Number.isInteger(inc) && inc > 0)) throw new Error(`Invalid income in ${k}.`);
      if (!m || !Array.isArray(m.expenses)) throw new Error(`Missing expenses in ${k}.`);
      const expenses = m.expenses.map((e, i) => {
        if (!e || !Number.isInteger(e.cents) || e.cents <= 0 || !isDate(e.date) || e.date.slice(0, 7) !== k) throw new Error(`Invalid expense #${i + 1} in ${k}.`);
        return { id: String(e.id || uid()), cents: e.cents, title: String(e.title || '').slice(0, 80), cat: CATS.includes(e.cat) ? e.cat : '', date: e.date };
      });
      out.months[k] = { income: inc ?? null, expenses };
    }
    return out;
  }

  const empty = () => ({ v: 1, months: {} });
  const blank = () => ({ income: null, expenses: [] });
  let data = load();

  function load() {
    let raw;
    try { raw = localStorage.getItem(KEY); } catch (e) { return empty(); }
    if (!raw) return empty();
    try { return sanitize(JSON.parse(raw)); }
    catch (e) { try { localStorage.setItem(KEY + '_corrupt', raw); } catch (_) { /* ignore */ } return empty(); }
  }
  function save() {
    for (const k of Object.keys(data.months)) { // drop months with nothing in them
      const m = data.months[k];
      if (m.income == null && !m.expenses.length) delete data.months[k];
    }
    try { localStorage.setItem(KEY, JSON.stringify(data)); }
    catch (e) { toast('Could not save. Browser storage is full or blocked.'); }
  }

  const get = k => data.months[k] || blank();
  const ensure = k => data.months[k] || (data.months[k] = blank());
  const monthKeys = () => Object.keys(data.months).filter(k => data.months[k].income != null || data.months[k].expenses.length).sort();
  const getExpense = (k, id) => get(k).expenses.find(e => e.id === id);

  function totals(k) {
    const m = get(k);
    const spent = m.expenses.reduce((a, e) => a + e.cents, 0);
    return { income: m.income, spent, count: m.expenses.length, left: m.income == null ? null : m.income - spent };
  }
  function setIncome(k, cents) { ensure(k).income = cents && cents > 0 ? cents : null; save(); }
  function addExpense(e) { ensure(e.date.slice(0, 7)).expenses.push({ id: uid(), cents: e.cents, title: e.title, cat: e.cat, date: e.date }); save(); }
  function updateExpense(k, id, patch) { const x = getExpense(k, id); if (x) { Object.assign(x, patch); save(); } }
  function deleteExpense(k, id) { const m = data.months[k]; if (m) { m.expenses = m.expenses.filter(e => e.id !== id); save(); } }

  let toastTimer;
  function toast(msg, undo) {
    let t = document.getElementById('toast');
    if (!t) { t = document.createElement('div'); t.id = 'toast'; t.className = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
    t.textContent = msg; t.hidden = false;
    if (undo) {
      const b = document.createElement('button');
      b.className = 'link'; b.textContent = 'Undo';
      b.onclick = () => { t.hidden = true; undo(); };
      t.append(' ', b);
    }
    clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, undo ? 5000 : 2200);
  }

  function demo() {
    const d = empty(), cur = currentMonth();
    const items = [['Groceries', 'Food', 6420, 3], ['Bus pass', 'Transport', 4500, 5], ['Rent share', 'Bills', 90000, 1], ['Headphones', 'Gear', 5990, 9], ['Cinema', 'Fun', 2400, 12], ['Coffee', 'Food', 380, 2]];
    [-2, -1, 0].forEach((off, i) => {
      const k = shiftMonth(cur, off);
      d.months[k] = { income: i === 0 ? null : 320000, expenses: items.map(([title, cat, c, day]) => ({ id: uid(), cents: c + i * 1370, title, cat, date: `${k}-${pad(off === 0 ? Math.min(day, new Date().getDate()) : day)}` })) };
    });
    return d;
  }

  /** Wire shared behaviour: data tools, cross-tab sync. onChange re-renders the page. */
  function init(onChange) {
    document.body.insertAdjacentHTML('beforeend', `<dialog class="sheet" id="settings" aria-labelledby="setTitle">
      <div class="dhead"><h2 id="setTitle">Settings</h2><form method="dialog"><button class="round" aria-label="Close">&times;</button></form></div>
      <label class="item row">Currency<select id="currency">${CURRENCIES.map(c => `<option>${c}</option>`).join('')}</select></label>
      <button class="item" data-act="export">Export JSON</button>
      <button class="item" data-act="import">Import JSON</button>
      <details><summary>Advanced</summary>
        <button class="item bad" data-act="clear">Clear all data</button>
        <details><summary>Developer</summary><button class="item" data-act="demo">Load demo data</button></details>
      </details>
      <input type="file" id="fileIn" accept="application/json,.json" hidden>
    </dialog>`);
    const fileIn = document.getElementById('fileIn'), settings = document.getElementById('settings');
    document.getElementById('openSettings').onclick = () => settings.showModal();
    const select = document.getElementById('currency');
    select.value = currency;
    select.onchange = () => {
      useCurrency(select.value);
      try { localStorage.setItem(CUR_KEY, currency); } catch (_) { toast('Could not save the currency choice.'); }
      onChange();
    };
    const act = {
      export() {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
        a.download = `money-${isoDate(new Date())}.json`;
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      },
      import() { fileIn.click(); },
      demo() { if (confirm('Replace all current data with demo data?')) { data = demo(); save(); onChange(); toast('Demo data loaded'); } },
      clear() { if (confirm('Delete all data? This cannot be undone. Export first if you want a backup.')) { data = empty(); save(); onChange(); toast('All data cleared'); } },
    };
    document.querySelectorAll('[data-act]').forEach(b => b.addEventListener('click', () => { settings.close(); act[b.dataset.act](); }));
    fileIn.addEventListener('change', async () => {
      const f = fileIn.files[0]; fileIn.value = '';
      if (!f) return;
      try {
        const next = sanitize(JSON.parse(await f.text()));
        if (confirm(`Import ${Object.keys(next.months).length} month(s) and replace current data?`)) { data = next; save(); onChange(); toast('Import complete'); }
      } catch (e) { alert('Import failed: ' + e.message); }
    });
    window.addEventListener('storage', e => { if (e.key === KEY) { data = load(); onChange(); } }); // another tab changed data
    window.addEventListener('storage', e => { if (e.key === CUR_KEY) { useCurrency(e.newValue); select.value = currency; onChange(); } });
    window.addEventListener('pageshow', e => { if (e.persisted) { useCurrency(savedCurrency()); select.value = currency; data = load(); onChange(); } }); // back/forward cache
  }

  window.Store = { currency: () => currency, symbol, CATS, fmt, plain, esc, toCents, isMonth, isDate, today: () => isoDate(new Date()), currentMonth, shiftMonth, label, get, getExpense, totals, monthKeys, setIncome, addExpense, updateExpense, deleteExpense, toast, init };
})();