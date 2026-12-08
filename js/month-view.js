/* month-view.js: "This Month" screen. Reads/writes only through Store. */
(() => {
  'use strict';
  const S = Store, $ = id => document.getElementById(id);
  const q = new URLSearchParams(location.search).get('m');
  let month = S.isMonth(q || '') ? q : S.currentMonth();
  let editingId = null, cat = '';
  const dlg = $('dlg'), form = $('form'), amount = $('amount'), title = $('title'), date = $('date'), err = $('err'), income = $('income');

  /* ---------- category quick-pick (tap again to clear) ---------- */
  $('cats').innerHTML = S.CATS.map(c => `<button type="button" class="cat" aria-pressed="false" data-cat="${c}">${c}</button>`).join('');
  function setCat(c) {
    cat = c;
    document.querySelectorAll('.cat').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.cat === c)));
  }
  $('cats').addEventListener('click', e => { const b = e.target.closest('.cat'); if (b) setCat(cat === b.dataset.cat ? '' : b.dataset.cat); });

  /* ---------- rendering ---------- */
  const shortDate = d => new Date(d + 'T00:00:00').toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });

  function setMonth(m) { month = m; history.replaceState(null, '', '?m=' + m); render(); }

  function render() {
    const t = S.totals(month), rows = [...S.get(month).expenses].reverse().sort((a, b) => b.date.localeCompare(a.date));
    $('monthInput').value = month;
    $('spent').textContent = S.fmt(t.spent);
    $('meta').textContent = t.count ? `${t.count} expense${t.count === 1 ? '' : 's'}, average ${S.fmt(Math.round(t.spent / t.count))}` : 'No expenses yet';
    if (document.activeElement !== income) income.value = t.income == null ? '' : S.plain(t.income);

    const left = $('left'), has = t.income != null;
    $('meter').hidden = !has;
    if (!has) {
      left.textContent = '\u2014'; left.className = 'value muted';
      $('leftLabel').textContent = 'Money left'; $('leftSub').textContent = 'No income set for this month';
    } else {
      const over = t.left < 0;
      left.textContent = S.fmt(Math.abs(t.left)); left.className = 'value ' + (over ? 'bad' : 'good');
      $('leftLabel').textContent = over ? 'Over income by' : 'Money left';
      $('leftSub').textContent = over ? 'You have spent more than you earned' : 'Still in your wallet';
      $('fill').style.width = Math.min(100, t.spent / t.income * 100) + '%';
      $('meter').classList.toggle('over', over);
    }

    $('list').innerHTML = rows.map(e => {
      const main = e.title || e.cat || 'Expense';
      const chip = e.title && e.cat ? `, ${S.esc(e.cat)}` : '';
      return `<li><button class="exp" data-id="${S.esc(e.id)}"><span><div class="exp-title">${S.esc(main)}</div><div class="exp-meta">${shortDate(e.date)}${chip}</div></span><span class="exp-amt">${S.fmt(e.cents)}</span></button></li>`;
    }).join('');
    $('list').hidden = !rows.length;
    $('empty').hidden = !!rows.length;
    $('empty').textContent = `Nothing logged for ${S.label(month)}. Tap + to add your first expense.`;
  }

  /* ---------- month navigation ---------- */
  $('prev').onclick = () => setMonth(S.shiftMonth(month, -1));
  $('next').onclick = () => setMonth(S.shiftMonth(month, 1));
  $('monthInput').addEventListener('change', e => (S.isMonth(e.target.value) ? setMonth(e.target.value) : render()));

  /* ---------- income (optional; blank or 0 clears it) ---------- */
  income.addEventListener('keydown', e => { if (e.key === 'Enter') income.blur(); });
  income.addEventListener('change', () => {
    const v = income.value.trim(), c = v === '' ? null : S.toCents(v);
    if (v !== '' && c === null) { S.toast('Enter an amount like 2500 or 2500.50'); income.value = S.get(month).income == null ? '' : S.plain(S.get(month).income); return; }
    S.setIncome(month, c);
    income.value = S.get(month).income == null ? '' : S.plain(S.get(month).income);
    render();
  });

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
    if (!confirm('Delete this expense?')) return;
    S.deleteExpense(month, editingId); dlg.close(); render(); S.toast('Expense deleted');
  };
  $('close').onclick = () => dlg.close();
  dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); }); // click on backdrop
  [amount, title, date].forEach(el => el.addEventListener('input', () => { err.hidden = true; }));
  $('add').onclick = () => openForm();
  $('list').addEventListener('click', e => { const b = e.target.closest('.exp'); if (b) openForm(b.dataset.id); });

  /* ---------- keyboard: "/" or "n" adds an expense, Esc closes the dialog (native) ---------- */
  document.addEventListener('keydown', e => {
    if (dlg.open || e.metaKey || e.ctrlKey || e.altKey) return;
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.target.isContentEditable) return;
    if (e.key === '/' || e.key.toLowerCase() === 'n') { e.preventDefault(); openForm(); }
  });

  S.init(render);
  render();
})();
