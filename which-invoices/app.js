/* (c) 2026 FABROQ LLC. Terms of use: https://loaitayem.github.io/fabroq-free-tools/terms/ */
import { table, invoices, show, money, units } from './read.js';
const $ = id => document.getElementById(id), paid = $('paid'), fee = $('fee'), open = $('open'), out = $('out'), wait = $('wait'), how = $('how');
const el = (tag, cls, ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids.filter(k => k !== null && k !== undefined && k !== '')); return e };
const btn = (text, cls, f) => { const b = el('button', cls, text); b.type = 'button'; b.onclick = f; return b };

const SAMPLE = { paid: '5,434.15', rows: [[1031, '2 Feb 2026', 52875], [1032, '4 Feb 2026', 137445], [1034, '11 Feb 2026', 38595], [1035, '12 Feb 2026', 11015], [1038, '19 Feb 2026', 79420], [1039, '20 Feb 2026', 124985], [1041, '27 Feb 2026', 33000], [1044, '5 Mar 2026', 61830], [1045, '6 Mar 2026', 15265], [1047, '13 Mar 2026', 88400], [1050, '18 Mar 2026', 37315], [1052, '24 Mar 2026', 113250], [1053, '25 Mar 2026', 18080], [1057, '2 Apr 2026', 56845], [1058, '3 Apr 2026', 38530], [1060, '9 Apr 2026', 121515], [1063, '15 Apr 2026', 15330], [1064, '16 Apr 2026', 71195]] };
const US = { places: 2, style: '.', sign: '' };
const sampleText = () => 'Invoice\tDate\tAmount\n' + SAMPLE.rows.map(r => `${r[0]}\t${r[1]}\t${show(r[2], US)}`).join('\n');

// A set of invoices as slips laid end to end. The strip is as long as the payment.
function strip(list, every) {
  const s = el('div', 'strip');
  list.filter(x => x.amount > 0).forEach(x => { const p = el('div', 'slip' + (every(x) ? ' all' : '') + (x.half ? ' half' : ''), el('span', '', String(x.id || ''))); p.style.flex = `${x.amount} ${x.amount} 0`; s.append(p) });
  s.setAttribute('aria-hidden', 'true'); return s;
}
// Numbers that don't fit on their slip are left off; the line under the strip names them all.
const wide = e => { const r = document.createRange(); r.selectNodeContents(e); return r.getBoundingClientRect().width > e.getBoundingClientRect().width + 0.5 };
const trim = root => requestAnimationFrame(() => root.querySelectorAll('.slip').forEach(p => p.classList.toggle('tiny', wide(p.firstChild) || p.clientWidth < 20)));
{
  const rows = [[0, 1, 2, 4, 5, 6, 7, 8], [0, 1, 3, 4, 5, 7, 10, 14], [1, 6, 7, 9, 10, 11, 13, 16]], l = SAMPLE.rows.map(r => ({ id: r[0], amount: r[2] })), box = el('div', 'rows');
  rows.forEach((r, i) => { const s = strip(r.map(k => l[k]), x => r.every(() => rows.every(q => q.some(k => l[k] === x)))); [...s.children].forEach((c, k) => c.style.animationDelay = `${.15 + i * .25 + k * .05}s`); box.append(s) });
  $('hook').append(el('div', 'ruler', el('span', '', 'An example: one sum, and three of the five sets of invoices that fit'), el('b', '', '5,434.15')), box); trim($('hook'));
}

