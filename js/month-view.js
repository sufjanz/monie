/* month-view.js: "This Month" screen. Reads/writes only through Store. */
(() => {
  'use strict';
  const S = Store, $ = id => document.getElementById(id);
  const q = new URLSearchParams(location.search).get('m');
  let month = S.isMonth(q || '') ? q : S.currentMonth();
  let editingId = null, cat = '', filter = null;
  const dlg = $('dlg'), form = $('form'), amount = $('amount'), title = $('title'), date = $('date'), err = $('err'), incDlg = $('incDlg'), income = $('income');

  /* ---------- category quick-pick (tap again to clear) ---------- */
  $('cats').innerHTML = S.CATS.map(c => `<button type="button" class="cat" aria-pressed="false" data-cat="${c}">${c}</button>`).join('');
  function setCat(c) {
    cat = c;
    document.querySelectorAll('.cat').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.cat === c)));
  }
  $('cats').addEventListener('click', e => { const b = e.target.closest('.cat'); if (b) setCat(cat === b.dataset.cat ? '' : b.dataset.cat); });

  /* ---------- rendering ---------- */
  const dayMonth = d => `${+d.slice(8)} ${S.label(d.slice(0, 7)).slice(0, 3)}`;
  const svg = p => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${p}"/></svg>`;
  const ICONS = {
    Food: 'M4 3v6a3 3 0 0 0 6 0V3M7 3v18M18 21V3c-3 2-4 5-4 10h4',
    Transport: 'M6 3h12v14H6zM6 10h12M9 14h.01M15 14h.01M8 21l2-4M16 21l-2-4',
    Gear: 'M3 6h18v12H3zM7 10h.01M11 10h.01M15 10h.01M8 14h8',
    Bills: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6',
    Fun: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M8 14q4 4 8 0M9 9h.01M15 9h.01',
    Other: 'M5 12h.01M12 12h.01M19 12h.01',
    home: 'M3 11l9-8 9 8M5 10v11h14V10M10 21v-6h4v6',
  };

  function setMonth(m) { month = m; filter = null; $('search').value = ''; history.replaceState(null, '', '?m=' + m); render(); }

  function render() {
    const t = S.totals(month), rows = [...S.get(month).expenses].reverse().sort((a, b) => b.date.localeCompare(a.date));
    $('monthInput').value = month;
    $('monthText').textContent = `${S.label(month).slice(0, 3)} ${month.slice(0, 4)}`;
    $('code').textContent = S.currency();
    $('symbol').textContent = S.symbol();
    $('spent').textContent = S.fmt(t.spent);
    $('left').textContent = t.left == null ? '\u2014' : S.fmt(t.left);
    $('left').classList.toggle('bad', t.left < 0);
    $('incText').textContent = t.income == null ? 'Not set' : S.fmt(t.income);
    $('editInc').textContent = t.income == null ? 'Add Income' : 'Edit Income';
    $('count').textContent = `${t.count} ${t.count === 1 ? 'entry' : 'entries'}`;

    const daysLeft = new Date(+month.slice(0, 4), +month.slice(5), 0).getDate() - new Date().getDate() + 1;
    $('pace').hidden = !(month === S.currentMonth() && t.left > 0);
    $('pace').textContent = `You can spend ${S.fmt(Math.floor(t.left / daysLeft))} a day for the next ${daysLeft} day${daysLeft === 1 ? '' : 's'}.`;

    const sums = {};
    rows.forEach(e => { sums[e.cat || 'Other'] = (sums[e.cat || 'Other'] || 0) + e.cents; });
    if (!sums[filter]) filter = null;
    $('tools').hidden = !rows.length;
    $('breakdown').innerHTML = Object.entries(sums).sort((a, b) => b[1] - a[1]).map(([c, v]) =>
      `<button type="button" data-c="${c}" aria-pressed="${filter === c}"><span>${c}</span><i><u style="width:${v / t.spent * 100}%"></u></i><b class="mono">${S.fmt(v)}</b></button>`).join('');

    const q = $('search').value.trim().toLowerCase();
    const shown = rows.filter(e => (!filter || (e.cat || 'Other') === filter) && `${e.title} ${e.cat}`.toLowerCase().includes(q));
    if (shown.length !== rows.length) $('count').textContent = `${shown.length} of ${rows.length}`;

    $('list').innerHTML = shown.map(e => {
      const icon = /\brent\b/i.test(e.title) ? 'home' : e.cat || 'Other';
      const meta = (e.date === S.today() ? 'Today' : dayMonth(e.date)) + (e.cat ? ` \u00b7 ${e.cat}` : '');
      return `<li><button class="exp" data-id="${S.esc(e.id)}"><i>${svg(ICONS[icon])}</i><span>${S.esc(e.title || e.cat || 'Expense')}<small>${S.esc(meta)}</small></span><b class="mono">${S.fmt(e.cents)}</b></button></li>`;
    }).join('');
    $('empty').hidden = !!shown.length;
    $('empty').textContent = rows.length ? 'No matching expenses.' : `Nothing logged for ${S.label(month)}. Tap + to add your first expense.`;
  }

  /* ---------- month navigation ---------- */
  $('prev').onclick = () => setMonth(S.shiftMonth(month, -1));
  $('next').onclick = () => setMonth(S.shiftMonth(month, 1));
  $('monthInput').addEventListener('change', e => (S.isMonth(e.target.value) ? setMonth(e.target.value) : render()));

  $('monthInput').addEventListener('click', e => { try { e.target.showPicker(); } catch (_) { /* unsupported */ } });

  /* ---------- income (optional; blank or 0 clears it) ---------- */
  $('editInc').onclick = () => {
    const v = S.get(month).income;
    income.value = v == null ? '' : S.plain(v);
    incDlg.showModal(); income.select();
  };
  $('incForm').addEventListener('submit', e => {
    e.preventDefault();
    const v = income.value.trim(), c = v === '' ? null : S.toCents(v);
    if (v !== '' && c === null) return S.toast('Enter an amount like 2500 or 2500.50');
    S.setIncome(month, c); incDlg.close(); render();
  });
  incDlg.addEventListener('click', e => { if (e.target === incDlg) incDlg.close(); });

  const showDate = () => {
    $('dateText').textContent = S.isDate(date.value) ? `${date.value === S.today() ? 'Today, ' : ''}${dayMonth(date.value)} ${date.value.slice(0, 4)}  \u203a` : 'Pick a date';
  };
  date.addEventListener('input', showDate);
  date.addEventListener('click', () => { try { date.showPicker(); } catch (_) { /* unsupported */ } });

  /* ---------- add / edit dialog ---------- */
  function openForm(id) {
    const e = id ? S.getExpense(month, id) : null;
    editingId = e ? e.id : null;
    form.reset(); err.hidden = true;
    $('dTitle').textContent = e ? 'Edit expense' : 'Add expense';
    amount.value = e ? S.plain(e.cents) : '';
    title.value = e ? e.title : '';
    setCat(e ? e.cat : '');
    const last = new Date(+month.slice(0, 4), +month.slice(5), 0).getDate();
    date.min = month + '-01'; date.max = `${month}-${String(last).padStart(2, '0')}`;
    date.value = e ? e.date : (S.today().startsWith(month) ? S.today() : month + '-01');
    $('del').hidden = !e;
    showDate();
    dlg.showModal();
    amount.focus(); amount.select();
  }
  const fail = (msg, el) => { err.textContent = msg; err.hidden = false; el.focus(); };

  form.addEventListener('submit', e => {
    e.preventDefault();
    const cents = S.toCents(amount.value);
    if (cents === null || cents <= 0) return fail('Enter an amount above 0, like 12.50', amount);
    if (!S.isDate(date.value) || date.value.slice(0, 7) !== month) return fail('Pick a date in ' + S.label(month), date);
    const rec = { cents, title: title.value.trim(), cat, date: date.value };
    const wasEdit = !!editingId;
    if (wasEdit) S.updateExpense(month, editingId, rec); else S.addExpense(rec);
    dlg.close(); render(); S.toast(wasEdit ? 'Expense saved' : 'Expense added');
  });
  $('del').onclick = () => {
    const gone = { ...S.getExpense(month, editingId) };
    S.deleteExpense(month, editingId); dlg.close(); render();
    S.toast('Expense deleted', () => { S.addExpense(gone); render(); });
  };
  $('search').addEventListener('input', render);
  $('breakdown').addEventListener('click', e => {
    const b = e.target.closest('button');
    if (b) { filter = filter === b.dataset.c ? null : b.dataset.c; render(); }
  });
  $('close').onclick = () => dlg.close();
  dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); }); // click on backdrop
  [amount, title, date].forEach(el => el.addEventListener('input', () => { err.hidden = true; }));
  $('add').onclick = () => openForm();
  $('list').addEventListener('click', e => { const b = e.target.closest('.exp'); if (b) openForm(b.dataset.id); });

  /* ---------- keyboard: "/" or "n" adds an expense, Esc closes the dialog (native) ---------- */
  document.addEventListener('keydown', e => {
    if (document.querySelector('dialog[open]') || e.metaKey || e.ctrlKey || e.altKey) return;
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.target.isContentEditable) return;
    if (e.key === '/' || e.key.toLowerCase() === 'n') { e.preventDefault(); openForm(); }
  });

  S.init(render);
  render();
  if (new URLSearchParams(location.search).has('add')) { history.replaceState(null, '', 'index.html'); openForm(); }
})();