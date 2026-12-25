/* (c) 2026 FABROQ LLC. Terms of use: https://loaitayem.github.io/fabroq-free-tools/terms/ */
import { table, columns, statement, groups, show } from './statement.js';
import { check, sums, neat } from './rule.js';
const $ = id => document.getElementById(id), text = $('text'), told = $('told'), out = $('out'), wait = $('wait'), how = $('how');
const el = (tag, cls, ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids.filter(k => k !== null && k !== undefined && k !== '')); return e };
const btn = (t, cls, f) => { const b = el('button', cls, t); b.type = 'button'; b.onclick = f; return b };
const DAY = 864e5, MON = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
const US = { places: 2, style: '.', sign: '' }, dated = d => { const t = new Date(d * DAY); return `${t.getUTCDate()} ${MON[t.getUTCMonth()]} ${t.getUTCFullYear()}` };

// An invented car loan at 6.49 %, by the day, 365 days. Three charges were changed by hand.
function sample() {
  const gaps = [31, 29, 31, 33, 28, 31, 30, 32, 29, 31, 31, 28, 33, 29, 31, 30, 31, 33, 28, 31, 30, 31, 32, 28, 31, 28, 31, 30, 33, 29, 31, 30, 31, 31], F = .0649 / 365;
  let bal = 2460000, day = Date.UTC(2024, 0, 12) / DAY, before = 0; const rows = [['Date', 'Payment', 'Interest', 'Principal', 'Balance'], [dated(day), '', '', '', show(bal, US)]];
  gaps.forEach((g, i) => { const base = i === 23 ? before : bal, I = Math.round(base * F * (i === 11 ? g + 5 : g)) + (i === 28 ? 1875 : 0), extra = i === 22 ? 250000 : 0; before = bal; day += g; const pay = 48200 + extra; bal -= pay - I; rows.push([dated(day), ...[pay, I, pay - I, bal].map(v => show(v, US))]) });
  return rows.map(r => r.join('\t')).join('\n');
}
const tidy = s => s.replace(/^\s+|\s+$/g, '');
const pc = v => `${+v.toFixed(6)}\u00a0%`;
const times = n => n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`;
const list = l => l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' and ' + l[l.length - 1];
const HOW = { '365': 'counted by the day, with a year of 365 days', '360': 'counted by the day, with a year of 360 days', '365.25': 'counted by the day, with a year of 365.25 days', actual: 'counted by the day, with 366 days in a leap year', month: 'one twelfth of it each month, long or short', '30/360': 'as if every month had 30 days' };
const said = r => HOW[r.rule] + (r.cents ? ', the amount per day rounded to a whole cent' : '');
const $$ = v => show(v, S), S = { ...US }, rate = r => `${r.digits >= 6 || r.hi - r.lo > .02 ? 'about ' : ''}${pc(r.digits >= 6 ? +r.percent.toFixed(4) : r.percent)}`;

let at = null, dayFirst, only, timer = 0, st = null;
const fresh = () => { at = null; dayFirst = undefined; only = undefined };
const long = t => { const d = new Date(t); return `${d.getUTCDate()} ${'January February March April May June July August September October November December'.split(' ')[d.getUTCMonth()]} ${d.getUTCFullYear()}` };
function go(delay = 350) {
  clearTimeout(timer); if (delay) { timer = setTimeout(() => go(0), delay); return }
  how.textContent = ''; out.textContent = ''; wait.textContent = '';
  const t = text.value.trim() ? table(text.value) : null; if (!t) return;
  if (!at || at.wide !== t.wide) at = { ...columns(t), wide: t.wide };
  const pick = (word, kind, ks, none) => { const s = el('select'); if (none || at[kind] < 0) s.append(new Option(none || 'choose', -1)); ks.forEach(k => s.append(new Option(t.names[k], k))); s.value = at[kind]; s.onchange = () => { at[kind] = +s.value; go(0) }; how.append(el('label', '', word, s)) };
  if (t.wide > 1) { if (t.dated.length) pick('Date', 'date', t.dated); if (at.money.length) { pick('Interest', 'interest', at.money, at.text >= 0 ? 'in lines of its own' : null); pick('Balance', 'balance', at.money) } }
  const miss = [at.date < 0 && 'the date', at.interest < 0 && at.text < 0 && 'the interest', at.balance < 0 && 'the balance'].filter(Boolean);
  if (miss.length) { how.append(el('p', '', t.wide === 1 || miss.length === 3 ? 'No columns were found in these lines. Each row needs a date, the interest and the balance after it.' : `Which column holds ${list(miss)}? Each row needs a date, the interest and the balance after it.`)); return }
  const loans = groups(t, at); if (!loans.includes(only)) only = loans[0];
  st = statement(t, at, dayFirst, only); Object.assign(S, { places: 2, style: st.style, sign: st.sign });
  if (loans.length) { const p = el('p', 'loans', `${loans.length} loans in one list. Each is looked at by itself:`); loans.forEach(g => { const b = btn(g, g === only ? 'pill on' : 'pill', () => { only = g; go(0) }); b.setAttribute('aria-pressed', g === only); p.append(b) }); how.append(p) }
  const charges = st.rows.filter(r => r.interest !== null).length || st.rows.filter(r => r.zero).length, first = st.rows[0], last = st.rows[st.rows.length - 1], why = { date: 'no date that could be read', total: 'a total', balance: 'no balance' };
  const notes = [first ? `${st.rows.length} rows read, ${first.date} to ${last.date}, with ${charges} interest ${charges === 1 ? 'entry' : 'entries'}.` : 'No rows could be read.'];
  if (st.left.length) notes.push(`Left out: ${st.left.slice(0, 2).map(x => `“${tidy(x.words).slice(0, 44)}” (${why[x.why]})`).join(', ')}${st.left.length > 2 ? ` and ${st.left.length - 2} more` : ''}.`);
  how.append(el('p', '', notes.join(' ')));
  if (st.unsure) { const x = st.rows.find(r => { const d = new Date(r.time); return d.getUTCDate() !== d.getUTCMonth() + 1 }) || first; how.append(el('p', '', `“${x.date}” is read as ${long(x.time)}. `, btn('Swap day and month', 'plain', () => { dayFirst = !st.dayFirst; go(0) }))) }
  let mine = null; if (told.value.trim()) { const m = /^\s*(\d+(?:[.,]\d+)?)\s*%?\s*$/.exec(told.value); mine = m ? +m[1].replace(',', '.') : null; if (mine === null || mine >= 200) { wait.textContent = 'Write the rate as a number, like 6.49.'; mine = null } }
  draw(check({ rows: st.rows, told: mine || (st.rates.length ? st.rates : null) }), mine);
}

// Charges as bars, the rule as a line across them, whatever is off in another colour.
function chart(rows, charges) {
  const c = el('div', 'chart'), top = Math.max(...charges.map(x => Math.max(x.interest, x.want))) * 1.04, pct = v => 100 * v / top + '%';
  charges.forEach(x => {
    const b = el('i', 'solid'), l = el('i', 'line'), k = el('div', 'bar' + (x.ok ? '' : ' off'), b); b.style.height = pct(Math.min(x.interest, x.want)); l.style.bottom = pct(x.want);
    if (!x.ok) { const g = el('i', x.interest > x.want ? 'more' : 'less'); g.style.bottom = pct(Math.min(x.interest, x.want)); g.style.height = pct(Math.abs(x.interest - x.want)); k.append(g) }
    k.append(l); k.title = `${rows[x.row].date}: ${show(x.interest, S)}${x.ok ? '' : `, by the rule ${show(x.want, S)}`}`; c.append(k);
  });
  return c;
}
function reason(x, rows) {
  const w = x.why, date = k => rows[k].date; if (!w) return 'Another number of days doesn’t explain it, and neither does an earlier balance or a doubled charge.';
  switch (w.kind) {
    case 'balance': return `It fits if the balance of ${date(w.of)}, ${$$(w.used)}, was still used. Ask on which day the next payment was booked.`;
    case 'whole': return `It fits if ${$$(w.used)} was used for the whole time, as if what came in between had counted on another day.`;
    case 'twice': return 'It is twice what the rule gives. Two months in one, or the same month twice?';
    case 'months': return w.months === 0 ? 'It is next to nothing, though a month went by.' : `It fits ${w.months === 1 ? 'one month' : w.months + ' months'} of interest. By the dates it should be another number.`;
    case 'days': return `It fits ${w.days} ${w.days === 1 ? 'day' : 'days'} of interest. Between the two dates there are ${x.days}.`;
    case 'moved': return `It fits ${w.days} days instead of ${x.days}, and the charge of ${date(w.with)} fits ${w.other} instead of ${w.of}. The same days may have been counted in one instead of the other.`;
    case 'evens': return `The charge of ${date(w.with)} is off by the same amount the other way, so the two even out. One may hold part of the other.`;
    case 'rate': return `It would fit a rate of ${pc(w.percent)}.`;
  }
}
const half = r => { if (r.digits < 4) return null; const f = p => 2 * ((1 + p / 1200) ** 6 - 1), n = neat(f(r.lo), f(r.hi)); return n.digits <= 2 ? n.percent : null };

function draw(r, mine) {
  const put = (...k) => out.append(...k), rows = st.rows;
  if (r.state === 'few') { put(el('h2', 'sum', 'Too few charges to tell.'), el('p', 'say', `This page needs at least four interest charges, each with a balance in a row before it. ${r.checked ? `It found ${['', 'one', 'two', 'three'][r.checked]} here.` : 'It found none here.'} Five rows in a row are usually enough. If there are more in your list, check the columns chosen above.`)); return }
  if (r.state === 'zero') { put(el('h2', 'sum', 'No interest was charged.'), el('p', 'say', `All ${r.zeros.length} interest entries in this list are ${$$(0)}.${mine ? ` You typed ${pc(mine)}. Ask your lender when interest begins.` : ''}`)); balances(rows, put); return }
  if (r.state === 'none') {
    const odd = r.skipped.filter(x => x.why !== 'start').length; const p = r.implied.map(x => x.percent).sort((a, b) => a - b);
    put(el('h2', 'sum', 'No single rule fits these charges.'), el('p', 'say', `Worked back from the balances, day by day, the yearly rate would jump between ${pc(+p[0].toFixed(2))} and ${pc(+p[p.length - 1].toFixed(2))}. That doesn’t say your lender is wrong. It may be one of these:`));
    put(el('ul', 'maybe', el('li', '', 'The list leaves out a payment, or money you were lent later.'), el('li', '', 'The interest or the balance was read from the wrong column. You can change both above.'), el('li', '', 'The balance includes unpaid interest or fees, and the interest is counted without them.'), el('li', '', 'Several loans are mixed in one list. Paste them one at a time.'), el('li', '', 'It’s a credit card, or a loan where the whole interest was worked out on the first day. This page can’t follow those.'))); return;
  }
  const off = r.charges.filter(x => !x.ok), n = r.checked, runs = r.runs, one = runs.length === 1, changes = runs.length - 1;
  const rest = r.skipped.filter(x => x.why !== 'start' || r.skipped.length > 1);
  put(el('h2', 'sum', off.length ? `${r.fits} of ${n} charges follow one rule.` : rest.length ? `The ${n} charges that could be checked follow one rule.` : `All ${n} charges follow one rule.`));
  if (rest.length) put(el('p', 'say', `${rest.length === 1 ? 'One more interest entry' : `${rest.length} more interest entries`} couldn’t be compared. ${rest.length === 1 ? 'It’s' : 'They’re'} listed below.`));
  const facts = el('div', 'rule');
  if (one) facts.append(el('b', '', rate(runs[0])), el('span', '', `a year, ${said(r)}.`));
  else facts.append(el('span', '', `It is ${said(r).replace('one twelfth of it', 'one twelfth of the yearly rate')}. The rate changes ${times(changes)}:`), el('ul', '', ...runs.map(x => el('li', '', el('b', '', rate(x)), since(r, x, rows)))));
  put(facts);
  const more = [];
  if (one && r.rule === '360') more.push(`A year has more than 360 days. Over 365 of them this costs as much as ${pc(+(runs[0].percent * 365 / 360).toFixed(2))} with a year of 365.`);
  if (one && r.rule === 'month' && half(runs[0])) more.push(`That odd number is what ${pc(half(runs[0]))} comes to when it is compounded twice a year, as fixed mortgages in Canada are.`);
  if (r.shift) more.push(`It fits best if a payment starts to count ${r.shift > 0 ? 'the day after' : 'the day before'} its date.`);
  if (mine) {
    const fits = runs.filter(x => x.told).length, gap = r.charges.reduce((s, x) => s + x.interest - x.want * mine / runs[x.run].percent, 0);
    more.push(fits === runs.length ? 'That is the rate you typed.' : fits ? `The rate you typed, ${pc(mine)}, fits part of the time.` : mine === 0 ? 'You typed 0\u00a0%, and interest was charged.' : `You typed ${pc(mine)}, and the charges don’t fit that. With it, these ${n} charges would come to about ${$$(Math.round(Math.abs(gap)))} ${gap > 0 ? 'less' : 'more'}.`);
  }
  else if (st.rates.length) more.push(runs.every(x => x.told) ? (one ? 'That is the rate your list names too.' : 'Those are the rates your list names too.') : `Your list says ${list(st.rates.slice(0, 4).map(pc))}, and the charges don’t fit that everywhere.`);
  if (st.carried) more.push('Interest you hadn’t paid was carried over to the next payment. Here it’s counted in the month it arose.');
  const round = Math.max(2, ...runs.map(x => x.digits)), alike = r.others.filter(o => o.digits <= round), odd = r.others.filter(o => o.digits > round);
  const twin = alike.length && alike.every(o => o.percent.join() === runs.map(x => x.percent).join());
  if (alike.length > 1) more.push(`${alike.length + 1} ways of counting fit these charges equally well${twin ? ', all at the same rate' : one ? `, with rates from ${pc(Math.min(runs[0].percent, ...alike.map(o => o.percent[0])))} to ${pc(Math.max(runs[0].percent, ...alike.map(o => o.percent[0])))}` : ''}. This is the plainest of them. More months would tell them apart, and your contract should name one.`);
  else if (alike.length) more.push(`These charges fit another way of counting just as well: ${twin ? '' : list([...new Set(alike[0].percent)].map(pc)) + ' '}${said(alike[0])}. Your contract should name the one they use.`);
  else if (odd.length) more.push(`Another way of counting would fit too, but only with ${pc(+odd[0].percent[0].toFixed(4))}, an odd rate for a contract.`);
  if (more.length) put(el('p', 'say', more.join(' ')));
  put(el('figure', '', chart(rows, r.charges), el('figcaption', '', el('span', '', rows[r.charges[0].row].date), el('span', 'legend', el('i', 'k1'), 'interest charged ', el('i', 'k2'), 'what the rule gives', off.length ? el('span', '', el('i', 'k3'), 'doesn’t follow it') : null), el('span', '', rows[r.charges[n - 1].row].date))));
  if (off.length) {
    const sum = off.reduce((s, x) => s + x.interest - x.want, 0), box = el('section', 'misses'), shown = off.slice(0, 12);
    box.append(el('h2', '', off.length === 1 ? 'The one to ask about' : `${['', '', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'][off.length] || off.length} to ask about`), el('p', '', Math.abs(sum) <= off.length ? 'Together they even out.' : `${off.length === 1 ? 'It is' : 'Together they are'} ${$$(Math.abs(sum))} ${sum > 0 ? 'more' : 'less'} than the rule gives.`));
    const ol = el('ol'); shown.forEach(x => { const d = x.interest - x.want; ol.append(el('li', '', el('p', 'when', rows[x.row].date), el('p', 'big', $$(x.interest), el('small', '', ` ${$$(Math.abs(d))} ${d > 0 ? 'more' : 'less'} than ${$$(x.want)} by the rule`)), el('p', '', reason(x, rows)))) }); box.append(ol);
    if (off.length > 12) box.append(el('p', '', off.length === 13 ? 'One more is in the full list below.' : `${off.length - 12} more are in the full list below.`));
    const b = btn('Copy a message to your lender', '', () => toClip(letter(r, off), b)); box.append(el('div', 'letter', el('pre', '', letter(r, off)), b)); put(box);
  }
  const notes = [], on = k => rows[k].date;
  r.charges.forEach(x => {
    if (x.free) notes.push(`From ${on(x.free.from)} to ${on(x.free.row)} the list shows ${$$(0)} of interest. By the rule that time was worth ${$$(x.free.worth)}, and the next charge doesn’t ask for it.`);
    if (x.with) notes.push(`On ${on(x.row)} there are ${x.with.length + 1} interest entries. Together, ${$$(x.interest)}, they follow the rule.`);
  });
  rows.forEach((x, i) => { if (x.undo >= 0) notes.push(`On ${x.date} the payment of ${on(x.undo)} was taken back. The next charge is counted from before it.`); else if (x.credit) notes.push(`${x.date}: ${$$(x.credit)} of interest the other way, a refund or a correction. It isn’t compared with the rule.`) });
  const WHY = { start: 'has no balance in a row before it.', balance: 'has no balance above zero before it.' };
  r.skipped.forEach(x => { if (x.why === 'same') notes.push(`On ${on(x.row)} there is a second interest entry, ${$$(rows[x.row].interest)}. ${r.charges.some(c => c.ok && rows[c.row].day === rows[x.row].day) ? 'The day’s charge fits without it, so it was left out.' : 'It was left out.'} Ask what it is for.`); else if (x.why !== 'start' || rest.length) notes.push(`${on(x.row)}: ${$$(rows[x.row].interest)} ${WHY[x.why]}`) });
  if (notes.length) { const box = el('section', 'apart', el('h2', '', rest.length ? 'Not compared, or worth knowing' : 'Worth knowing'), el('ul', 'maybe', ...notes.slice(0, 8).map(t => el('li', '', t)))); if (notes.length > 8) box.append(el('p', '', `And ${notes.length - 8} more like these.`)); put(box) }
  const up = r.rule === 'month' ? null : step(r.charges, rows); if (up) put(el('p', 'adds', up));
  balances(rows, put);
  const body = el('tbody'); r.charges.forEach(x => body.append(el('tr', x.ok ? '' : 'off', el('td', '', rows[x.row].date), el('td', 'num', String(x.days)), el('td', 'num', $$(x.interest)), el('td', 'num', $$(x.want)), el('td', '', x.ok ? 'fits' : 'ask'))));
  r.skipped.forEach(x => body.append(el('tr', '', el('td', '', rows[x.row].date), el('td', 'num', ''), el('td', 'num', $$(rows[x.row].interest)), el('td', 'num', ''), el('td', '', 'not compared'))));
  const th = (t, c) => { const e = el('th', c, t); e.scope = 'col'; return e };
  put(el('details', '', el('summary', '', 'Every charge, one by one'), el('table', '', el('thead', '', el('tr', '', th('Date'), th('Days', 'num'), th('Charged', 'num'), th('By the rule', 'num'), th(''))), body)));
}
// When a rate holds: from the day it changed if a charge shows that day, otherwise from the first charge that fits it.
function since(r, x, rows) {
  if (x === r.runs[0]) return ` until ${r.runs[1].from && rows[r.charges.filter(c => c.run === 0).pop().row].date}`;
  const i = r.runs.indexOf(x), c = r.charges.find(q => q.split && q.run === i); if (c) return ` from ${c.split.sure ? '' : 'about '}${rows.find(q => q.day === c.split.day)?.date || dated(c.split.day)}`;
  const first = r.charges.find(q => q.run === i), before = rows.slice(0, first.row).reverse().findIndex(q => q.balance !== null), k = first.row - 1 - before;
  return rows[k - 1]?.balance === 0 || rows[k]?.balance > 0 && rows.slice(0, k).some(q => q.balance === 0) && !rows.slice(k).some(q => q.balance === 0) ? ` on the new loan, from ${rows[k].date}` : ` for the charges from ${rows[first.row].date} on`;
}
// The biggest step up between two charges that both follow the rule, and what made it.
function step(charges, rows) {
  let top = null; for (let i = 1; i < charges.length; i++) { const a = charges[i - 1], b = charges[i], d = b.interest - a.interest; if (a.ok && b.ok && a.run === b.run && !a.split && !b.split && b.days > a.days && d > a.interest * .04 && (!top || d > top.d)) top = { a, b, d } }
  return top && `The biggest step up that follows the rule: ${$$(top.a.interest)} on ${rows[top.a.row].date}, then ${$$(top.b.interest)} on ${rows[top.b.row].date}. The first covers ${top.a.days} ${top.a.days === 1 ? 'day' : 'days'}, the second ${top.b.days}.`;
}
function balances(rows, put) {
  const s = sums(rows); if (!s) return;
  const jump = s.skip.length ? ` On ${list(s.skip.slice(0, 2).map(i => `${rows[i].date} it goes from ${$$(rows[i - 1].balance)} to ${$$(rows[i].balance)}`))}${s.skip.length > 2 ? `, and ${s.skip.length - 2} times more,` : ''} without an amount in the list that says why.` : '';
  put(el('p', 'adds', (s.bad.length ? `The balances: ${s.ok} of ${s.n} follow from the row before. ${s.bad.slice(0, 3).map(x => `On ${rows[x.row].date} it says ${$$(rows[x.row].balance)} where ${$$(x.want)} would follow`).join('. ')}${s.bad.length > 3 ? `, and ${s.bad.length - 3} more` : ''}. A fee or a payment that isn’t in the list can do that.` : s.skip.length ? `${s.ok} of ${s.ok + s.skip.length} balances could be checked, and each of those follows from the row before it.` : 'The balances add up too: each one follows from the row before it.') + jump));
}
function letter(r, off) {
  const rows = st.rows, l = off.slice(0, 12).map(x => { const prev = rows.slice(0, x.row).reverse().find(q => q.balance !== null); return `${rows[x.row].date}: ${$$(x.interest)} was charged. ${r.rule === 'month' ? `With ${$$(prev.balance)} owed, one month` : x.row && rows[x.row - 1].interest === null && x.row > 1 ? 'Counted by the day on what was owed, it' : `With ${$$(prev.balance)} owed, ${x.days} ${x.days === 1 ? 'day' : 'days'}`} at ${pc(r.runs[x.run].percent).replace('\u00a0', ' ')} ${r.rule !== 'month' && !(x.row && rows[x.row - 1].interest === null && x.row > 1) && x.days !== 1 ? 'come' : 'comes'} to ${$$(x.want)}.` });
  if (off.length > 12) l.push(`And ${off.length - 12} more.`);
  const base = `${list(r.runs.map((x, i) => `${i ? 'then ' : ''}${rate(x).replace('\u00a0', ' ')}`))} a year, ${said(r)}`;
  return `Hello,\n\nI went through the interest on my loan. ${r.fits} of the ${r.checked} charges I could check follow one rule: ${base}. ${off.length === 1 ? 'This one doesn’t' : 'These don’t'}:\n\n${l.join('\n')}\n\nCould you tell me how ${off.length === 1 ? 'it was' : 'they were'} worked out?\n\nThank you`;
}
async function toClip(t, b) { const was = b.textContent; try { await navigator.clipboard.writeText(t); b.textContent = 'Copied' } catch { b.textContent = 'Couldn’t copy. Select the text instead.' } setTimeout(() => b.textContent = was, 1800) }

