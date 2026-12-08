/* all-months-view.js: table of every month with income or expenses, plus totals. */
(() => {
  'use strict';
  const S = Store, $ = id => document.getElementById(id);
  let newestFirst = true;

  const leftCell = v => (v == null ? '\u2014' : `<span class="${v < 0 ? 'bad' : 'good'}">${S.fmt(v)}</span>`);

  function render() {
    const keys = S.monthKeys();
    if (newestFirst) keys.reverse();
    $('sortBtn').textContent = newestFirst ? 'Month \u2193' : 'Month \u2191';
    $('sortBtn').title = newestFirst ? 'Newest first. Click for oldest first.' : 'Oldest first. Click for newest first.';
    $('tableWrap').hidden = !keys.length;
    $('empty').hidden = !!keys.length;

    let spent = 0, income = 0, net = 0, withIncome = 0;
    $('rows').innerHTML = keys.map(k => {
      const t = S.totals(k), href = 'index.html?m=' + k;
      spent += t.spent;
      if (t.income != null) { income += t.income; net += t.left; withIncome++; }
      return `<tr>
        <td data-label="Month"><a href="${href}">${S.esc(S.label(k))}</a></td>
        <td class="r" data-label="Income">${t.income == null ? '<span class="muted">Not set</span>' : S.fmt(t.income)}</td>
        <td class="r" data-label="Spent">${S.fmt(t.spent)}</td>
        <td class="r" data-label="Money left">${leftCell(t.left)}</td>
        <td class="act"><a class="btn small" href="${href}">Open</a></td></tr>`;
    }).join('');

    $('foot').innerHTML = `<tr>
      <td data-label="Total">${keys.length} month${keys.length === 1 ? '' : 's'}</td>
      <td class="r" data-label="Income">${withIncome ? S.fmt(income) : '\u2014'}</td>
      <td class="r" data-label="Spent">${S.fmt(spent)}</td>
      <td class="r" data-label="Net">${withIncome ? leftCell(net) : '\u2014'}</td>
      <td></td></tr>`;
  }

  $('sortBtn').onclick = () => { newestFirst = !newestFirst; render(); };
  S.init(render);
  render();
})();