let read = null, at = null, dayFirst, pins = new Map(), mark, worker = null, turn = 0, last = null, timer = 0, fileName = '';
const key = x => x.line;
function ask(q) {
  return new Promise((yes, no) => {
    if (worker) worker.terminate();
    worker = new Worker('work.js', { type: 'module' });
    const n = ++turn; worker.onmessage = e => { if (n !== turn || e.data.n !== n) return; 'more' in e.data ? further(e.data.more, q) : yes(e.data.r) };
    worker.onerror = e => { e.preventDefault(); no(e) };
    worker.postMessage({ n, q });
  });
}
const say = t => { wait.textContent = t };
const list = names => names.length < 2 ? names.join('') : names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1];
const thing = n => n === 1 ? 'invoice' : 'invoices';
const money$ = u => show(u, read);
const name = x => x.id ? x.id : x.dateText ? `the one of ${x.dateText}` : `line ${x.line + 1}`;
const called = x => /^\d/.test(x.id) ? 'invoice ' + x.id : name(x);
const label = x => `${name(x)}${x.id ? '' : ` (${money$(x.amount)})`}`;
const older = () => read.byDate ? 'older' : 'earlier';
function big(n) {
  if (!Number.isFinite(n)) return null;
  if (n < 1e6) return n.toLocaleString('en-US');
  for (const [v, w] of [[1e12, 'trillion'], [1e9, 'billion'], [1e6, 'million']]) if (n >= v && n < v * 1000) return `${n / v < 10 ? (n / v).toFixed(1).replace('.0', '') : Math.round(n / v)} ${w}`;
  return 'More than a thousand trillion';
}

function reread() {
  const text = open.value; how.textContent = '';
  const t = text.trim() ? table(text) : null;
  if (!t) { read = null; return 'empty' }
  if (!at || at.wide !== t.wide) at = { ...t.at, wide: t.wide };
  if (at.amount < 0) { read = null; how.append(el('p', '', 'No amounts were found in these lines. Each line needs the amount of one invoice.')); return 'none' }
  read = invoices(t, paid.value, at, dayFirst, mark);
  if (t.wide > 1) {
    const pick = (word, kind, ks, none) => { if (ks.length + (none ? 1 : 0) < 2) return; const s = el('select'); if (none) s.append(new Option(none, -1)); ks.forEach(k => s.append(new Option(t.names[k], k))); s.value = at[kind]; s.onchange = () => { at[kind] = +s.value; pins.clear(); go(0) }; how.append(el('label', '', word, s)) };
    const all = t.names.map((_, k) => k);
    pick('Amount', 'amount', t.money); pick('Number', 'id', all.filter(k => k !== at.amount && k !== at.date), 'none'); pick('Date', 'date', t.dated, 'none');
  }
  const notes = [], why = { total: 'a total', zero: 'zero', unread: 'the amount can’t be read', empty: 'no amount', currency: 'another currency' };
  notes.push(`${read.list.length} ${thing(read.list.length)} read, ${money$(read.list.reduce((s, x) => s + x.amount, 0))} in all.`);
  if (read.left.length) { const l = read.left.slice(0, 3).map(x => `“${[...new Set(t.rows[x.line].filter(Boolean))].join(' ').slice(0, 40)}” (${why[x.why]})`); notes.push(`Left out: ${l.join(', ')}${read.left.length > 3 ? ` and ${read.left.length - 3} more` : ''}.`) }
  if (read.twice.length) notes.push(`${list(read.twice.slice(0, 3))} ${read.twice.length === 1 ? 'is' : 'are'} in the list more than once.`);
  const p = el('p', '', notes.join(' ')); how.append(p);
  if (read.unsure) how.append(btn(`Dates are read as ${read.dayFirst ? 'day, then month' : 'month, then day'}. Swap them`, 'plain', () => { dayFirst = !read.dayFirst; go(0) }));
  if (read.loose) { const x = read.list.find(x => /\d[.,]\d{3}\D*$/.test(x.text)); if (x) how.append(btn(`“${x.text}” is read as ${money$(x.amount)}. Read it the other way`, 'plain', () => { mark = read.style === ',' ? '.' : ','; go(0) })) }
  return 'ok';
}

