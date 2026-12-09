/* all-months-view.js: table of every month with income or expenses, plus totals. */
(() => {
  'use strict';
  const S = Store, $ = id => document.getElementById(id);
  let newestFirst = true;

  function render() {
    const keys = S.monthKeys(); // oldest first
    const years = [...new Set(keys.map(k => k.slice(0, 4)))];
    const name = k => S.label(k).slice(0, 3) + (years.length > 1 ? ` ${k.slice(2, 4)}` : '');
    const first = keys[0], last = keys[keys.length - 1];
    $('total').textContent = S.fmt(keys.reduce((a, k) => a + S.totals(k).spent, 0));
    $('range').textContent = keys.length ? `${keys.length} tracked month${keys.length === 1 ? '' : 's'} \u00b7 ${keys.length > 1 ? name(first) + ' \u2013 ' : ''}${name(last)}${years.length > 1 ? '' : ' ' + years[0]}` : 'No months tracked';
    $('years').textContent = years.length > 1 ? `${years[0]} \u2013 ${years[years.length - 1]}` : years[0] || '';
    $('sortBtn').title = newestFirst ? 'Newest first. Click for oldest first.' : 'Oldest first. Click for newest first.';
    $('sortBtn').setAttribute('aria-label', $('sortBtn').title);
    $('tableWrap').hidden = !keys.length;
    $('empty').hidden = !!keys.length;

    const recent = keys.slice(-6), max = Math.max(1, ...recent.map(k => S.totals(k).spent));
    const short = c => S.symbol() + Math.round(c / 100).toLocaleString('en-US');
    $('chart').innerHTML = recent.map(k => { const v = S.totals(k).spent; return `<div${k === S.currentMonth() ? ' class="now"' : ''}>${short(v)}<u style="height:${Math.max(4, v / max * 64)}px"></u>${name(k)}</div>`; }).join('');

    if (newestFirst) keys.reverse();
    $('rows').innerHTML = keys.map(k => {
      const t = S.totals(k);
      return `<tr${k === S.currentMonth() ? ' class="now"' : ''}>
        <td><a href="index.html?m=${k}">${name(k)}</a></td>
        <td class="dim">${t.income == null ? '\u2013' : S.fmt(t.income)}</td>
        <td>${S.fmt(t.spent)}</td>
        <td class="${t.left < 0 ? 'bad' : 'left'}">${t.left == null ? '\u2013' : S.fmt(t.left)}</td></tr>`;
    }).join('');
  }

  $('sortBtn').onclick = () => { newestFirst = !newestFirst; render(); };
  S.init(render);
  render();
})();