{ // The picture on top: the invented loan, cut to its first two years
  const t = table(sample()), s = statement(t, columns(t)), r = check({ rows: s.rows }), part = r.charges.slice(4, 30), c = chart(s.rows, part);
  [...c.children].forEach((b, i) => { b.style.setProperty('--d', `${i * .035}s`) }); const m = part.find(x => !x.ok), i = part.indexOf(m), tag = el('p', 'tag', `${show(m.interest, US)} charged`, el('br'), `${show(m.want, US)} by the rule`); c.children[i].append(tag); $('hook').append(el('p', 'cap', 'An invented loan. White line: the rule'), c);
  const keepIn = () => { tag.style.marginLeft = ''; const t = tag.getBoundingClientRect(), b = c.getBoundingClientRect(); if (t.left < b.left) tag.style.marginLeft = `${b.left - t.left}px`; else if (t.right > b.right) tag.style.marginLeft = `${b.right - t.right}px` };
  keepIn(); addEventListener('resize', keepIn); // the words over the bar stay on the screen when they are large
}
text.oninput = () => { fresh(); go() }; told.oninput = () => go();
$('ask').onsubmit = e => { e.preventDefault(); go(0) };
$('try').onclick = () => { text.value = sample(); told.value = ''; fresh(); go(0); wait.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth', block: 'start' }) };
async function file(f) {
  if (!f) return; if (f.size > 5e6) { wait.textContent = 'That file is over 5 MB. This page reads lists up to that size.'; return }
  const b = new Uint8Array(await f.arrayBuffer());
  if (b[0] === 0x50 && b[1] === 0x4b || b[0] === 0x25 && b[1] === 0x50 || b[0] === 0xd0 && b[1] === 0xcf) { wait.textContent = 'That isn’t a CSV file. Open it, copy the rows and paste them here.'; return }
  let t; if (b[0] === 0xff && b[1] === 0xfe) t = new TextDecoder('utf-16le').decode(b); else try { t = new TextDecoder('utf-8', { fatal: true }).decode(b) } catch { t = new TextDecoder('windows-1252').decode(b) }
  text.value = t.replace(/^\ufeff/, ''); fresh(); go(0);
}
$('f').onchange = e => { file(e.target.files[0]); e.target.value = '' };
addEventListener('dragover', e => e.preventDefault());
addEventListener('drop', e => { const f = e.dataTransfer && e.dataTransfer.files[0]; if (f) { e.preventDefault(); file(f) } });