async function go(delay = 350) {
  clearTimeout(timer); if (delay) { timer = setTimeout(() => go(0), delay); return }
  turn++; const state = reread();
  if (state !== 'ok' || !paid.value.trim()) { out.textContent = ''; last = null; say(state === 'ok' ? 'Now type the sum that came in.' : state === 'empty' && paid.value.trim() ? 'Now paste the open invoices.' : ''); return }
  const bad = read.paid === null || read.paid <= 0, f = fee.value.trim() ? money(fee.value, read.style) : { minus: false, whole: '0', part: '' }, kept = f && units(f, read.places);
  if (bad) { out.textContent = ''; say('The sum that came in can’t be read as an amount.'); return }
  if (!f || kept < 0 || f.part.length > read.places) { out.textContent = ''; say('What the bank kept can’t be read as an amount.'); return }
  if (kept > read.paid / 2) { out.textContent = ''; say('A bank charge of more than half the sum is not something this page can work with.'); return }
  if (!read.list.length) { out.textContent = ''; say('There is no invoice in these lines.'); return }
  say('Counting…');
  const where = k => read.list.flatMap((x, i) => pins.get(key(x)) === k ? [i] : []);
  const q = { amounts: read.list.map(x => x.amount), target: read.paid, fee: kept, yes: where(true), no: where(false) };
  try { const mine = read, r = await ask(q); if (mine !== read) return; last = { r, q }; say(''); draw(r, q) } catch { say('The count stopped: this list needs more memory than this browser gives. A shorter list will work.') }
}

const within = () => last && last.q.fee ? `, again with up to ${money$(last.q.fee)} kept by the bank` : '';
function chance(near, than, also = within()) {
  if (!near) return '';
  const r = near.hit / near.of, which = near.step === 1 ? '' : ` in steps of ${money$(near.step)}`, n = near.hit === 0 ? 'none' : near.hit === near.of ? 'every one' : near.hit;
  return `Of the ${near.of} amounts closest to it${which}${also}, ${n} can be made ${than}.`;
}
function draw(r, q) {
  const { amounts, target, fee: kept, yes, no } = q, L = read.list, n = L.length, pinned = yes.length + no.length, X = money$(target), range = kept ? `between ${X} and ${money$(target + kept)}` : X, adds = kept ? 'come out' : 'add up to';
  out.textContent = ''; const put = (...k) => out.append(...k);
  const count = r.count, words = big(count);
  if (count === 0) { none(r, q, put, range); return }
  const tooBig = !Number.isFinite(count);
  put(el('h2', 'sum', tooBig ? 'Too many sets to count.' : count === 1 ? kept ? `Only one set comes out ${range}.` : `Only one set adds up to ${range}.` : `${count >= 1e6 && count < 1e15 ? 'About ' + words : words} sets ${adds} ${range}.`));
  const easy = r.near ? r.near.hit / r.near.of : null, o = r.orderly;
  if (tooBig) put(el('p', 'say', `The sum is large and the list is long, so this page can’t go through every set. Say “It’s in” or “It’s not” for the invoices you are sure about, and it will count the rest.`));
  else if (count === 1) put(el('p', 'say', easy === null ? 'That is a good sign, not proof.' : easy <= .05 ? `Few sums near this one come out at all. ${chance(r.near, 'from these invoices too')}` : easy <= .5 ? `It can still be a coincidence. ${chance(r.near, 'from these invoices too')}` : `Be careful with it. ${chance(r.near, 'from these invoices too')} So finding a set says little, even when it is the only one.`));
  else {
    const every = r.share ? L.filter((x, i) => r.share[i] === count && !yes.includes(i)) : [], never = r.share ? L.filter((x, i) => r.share[i] === 0 && !no.includes(i)) : [];
    const lines = [];
    if (every.length) lines.push(`${cap(list(every.slice(0, 6).map(called)))}${every.length > 6 ? ` and ${every.length - 6} more` : ''} ${every.length === 1 ? 'is' : 'are'} in ${count === 2 ? 'both' : 'all'} of them.`);
    else if (r.share) lines.push('No invoice is in all of them.');
    if (never.length) lines.push(`${never.length === 1 ? cap(called(never[0])) + ' is' : never.length + ' invoices are'} in none.`);
    lines.push('The amount alone can’t tell you which set is the right one.');
    put(el('p', 'say', lines.join(' ')));
  }
  question(r, q, put);
  // The sets
  const every = x => r.share && r.share[L.indexOf(x)] === count, sets = r.complete ? r.sets : o ? o.sets : [];
  if (sets.length) {
    const box = el('div', 'sets'); let shown = 5;
    box.append(el('h2', '', count === 1 ? 'The set' : r.complete ? read.byDate ? 'The sets, nearest to “oldest first” on top' : 'The sets, nearest to the order of your list on top' : `The ${o.many === 1 ? 'one' : o.many > 40 ? 'ones' : o.many} nearest to ${read.byDate ? '“oldest first”' : 'the order of your list'}`));
    if (o && count > 1) {
      const rate = o.of ? o.hit / o.of : 1, left = o.least === 0 ? `the ${older() === 'older' ? 'oldest' : 'first'} invoices without a gap` : `the ${older() === 'older' ? 'oldest' : 'first'} invoices with ${o.least === 1 ? 'one' : 'two'} left out`;
      box.append(el('p', '', `${o.many === 1 ? 'One set takes' : (o.many > 40 ? 'Many' : o.many) + ' sets take'} ${left}. ` + (o.of < 40 ? '' : `Of the ${o.of} amounts closest to yours${o.step === 1 ? '' : ` in steps of ${money$(o.step)}`}${within()}, ${o.hit === 0 ? 'none' : o.hit === o.of ? 'all' : o.hit} can be made that way. ` + (rate <= .05 ? `If this customer usually pays ${read.byDate ? 'the oldest first' : 'in this order'}, start with ${o.many === 1 ? 'this one' : 'these'}.` : 'So that says little by itself.'))));
    }
    if (count > 1 && r.share && r.share.some(x => x === count)) box.append(el('p', 'key', el('i'), 'in every set'));
    const holder = el('div'); box.append(holder);
    const more = btn('', 'plain', () => { shown += 20; fill() });
    const fill = () => { holder.textContent = ''; sets.slice(0, shown).forEach(s => holder.append(one(s, every))); more.hidden = shown >= sets.length; more.textContent = `Show more of the ${sets.length.toLocaleString('en-US')}`; trim(holder) };
    fill(); box.append(more); put(box);
  }
  rows(r, q, put);
}
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
function one(s, every) {
  const L = read.list, inside = s.in.map(i => L[i]), credit = inside.filter(x => x.amount < 0), gap = s.skipped.length;
  const b = el('div', 'set'), over = s.sum - read.paid;
  const whole = inside.length - credit.length, line = [`${whole} ${thing(whole)}${credit.length ? ` less ${credit.length} credit${credit.length > 1 ? 's' : ''}` : ''}`, gap === 0 ? 'nothing ' + older() + ' left out' : `leaves out ${gap} ${older()} ${gap === 1 ? 'one' : 'ones'}`];
  if (over) line.push(`comes to ${money$(s.sum)}, ${money$(over)} more than arrived`);
  const copy = btn('Copy this set', 'plain', async () => { const t = inside.map(x => [x.id, x.dateText, show(x.amount, { ...read, sign: '' }).replace('\u2212', '-')].filter((_, k) => k !== 1 || at.date >= 0).filter((_, k) => k !== 0 || at.id >= 0).join('\t')).join('\n'); await toClip(t, copy) });
  b.append(el('p', '', el('b', '', line.join(', ')), copy), strip(inside, every));
  b.append(el('p', '', el('span', '', inside.filter(x => x.amount > 0).map(label).join(', ') + (credit.length ? `, less ${credit.map(x => `${name(x)} (${money$(x.amount)})`).join(', ')}` : ''))));
  return b;
}
async function toClip(text, b) { const was = b.textContent; try { await navigator.clipboard.writeText(text); b.textContent = 'Copied' } catch { b.textContent = 'This browser didn’t allow copying' } setTimeout(() => b.textContent = was, 1800) }
function set(x, v) { pins.get(key(x)) === v ? pins.delete(key(x)) : pins.set(key(x), v); go(0) }
function question(r, q, put) {
  const L = read.list, count = r.count, X = money$(read.paid), hello = `Hello,\n\nThank you for your payment of ${X}. `;
  if (r.share && count > 1 && count <= 200) {
    let k = -1; r.share.forEach((c, i) => { if (c > 0 && c < count && (k < 0 || Math.abs(c - count / 2) < Math.abs(r.share[k] - count / 2))) k = i }); if (k < 0) return;
    const x = L[k], a = r.share[k], b = count - a, sets = v => v === 1 ? 'one set is left' : `${v} are left`;
    const copy = btn('Copy the question as a message', 'plain', () => toClip(hello + `One question, so that we put it against the right invoices: does it include ${called(x)}${x.dateText ? ` of ${x.dateText}` : ''} for ${money$(x.amount)}?`, copy));
    put(el('div', 'one', el('div', '', el('h2', '', `Ask about ${called(x)}`), el('p', '', `That one answer rules out the most. If it was paid, ${sets(a)}. If not, ${sets(b)}.`)), el('div', 'act', btn('It’s in', '', () => set(x, true)), btn('It’s not', '', () => set(x, false)), copy)));
  } else if (count > 200 || !Number.isFinite(count)) {
    const copy = btn('Copy a message to the customer', '', () => toClip(hello + 'Could you tell us which invoices it covers? Then we can put it against the right ones.', copy));
    put(el('div', 'one', el('div', '', el('h2', '', 'Ask for the list'), el('p', '', 'With this many sets no single question settles it. Ask the customer which invoices the payment covers, or mark the ones you are sure of below.')), el('div', 'act', copy)));
  }
}
function rows(r, q, put) {
  const L = read.list, count = r.count, body = el('tbody'), box = el('div', 'all-of-them');
  L.forEach((x, i) => {
    const c = r.share ? r.share[i] : null, v = pins.get(key(x)), what = el('td', 'in');
    if (c !== null && count > 1) { const b = el('span', 'bar' + (c === count ? ' every' : ''), el('i')); b.firstChild.style.width = 100 * c / count + '%'; what.append(b) }
    const pc = 100 * c / count;
    what.append(v === true ? 'you said it’s in' : v === false ? 'you said it’s not' : c === null || !count ? '' : count === 1 ? (c ? 'in the set' : 'not in it') : c === count ? 'in every set' : c === 0 ? 'in none' : count <= 2000 ? `in ${c} of ${count}` : pc < 1 ? 'in less than 1%' : pc > 99 ? 'in more than 99%' : `in ${Math.round(pc)}%`);
    const pin = (t, val) => { const b = btn(t, '', () => set(x, val)); b.setAttribute('aria-pressed', v === val); b.setAttribute('aria-label', `${t}: ${label(x)}`); return b };
    body.append(el('tr', c === 0 && count || v === false ? 'off' : '', el('td', '', label(x)), at.date >= 0 ? el('td', 'when', x.dateText || '') : null, el('td', 'num', money$(x.amount)), what, el('td', 'do', el('span', 'pin', pin('It’s in', true), pin('It’s not', false)))));
  });
  const th = (t, c) => { const e = el('th', c, t); e.scope = 'col'; return e };
  box.append(el('h2', '', 'Invoice by invoice'), el('p', '', count ? 'If you know that one was paid, or wasn’t, say so here and the sets are counted again.' : pins.size ? 'Change what you said here and the sets are counted again.' : 'This is what was read from your list. If an amount is wrong here, pick another column above.'));
  if (pins.size) box.append(el('p', '', btn('Forget what I said', 'plain', () => { pins.clear(); go(0) })));
  box.append(el('table', '', el('thead', '', el('tr', '', th('Invoice'), at.date >= 0 ? th('Date') : null, th('Amount', 'num'), th(''), th('Do you know?'))), body)); put(box);
}
function none(r, q, put, range) {
  const L = read.list, { amounts, target, fee: kept, no } = q, items = [];
  put(el('h2', 'sum', kept ? `No set comes out ${range}.` : `No set adds up to ${range}.`));
  const plus = amounts.reduce((a, b) => a + Math.max(0, b), 0);
  if (pins.size) { put(el('p', 'say', 'Not with what you said about the invoices below.')); rows(r, q, put); return }
  put(el('p', 'say', target > plus ? `All the invoices on the list together come to ${money$(plus)}. The payment is larger.` : 'So it wasn’t for whole invoices from this list. One was paid in part or at a discount, something came off on the way, or it was for something that isn’t on the list.'));
  if (!kept && target <= plus) items.push(el('li', '', 'A bank charge may have come off on the way. ', btn(`Allow for up to ${money$(25 * 10 ** read.places)}`, 'plain', () => { fee.value = '25'; go(0) })));
  let left = target; const full = []; let part = null;
  for (const x of L) { if (x.amount < 0) { left -= x.amount; full.push(x); continue } if (x.amount <= left) { left -= x.amount; full.push(x) } else { part = x; break } }
  if (part && !full.length && left > 0) items.push(el('li', '', `It could be a part of ${label(part)}, the ${older() === 'older' ? 'oldest' : 'first'} one: ${money$(left)} of ${money$(part.amount)}.`));
  if (part && full.length && left > 0) items.push(el('li', '', `Put against the ${older() === 'older' ? 'oldest' : 'first'} invoices one after the other, it covers ${full.length > 8 ? `the first ${full.length}, up to ${label(full[full.length - 1])},` : list(full.map(label))} in full and pays ${money$(left)} of the ${money$(part.amount)} on ${label(part)}.`));
  items.push(el('li', '', 'An invoice typed with two digits swapped also ends here. This page doesn’t look for that.'));
  if (target <= plus) put(el('div', 'further', el('p', '', 'Looking for a discount, or for half of one invoice…')));
  put(el('ul', 'try-this', ...items)); rows(r, q, put);
}
// The same discount on every invoice in the set, or half of one invoice on top of others in full.
function further(m, q) {
  const box = out.querySelector('.further'); if (!box) return; box.textContent = '';
  const L = read.list, X = money$(read.paid), hello = `Hello,\n\nThank you for your payment of ${X}. `, kept = q.fee ? ' if the bank kept nothing' : '', rates = '1, 1.5, 2, 2.5, 3, 4, 5 or 10 percent';
  if (!m) { box.append(el('p', '', 'The list is too long, or the sum too large, to look for a discount or half an invoice as well.')); return }
  const luck = (near, how) => near.hit / near.of <= .05 ? `Few sums near this one come out like that. ${chance(near, how, '')}` : near.hit / near.of <= .5 ? `It can be a coincidence. ${chance(near, how, '')}` : `Be careful with it. ${chance(near, how, '')}`;
  const block = (title, inside, note, ask) => { const copy = btn('Copy the question as a message', 'plain', () => toClip(hello + ask, copy)); return el('div', 'set', el('p', '', el('b', '', title), copy), strip(inside, () => false), el('p', '', el('span', '', note))) };
  const words = l => list(l.map(label)), ids = l => list(l.map(called));
  let shown = 0;
  if (m.off.sets && m.off.count) {
    shown++; box.append(el('h2', '', `With a discount ${m.off.count === 1 ? 'one set does' : m.off.count + ' sets do'}${kept}`), el('p', '', luck(m.off.near, 'with a discount from these invoices too') + (m.off.count > 1 ? ' The sum can’t tell you which of them is right.' : '')));
    for (const s of m.off.sets) { const inside = s.in.map(i => L[i]), p = s.off / 10 + ' percent'; box.append(block(`${inside.length} ${thing(inside.length)} with ${p} off`, inside, `${words(inside)}. In full ${inside.length > 1 ? 'they come' : 'it comes'} to ${money$(s.sum)}, so ${money$(s.sum - read.paid)} was taken off. Look whether you offered that.`, `Is it for ${ids(inside)}, with ${p} taken off?`)) }
  }
  if (m.part && m.part.sets && m.part.count) {
    shown++; box.append(el('h2', '', `${shown > 1 ? 'Or with' : 'With'} half of one invoice ${m.part.count === 1 ? 'one set does' : m.part.count + ' sets do'}${kept}`), el('p', '', luck(m.part.near, 'with half of one of these invoices too') + (m.part.count > 1 ? ' The sum can’t tell you which of them is right.' : '')));
    for (const s of m.part.sets) { const h = L[s.part], full = s.in.map(i => L[i]); box.append(block(full.length ? `${full.length} in full and half of ${called(h)}` : `Half of ${called(h)}`, [...full, { ...h, amount: s.pay, half: true }], `${full.length ? words(full) + ' in full, and ' : ''}${money$(s.pay)} of the ${money$(h.amount)} on ${name(h)}. That leaves ${money$(h.amount - s.pay)} open.`, `Is it for ${full.length ? ids(full) + ' in full and ' : ''}half of ${called(h)}?`)) }
  }
  const lots = []; if (!m.off.sets) lots.push('a discount'); if (!m.part || !m.part.sets) lots.push('half of one invoice');
  if (lots.length) box.append(el('p', '', `With ${lots.join(', or with ')}, so many sets come out at this sum that none of them means anything. They aren’t shown.`));
  const nothing = []; if (m.off.sets && !m.off.count) nothing.push(`${rates} off every invoice in it`); if (m.part && m.part.sets && !m.part.count) nothing.push('half of one invoice');
  if (nothing.length) box.append(el('p', '', `No set comes out with ${nothing.join(', or with ')}${kept}.`));
  trim(box);
}

paid.oninput = () => go(); fee.oninput = () => go();
open.oninput = () => { at = null; dayFirst = mark = undefined; pins.clear(); go() };
$('ask').onsubmit = e => { e.preventDefault(); go(0) };
$('try').onclick = () => { paid.value = SAMPLE.paid; fee.value = ''; open.value = sampleText(); at = null; pins.clear(); go(0); out.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth', block: 'start' }) };
async function file(f) {
  if (!f) return; if (f.size > 5e6) { say('That file is too large for a list of invoices.'); return }
  const b = new Uint8Array(await f.arrayBuffer());
  if (b[0] === 0x50 && b[1] === 0x4b || b[0] === 0x25 && b[1] === 0x50 || b[0] === 0xd0) { say('That isn’t a CSV file. Open it, copy the rows and paste them here.'); return }
  let t; if (b[0] === 0xff && b[1] === 0xfe) t = new TextDecoder('utf-16le').decode(b); else try { t = new TextDecoder('utf-8', { fatal: true }).decode(b) } catch { t = new TextDecoder('windows-1252').decode(b) }
  open.value = t.replace(/^\ufeff/, ''); at = null; pins.clear(); go(0);
}
$('f').onchange = e => { file(e.target.files[0]); e.target.value = '' };
addEventListener('dragover', e => e.preventDefault());
addEventListener('drop', e => { const f = e.dataTransfer && e.dataTransfer.files[0]; if (f) { e.preventDefault(); file(f) } });
addEventListener('resize', () => { trim(document.body) });
