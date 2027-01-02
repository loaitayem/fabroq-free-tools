/* (c) 2026 FABROQ LLC. Terms of use: https://loaitayem.github.io/fabroq-free-tools/terms/ */
import { checkLookups } from './lookup.js';
import { base } from './formula.js';
import { sample } from './sample.js';
const $ = id => document.getElementById(id), out = $('out');
const el = (tag, cls, ...kids) => { const n = document.createElement(tag); if (cls) n.className = cls; n.append(...kids.filter(k => k !== null && k !== undefined && k !== '')); return n; };
const num = n => n.toLocaleString();
const one = (n, a, b) => `${['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'][n] ?? num(n)} ${n === 1 ? a : b}`;
const some = (l, f, max = 6) => l.slice(0, max).map(f).join(', ') + (l.length > max ? ` and ${num(l.length - max)} more` : '');

// ---- characters and their names
const NAMES = { 9: 'a tab', 10: 'a line break', 13: 'a line break', 32: 'a space', 160: 'a no-break space', 173: 'a soft hyphen', 8203: 'a zero-width space', 8204: 'a zero-width mark', 8205: 'a zero-width mark', 8206: 'a writing-direction mark', 8207: 'a writing-direction mark', 8208: 'another kind of hyphen', 8209: 'a non-breaking hyphen', 8211: 'a long dash (en dash)', 8212: 'a long dash (em dash)', 8216: 'a curly quote', 8217: 'a curly apostrophe', 8220: 'a curly quote', 8221: 'a curly quote', 8239: 'a narrow no-break space', 8288: 'an invisible joiner', 8722: 'a minus sign', 12288: 'a wide space', 65279: 'an invisible file mark (BOM)' };
const SHORT = { 9: 'tab', 10: 'line', 13: 'line', 32: 'space', 160: 'nbsp', 173: 'soft', 12288: 'wide', 8239: 'nbsp', 65279: 'BOM' };
function nameOf(c) {
  const n = c.codePointAt(0); if (NAMES[n]) return NAMES[n];
  if (/\p{Script=Cyrillic}/u.test(c)) return `the Cyrillic letter ${c}`;
  if (/\p{Script=Greek}/u.test(c)) return `the Greek letter ${c}`;
  if (n > 0xff00 && n < 0xff5f) return `a full-width ${c}`;
  if (n < 32 || /\p{C}/u.test(c)) return 'an invisible character';
  if (/\p{Z}/u.test(c)) return 'an unusual space';
  return `“${c}”`;
}
const blank = c => /[\p{C}\p{Z}]/u.test(c);
function pairUp(a, b) { // the two texts side by side, character for character
  const A = [...a], B = [...b], same = (x, y) => x.toLowerCase() === y.toLowerCase(), d = Array.from({ length: A.length + 1 }, (_, i) => Array(B.length + 1).fill(0).map((_, j) => i ? j ? 0 : i : j));
  for (let i = 1; i <= A.length; i++) for (let j = 1; j <= B.length; j++) d[i][j] = Math.min(d[i - 1][j - 1] + (same(A[i - 1], B[j - 1]) ? 0 : 1), d[i - 1][j] + 1, d[i][j - 1] + 1);
  const l = []; let i = A.length, j = B.length;
  while (i || j) {
    if (i && j && d[i][j] === d[i - 1][j - 1] + (same(A[i - 1], B[j - 1]) ? 0 : 1)) { l.unshift([A[--i], B[--j]]); } else if (i && d[i][j] === d[i - 1][j] + 1) l.unshift([A[--i], null]); else l.unshift([null, B[--j]]);
  }
  return l.map(([x, y]) => ({ x, y, odd: x === null || y === null || !same(x, y) }));
}
const day = v => new Date(Math.round((Math.floor(v) - base()) * 864e5)).toLocaleDateString('en-US', { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' });
const hour = v => new Date(Math.round((v - base()) * 864e5)).toLocaleTimeString('en-US', { timeZone: 'UTC', hour: 'numeric', minute: '2-digit' });
const value = v => !v ? '' : v.k === 'n' && v.fmt === 'date' ? v.v >= 0 && v.v < 1 ? hour(v.v) : day(v.v) + (v.v % 1 ? ` ${hour(v.v)}` : '') : v.text;
const quote = v => v.k === 's' ? `“${v.text.length > 40 ? v.text.slice(0, 40) + '…' : v.text}”` : value(v);

function tile(c, odd) {
  if (c === null) return el('span', 'tile gap' + (odd ? ' odd' : ''));
  const t = el('span', `tile${odd ? ' odd' : ''}${blank(c) ? ' blank' : ''}`, blank(c) ? SHORT[c.codePointAt(0)] ?? (/\p{Z}/u.test(c) ? 'space' : 'hidden') : c); return t;
}
const block = v => el('span', 'block', value(v), el('small', '', v.fmt === 'date' ? 'a date' : v.k === 'b' ? 'TRUE or FALSE' : 'a number'));
function tiles(v, w, from, to) { // what is looked up, above what is on the list
  const box = el('div', 'pair'); box.setAttribute('aria-hidden', 'true');
  const row = (label, node) => box.append(el('div', 'row', el('span', 'label', label), node));
  if (v.k === 's' && w.k === 's' && v.text.length < 400 && w.text.length < 400) {
    let l = pairUp(v.text, w.text); const first = l.findIndex(p => p.odd), from0 = l.length > 26 ? Math.max(0, Math.min(first - 8, l.length - 24)) : 0, cut = l.length > 26;
    const more = cut && from0 + 24 < l.length; if (cut) l = l.slice(from0, from0 + 24);
    const cols = el('div', 'cols'); if (from0) cols.append(el('span', 'dots', '…'));
    for (const p of l) cols.append(el('span', 'col', tile(p.x, p.odd), tile(p.y, p.odd)));
    if (more) cols.append(el('span', 'dots', '…'));
    box.classList.add('lined'); box.append(el('div', 'labels', el('span', 'label', from), el('span', 'label', to)), cols);
  } else for (const [x, l] of [[v, from], [w, to]]) row(l, x.k === 's' ? el('span', 'texts', ...[...x.text].slice(0, 24).map(c => tile(c, blank(c))), el('small', '', 'text')) : block(x));
  return box;
}
function spot(v, w) { // the difference in words
  if (v.k !== 's' || w.k !== 's' || v.text.length > 400 || w.text.length > 400) return null;
  const l = pairUp(v.text, w.text), seen = new Map(), say = (c, side) => { const k = side + nameOf(c); seen.set(k, { c, side, n: (seen.get(k)?.n ?? 0) + 1 }); };
  for (const p of l) if (p.odd) { const odd = c => c !== null && (blank(c) || c.codePointAt(0) > 127); if (odd(p.x) || p.y === null) say(p.x, 'up'); if (odd(p.y) || p.x === null) say(p.y, 'down'); }
  const part = side => { const q = [...seen.values()].filter(s => s.side === side); const a = side === 'up' ? v.text : w.text, t = q.slice(0, 3).map(s => nameOf(s.c) + (s.n > 1 ? ` (${s.n} times)` : '')).join(' and '); if (q.length !== 1 || q[0].n > 1 || !blank(q[0].c)) return t; return t + (a.endsWith(q[0].c) ? ' at the end' : a.startsWith(q[0].c) ? ' at the start' : ' in the middle'); };
  return { up: part('up'), down: part('down') };
}

// ---- words for each reason
const TITLE = { space: 'A space too many', hidden: 'A character you cannot see', look: 'A character that only looks the same', type: 'One is text, the other is a number', zeros: 'Zeros missing at the front', written: 'The same number, written in two ways', date: 'One is a real date, the other is text', time: 'The date has a time of day in it', round: 'The two numbers are not quite equal', tilde: 'Excel reads ~ as an instruction', outside: 'It is on the list, below or above the range', column: 'It is in another column', unsorted: 'On the list, but the list is not in order', below: 'Below the lowest step of the list', near: 'Not on the list, but something close is', absent: 'Not on the list', blank: 'Nothing to look up' };
function reason(g, r) {
  const d = el('section', 'reason'), [w] = r.why, i = r.items[0], at = x => x.from ? x.from.cell : x.formula, where = i.from ? `${i.from.sheet === g.sheet ? '' : i.from.sheet + ' '}${i.from.cell}` : i.formula, list = i.x && `${i.listSheet === g.sheet ? '' : i.listSheet + ' '}${i.x.cell}`, n = r.items.length;
  const also = r.why.slice(1).map(x => ({ space: 'a space too many', hidden: 'a hidden character', look: 'a look-alike character', type: 'text against number' }[x])).filter(Boolean);
  const side = g.fn === 'HLOOKUP' || i.across, bool = x => x.k === 'b', kind = x => x.k === 's' ? 'text' : bool(x) ? 'a TRUE or FALSE value' : 'a number';
  const title = w === 'column' && side ? 'It is in another row' : w === 'outside' && side ? 'It is on the list, beside the range' : w === 'type' && (bool(i.key) || bool(i.x)) ? 'One is text, the other is not' : TITLE[w];
  d.append(el('h3', '', title, el('span', 'count', `${num(n)} ${n === 1 ? 'row' : 'rows'}`)));
  if (i.x && !['absent', 'blank', 'outside', 'column', 'below', 'unsorted'].includes(w)) d.append(tiles(i.key, i.x, where, list));
  const s = i.x && spot(i.key, i.x), p = [];
  if (['space', 'hidden', 'look'].includes(w) && s) {
    if (s.up) p.push(`${where} has ${s.up}${s.down ? ` where the list has ${s.down}` : ''}.`); else if (s.down) p.push(`${list} on the list has ${s.down}.`);
  } else if (w === 'type') p.push(`${where} is ${kind(i.key)}, and ${list} is ${kind(i.x)}. They look alike, but VLOOKUP never matches the one with the other.`.replace('VLOOKUP', g.fn));
  else if (w === 'zeros') p.push(`${where} is ${quote(i.key)}. The list has ${quote(i.x)}.`);
  else if (w === 'written') p.push(`${where} says ${quote(i.key)}. The list says ${quote(i.x)} in ${list}.`);
  else if (w === 'date') p.push(i.either ? `${where} says ${quote(i.key)}. That could be ${value(i.x)} or ${value(i.either)}, and nothing in the file proves which. Type it again as a date.` : `${where} is ${i.key.k === 's' ? `the text ${quote(i.key)}` : `the date ${value(i.key)}`}. The list has ${i.x.k === 's' ? `the text ${quote(i.x)}` : `the date ${value(i.x)}`}.`);
  else if (w === 'time') p.push(`${where} is ${value(i.key)}${i.key.v % 1 ? '' : ', with no time'}. The list has ${value(i.x)}. Excel compares the time too.`);
  else if (w === 'round') p.push(`${where} and ${list} differ only far behind the decimal point, and Excel wants them equal. That happens when one of them is calculated.`);
  else if (w === 'tilde') p.push(`In a lookup, ~ tells Excel to take the next character as it stands. ${where} has a real ~ in it, so Excel looks for something else.`);
  else if (w === 'outside') p.push(`The value in ${where}, ${quote(i.key)}, is in ${i.x.cell}${i.listSheet === g.sheet ? '' : ` on the ${i.listSheet} sheet`}, but the formula searches only ${i.range}${i.listSheet === g.sheet ? '' : ' there'}.`);
  else if (w === 'column') p.push(`${where} (${quote(i.key)}) is in ${list}. ${g.fn === 'HLOOKUP' ? 'HLOOKUP searches only the top row' : `${g.fn} searches only the ${g.fn === 'VLOOKUP' ? 'first column' : 'cells'}`} of its range.`);
  else if (w === 'unsorted') p.push(`${where} (${quote(i.key)}) is in ${list}. Without ${g.fn === 'MATCH' ? 'a 0' : 'FALSE'} at its end, ${g.fn} expects a list in order. This one is not, and Excel missed the row.`);
  else if (w === 'below') p.push(`${some(r.items, x => `${quote(x.key)} (${at(x)})`)} ${n === 1 ? 'comes' : 'come'} before ${quote(i.x)} in ${list}, where the list starts. There is no step to take.`);
  else if (w === 'near') p.push(`${where} says ${quote(i.key)}. The closest on the list is ${quote(i.x)} in ${list}. It may be a typing slip, or a different thing: you decide.`);
  else if (w === 'absent') {
    const by = r.items.filter(x => x.x), gone = r.items.filter((x, n, l) => !x.x && l.findIndex(y => !y.x && at(y) === at(x)) === n), [line, first] = side ? ['column', 'row'] : ['row', 'column'], no = (t, c) => (c ? /\$?([A-Z]+)/ : /(\d+)/).exec(t)[1];
    const all = l => l.length < 2 || l.length > 6 ? some(l, x => x) : `${l.slice(0, -1).join(', ')} and ${l.at(-1)}`, on = x => x.listSheet === g.sheet ? '' : x.listSheet + ' ';
    if (gone.length) p.push(`${all(gone.map(x => `${quote(x.key)} (${at(x)})`))} ${gone.length === 1 ? 'is' : 'are'} not on the list. Add ${gone.length === 1 ? 'it' : 'them'} to the list, or correct the ${gone.length === 1 ? 'cell' : 'cells'}.`);
    if (by.length) p.push(...by.slice(0, 6).map(x => `${quote(x.key)} (${at(x)}) is not in ${on(x)}${x.range}, but it is in ${on(x)}${x.x.cell}. Is ${line} ${no(x.x.cell, side)} the one you were looking for? If not, add a ${line} to the list and type ${quote(x.key)} in ${first} ${no(x.range, !side)} of that ${line}.`), ...(e => e ? [`This ${g.fn} in ${by[0].formula} does not search ${side ? 'to the right of column' : 'below row'} ${e.end}.${e.to ? ` If you type ${quote(by[0].key)} in ${e.cell}, for example, change ${e.from} to ${e.to} in the formula.` : ''}`] : [])(by[0].edge));
  }
  else if (w === 'blank') p.push(`${some(r.items, at, 12)} ${n === 1 ? 'is' : 'are'} empty.`);
  if (w === 'type' && also.length && s === null) p.push(`There is also ${also.join(' and ')}.`);
  for (const t of p) d.append(el('p', '', t));
  const beside = w === 'absent' ? r.items.filter(x => x.x).slice(6) : []; if (beside.length) d.append(more(`${one(beside.length, 'more value', 'more values')} in another ${side ? 'row' : 'column'}`, beside, x => `${quote(x.key)} (${at(x)}) also appears in ${x.listSheet === g.sheet ? '' : x.listSheet + ' '}${x.x.cell}`));
  if (n > 1 && !['absent', 'blank', 'below'].includes(w)) {
    const hint = x => { const s = ['space', 'hidden', 'look'].includes(w) && spot(x.key, x.x); return s ? s.up ? `, ${s.up}` : s.down ? `, where the list has ${s.down}` : '' : ''; };
    const line = x => `${at(x)} ${quote(x.key)}${hint(x)}${['near', 'outside', 'column', 'written', 'unsorted', 'date'].includes(w) ? ` (list: ${quote(x.x)}, ${x.x.cell})` : ''}`;
    if (n <= 5) d.append(el('p', 'also', `Also ${r.items.slice(1).map(line).join('; ')}.`)); else d.append(more(`${one(n - 1, 'more cell', 'more cells')} with the same reason`, r.items.slice(1), line));
  } else if (w === 'absent' && n > 6) d.append(more('All of them', r.items, x => `${at(x)} ${quote(x.key)}`));
  return d;
}
function more(title, l, f) { const ul = el('ul'); for (const x of l.slice(0, 500)) ul.append(el('li', '', f(x))); if (l.length > 500) ul.append(el('li', '', `and ${num(l.length - 500)} more`)); return el('details', '', el('summary', '', title), ul); }
function copy(text) {
  const b = el('button', '', 'Copy the formula'); b.type = 'button';
  b.onclick = async () => { try { await navigator.clipboard.writeText(text); b.textContent = 'Copied'; } catch { b.textContent = 'Select it and copy'; } setTimeout(() => { b.textContent = 'Copy the formula'; }, 1800); };
  return b;
}
const fill = g => g.first === g.last ? '' : !g.solid ? `, then copy it to the other cells from ${g.first} to ${g.last} that have this formula` : g.columns > 1 ? `, then fill it over ${g.first} to ${g.last}` : g.first.replace(/\d+/, '') === g.last.replace(/\d+/, '') ? `, then fill it down to ${g.last}` : `, then fill it across to ${g.last}`;

function wrongs(g) {
  const d = el('section', 'reason wrongs'), lucky = g.wrong.filter(w => w.lucky), bad = g.wrong.filter(w => !w.lucky), wild = bad.filter(w => w.kind === 'wild'), off = bad.filter(w => w.kind !== 'wild');
  const at = x => x.from ? x.from.cell : x.formula;
  const table = (heads, rows) => { const t = el('table'), b = el('tbody'); t.append(el('thead', '', el('tr', '', ...heads.map(h => { const n = el('th', '', h); n.scope = 'col'; return n; })))); for (const r of rows) b.append(el('tr', '', ...r.map(c => c instanceof Node ? c : el('td', '', c)))); t.append(b); return el('div', 'scroll', t); };
  const right = w => w.should ? el('td', 'good', value(w.should)) : el('td', '', w.because?.[0] === 'near' ? `nothing. Closest on the list: ${value(w.x)}` : w.right ? `the row of ${w.right.cell}` : 'nothing, it is not on the list');
  const rows = l => l.map(w => [w.formula, value(w.key), el('td', 'bad', value(w.now)), right(w)]);
  if (off.length || lucky.length) {
    d.append(el('h3', '', off.length ? 'Wrong answers with no error' : 'Right, but only by luck', el('span', 'count', `${num(off.length || lucky.length)} ${(off.length || lucky.length) === 1 ? 'row' : 'rows'}`)));
    d.append(el('p', '', `This formula does not ask for an exact match${g.fn === 'MATCH' ? ', because there is no 0 at its end' : ', because there is no FALSE at its end'}. On a list that is not in order, Excel then stops at some other row and shows that answer as if it were right.`));
    if (off.length) d.append(table(['Cell', 'Looked up', 'Excel shows', 'It should be'], rows(off.slice(0, 12))));
    if (off.length > 12) d.append(more(`${one(off.length - 12, 'more wrong answer', 'more wrong answers')}`, off.slice(12), w => `${w.formula}, ${value(w.key)}: shows ${value(w.now)}, should be ${right(w).textContent}`));
    if (lucky.length && off.length) d.append(el('p', 'also', `${one(lucky.length, 'more lands', 'more land')} on the wrong row and ${lucky.length === 1 ? 'shows' : 'show'} the right answer by luck: ${some(lucky, w => w.formula, 12)}.`));
  }
  if (wild.length) {
    d.append(el('h3', '', wild.every(w => w.key.text.includes('~')) ? 'A ~ found the wrong row' : 'A * or ? found the wrong row', el('span', 'count', `${num(wild.length)} ${wild.length === 1 ? 'row' : 'rows'}`)), el('p', '', 'In a lookup, * means any text, ? means any one character, and ~ means: take the next character as it stands. Excel takes the first row that fits.'));
    d.append(table(['Cell', 'Looked up', 'Excel took', 'Its own row'], wild.slice(0, 12).map(w => [w.formula, value(w.key), el('td', 'bad', `${value(w.x)} (${w.x.cell})`), w.right ? el('td', 'good', w.right.cell) : el('td', '', 'not on the list')])));
    if (wild.length > 12) d.append(more(one(wild.length - 12, 'more', 'more'), wild.slice(12), w => `${at(w)} ${value(w.key)} took ${value(w.x)}`));
  }
  return d;
}
const PEEK = 16;
function preview(g, f, whole) { // the column as it would look, row by row
  const err = v => v.k === 'e', same = r => r.was.k === r.will.k && r.was.text === r.will.text, sort = r => err(r.will) ? 'none' : same(r) ? 'same' : 'new', say = v => v.k === 'n' && v.fmt === 'percent' ? `${+(v.v * 100).toFixed(2)}%` : value(v);
  let l = f.preview; const n = { none: 0, same: 0, new: 0 }; for (const r of l) n[sort(r)]++;
  if (l.length > PEEK && !whole) { const left = { none: Math.min(n.none, 4), new: Math.min(n.new, 8), same: Math.min(n.same, 4) }; for (const k of ['none', 'new', 'same']) left[k] = Math.min(n[k], left[k] + PEEK - left.none - left.new - left.same); l = l.filter(r => left[sort(r)]-- > 0); }
  const box = el('div', 'peek'), t = el('table', ''), why = el('div', 'why'), on = (c, s) => `${s === g.sheet ? '' : s + ' '}${c}`; why.setAttribute('role', 'status');
  const show = r => {
    const x = r.x, me = r.from ? on(r.from.cell, r.from.sheet) : r.cell, there = x && on(x.cell, r.listSheet), kind = r.why?.[0]; why.replaceChildren();
    if (r.key.k === '' || r.key.text === '') return why.append(el('p', '', 'There is nothing to look up in this row.'));
    if (r.hit) return why.append(el('p', '', `${quote(r.key)} is on the list, in ${on(r.hit.cell, r.listSheet)}. The answer there is ${r.will.text}.`));
    const plain = { near: `${quote(r.key)} isn’t on the list. ${there} has ${quote(x || r.key)}. Check which code you need.`, column: `${quote(r.key)} is in ${there}. This lookup searches ${g.fn === 'HLOOKUP' ? 'another row' : 'another column'}.`, outside: `${quote(r.key)} is in ${there}, outside the range this lookup searches.` };
    if (!x || !kind || kind === 'absent' || kind === 'below') return why.append(el('p', '', `${quote(r.key)} isn’t on the list.`));
    if (plain[kind] && kind !== 'near') return why.append(el('p', '', plain[kind]));
    const bool = kind === 'type' && [r.key.k, x.k].includes('b');
    why.append(tiles(r.key, x, me, there), el('p', '', plain[kind] || `${bool ? 'One is text, the other is TRUE or FALSE' : TITLE[kind]}. This row looks up ${quote(r.key)}, and ${there} has ${quote(x)}. Excel takes them for two different values, and this formula doesn’t change that.`));
  };
  t.append(el('tr', '', el('th', '', 'Looked up'), el('th', '', 'Now'), el('th', '', 'With the formula')));
  for (const r of l) {
    const s = sort(r), name = r.key.text === '' ? 'empty' : value(r.key); let to = say(r.will);
    if (s === 'none') { to = el('button', 'na', r.will.text); to.setAttribute('aria-label', `${r.cell}, ${name}: ${r.will.text}, show why`); to.onclick = () => { for (const b of t.querySelectorAll('.na')) b.setAttribute('aria-pressed', b === to); show(r); }; to.setAttribute('aria-pressed', 'false'); }
    t.append(el('tr', s, el('td', 'key', name), el('td', s === 'new' ? 'bad' : '', say(r.was)), el('td', s === 'new' ? 'good' : '', to)));
  }
  const errs = [...new Set(f.preview.filter(r => sort(r) === 'none').map(r => r.will.text))].join(' or ');
  box.append(t); if (f.preview.length > l.length) { const p = el('p', '', `${num(l.length)} of ${num(f.preview.length)} rows. `); if (f.preview.length <= 2000) { const all = el('button', 'rest', 'Show all'); all.onclick = () => { const next = preview(g, f, true); box.replaceWith(next); const to = next.querySelector('button') || next; if (to === next) next.tabIndex = -1; to.focus(); }; p.append(all); } box.append(p); }
  box.append(el('p', '', [n.new && `${num(n.new)} new`, n.same && `${num(n.same)} as before`, n.none && `${num(n.none)} ${errs}. Press ${n.none > 1 ? 'one' : 'it'} to see why`].filter(Boolean).join(', ') + '.'), why); return box;
}
function repairBox(g) {
  const f = g.fix || g.exact; if (!f) return g.able || g.wrong.length ? el('section', 'fix', el('h3', '', 'What to do'), el('p', '', g.wrong.some(x => x.kind === 'nearest' && !x.lucky) ? `Typing the codes again won’t help here. The formula has no ${g.fn === 'MATCH' ? '0' : 'FALSE'} at its end, and adding it could change answers that look right now. Try it in a copy and compare every row.` : 'This page found no single formula that repairs these rows and leaves the others alone. Type the cells again the way the list has them.')) : null;
  const off = g.wrong.filter(w => !w.lucky), lucky = g.wrong.length - off.length, all = f.won === f.of;
  const d = el('section', 'fix', el('h3', '', !g.fix ? 'Make it say so when there is no match' : !all ? `A formula that finds ${num(f.won)} of the ${num(f.of)}` : off.length ? 'A formula that takes the right row' : f.of < g.searched - g.found - g.wrong.length ? `This formula finds ${num(f.of)} of the ${num(g.searched - g.found)} missing rows` : f.of === 1 ? 'A formula that finds it' : `A formula that finds ${f.of === 2 ? 'both' : `all ${num(f.of)}`}`));
  d.append(el('code', '', f.formula), el('p', '', copy(f.formula)), el('p', '', `Paste it in ${f.cell}${fill(g)}.`));
  if (f.preview) d.append(preview(g, f));
  if (g.fix) {
    const gone = [...g.reasons.filter(r => ['near', 'absent'].includes(r.why[0])).flatMap(r => r.items), ...g.wrong.filter(w => !w.right)], names = some(gone, x => quote(x.key), 4), they = gone.length === 1 ? 'it' : 'them', kept = g.found + lucky;
    if (all && off.length) { const n = off.filter(w => w.right).length; d.append(el('p', '', `Worked out on ${g.searched === 1 ? 'the row' : `all ${num(g.searched)} rows`}: ${[n && `${num(n)} wrong ${n === 1 ? 'answer is' : 'answers are'} corrected`, kept && `${num(kept)} ${kept === 1 ? 'stays as it is' : 'stay as they are'}`].filter(Boolean).join(', ')}${lucky ? `, ${num(lucky)} of those no longer by luck` : ''}.`)); }
    else if (!f.checked) d.append(el('p', '', 'This page could not work it out on every row. Try it on one row first.'));
    else d.append(el('p', '', `This page worked it out on ${g.searched === 1 ? 'the row' : `all ${num(g.searched)} rows`}.${kept ? ` The ${kept === 1 ? 'row that is' : `${num(kept)} rows that are`} right now ${kept === 1 ? 'stays' : 'stay'} the same.` : ''}`));
    if (gone.length) d.append(el('p', '', off.length && g.whole ? `${names} ${gone.length === 1 ? 'is' : 'are'} not on the list. The formula then shows #N/A instead of another row’s answer.` : `${names} ${gone.length === 1 ? 'is' : 'are'} not on the list, so no formula can find ${they}.`));
    if (f.beside) d.append(el('p', '', `It searches ${f.beside} instead.`)); else if (f.moved) d.append(el('p', '', `It searches ${g.across ? 'further along' : `rows ${num(f.rows[0])} to ${num(f.rows[1])}`}, and the $ signs keep it there when you fill.`));
    if (f.left?.length) d.append(el('p', '', `Type these again by hand: ${some(f.left, x => x, 20)}.`));
    if (f.formula.includes('SUBSTITUTE(')) d.append(el('p', '', 'It is long because it swaps each odd character. Typing those cells again works too, and then your own formula can stay short.'));
  } else d.append(el('p', '', g.whole ? 'Rows with no match then show #N/A, where now they show another row’s answer.' : 'Rows with no match then count as missing, where now they take another row’s answer.'));
  for (const o of g.also) if (o.fix) d.append(el('p', '', `For ${o.head ? `${o.head}, ` : ''}${span(o)}:`), el('code', '', o.fix.formula), el('p', '', copy(o.fix.formula)), o.fix.preview ? preview(o, o.fix) : '');
  return d;
}
const span = g => g.first === g.last ? g.first : `${g.first} to ${g.last}`;
function card(g) {
  const bad = g.wrong.filter(w => !w.lucky).length, miss = g.searched - g.found - g.wrong.length;
  const art = el('article', '', el('h2', '', g.head || `${g.fn} in ${g.first}`, el('small', '', `${g.fn} in ${span(g)}, sheet ${g.sheet}`)));
  const line = [bad && `${one(bad, 'answer is', 'answers are')} wrong`, miss && `${one(miss, 'row finds', 'rows find')} nothing`].filter(Boolean).join(', ');
  if (line) art.append(el('p', 'big', g.searched === 1 ? `${line}.` : `${line}, out of ${num(g.searched)}.`));
  if (g.also.length) art.append(el('p', '', `The same rows are missing in ${g.also.map(o => o.head ? `${o.head} (${span(o)})` : span(o)).join(', ')}, for the same reasons.`));
  art.append(el('p', 'now', el('code', '', g.formula.length > 300 ? g.formula.slice(0, 300) + '…' : g.formula)));
  if (g.hidden) art.append(el('p', '', miss === 1 ? 'It shows no error, because the formula turns the miss into another answer.' : `${one(g.hidden, 'of them shows', 'of them show')} no error, because the formula turns the miss into another answer.`));
  if (g.slid && g.reasons.some(r => r.why[0] === 'outside')) art.append(el('p', '', 'The range has no $ signs, so it slides along with each row and leaves part of the list behind.'));
  const body = el('div', 'body'), left = el('div', 'reasons');
  if (g.wrong.length) left.append(wrongs(g));
  for (const r of g.reasons) left.append(reason(g, r));
  if (g.twice.length) {
    const s = el('section', 'reason', el('h3', '', 'On the list more than once', el('span', 'count', `${num(g.twice.length)} ${g.twice.length === 1 ? 'row' : 'rows'}`)));
    const say = t => `${quote(t.key)} is in ${t.cells.join(', ')}${t.times > t.cells.length ? ` and ${t.times - t.cells.length} more` : ''}. ${g.fn} takes the ${g.backward ? 'last' : 'first'}, ${value(t.takes)}. Another says ${value(t.other)}.`;
    for (const t of g.twice.slice(0, 3)) s.append(el('p', '', say(t))); if (g.twice.length > 3) s.append(more(one(g.twice.length - 3, 'more', 'more'), g.twice.slice(3), say)); left.append(s);
  }
  body.append(left); const f = repairBox(g); if (f) body.append(f); else body.classList.add('alone');
  art.append(body); return art;
}

const SKIP = { key: 'work out what to look up inside the formula, in a way this page cannot follow', range: 'search a list this page cannot follow, such as one in another file', mode: 'use nearest match, and the page could not tell which row Excel took', index: 'have a column number this page cannot work out', other: 'use a search setting this page does not know', deep: 'are inside a formula that chooses between answers, in a way this page cannot follow', many: 'fill several cells from one formula', old: 'need a newer Excel than the one that saved this file', unsure: 'have a saved answer this page does not arrive at. Press F9 in Excel, save, and try again' };
function show(r, name, isSample) {
  out.replaceChildren(); const add = (...n) => out.append(...n);
  if (!r.ok) { add(el('p', 'sum', `${name} could not be read.`), el('p', 'say', r.why)); return; }
  const each = r.groups.flatMap(g => [g, ...g.also]), cells = l => l.reduce((n, x) => n + x.cells.length, 0), miss = each.reduce((n, g) => n + g.reasons.reduce((m, q) => m + cells(q.items), 0), 0), bad = each.reduce((n, g) => n + cells(g.wrong.filter(w => !w.lucky)), 0);
  if (isSample) add(el('p', 'sum', 'An example: the order sheet of a bicycle workshop.'), el('p', 'say', 'The workshop is invented. Excel calculated the sheet, and these are its real answers.'));
  else if (miss || bad) add(el('p', 'sum', `${name}: ${[miss && `${one(miss, 'lookup finds', 'lookups find')} nothing`, bad && `${one(bad, 'gives', 'give')} a wrong answer`].filter(Boolean).join(', ').toLowerCase()}.`), el('p', 'say', `${one(r.total, 'lookup formula was', 'lookup formulas were')} checked.`));
  else if (r.groups.length) add(el('p', 'sum', `${name}: every lookup read here found something.`), el('p', 'say', 'There is still something to look at.'));
  else if (r.found) add(el('p', 'sum', `${name}: ${r.found === 1 ? 'the one lookup' : `all ${num(r.found)} lookups`} read here ${r.found === 1 ? 'finds its row' : 'find their row'}.`), el('p', 'say', 'Nothing is missing.'));
  else add(el('p', 'sum', `${name} has no lookup that this page can follow.`), el('p', 'say', 'It reads VLOOKUP, HLOOKUP, XLOOKUP, MATCH and XMATCH.'));
  for (const g of isSample ? [...r.groups].reverse() : r.groups.slice(0, 40)) add(card(g));
  if (r.groups.length > 40) add(el('p', 'say', `${num(r.groups.length - 40)} smaller ones are not shown.`));
  const q = Object.entries(r.skip).filter(([, l]) => l.length).map(([k, l]) => `${num(l.length)} ${SKIP[k]}: ${some(l, x => x)}.`);
  if (r.noResult) q.push(`${num(r.noResult)} have no saved answer. Open the file in Excel, save it once, and try again.`);
  if (q.length) { const ul = el('ul'); for (const t of q) ul.append(el('li', '', t)); add(el('details', 'quiet', el('summary', '', 'Lookups that were not checked'), ul)); }
}

let turn = 0;
async function open(file) {
  if (!file) return;
  const mine = ++turn, name = file.name; let r;
  out.replaceChildren(el('p', 'sum', `Reading ${name}…`));
  try {
    if (file.size > 60e6) r = { ok: false, why: 'It is over 60 MB, which is more than this page opens.' };
    else { const b = new Uint8Array(await file.arrayBuffer()); await new Promise(f => setTimeout(f, 30)); r = checkLookups(b); }
  } catch { r = { ok: false, why: 'The file is damaged, or too big for this page. Open it in Excel, save a fresh copy and try that.' }; }
  if (mine !== turn) return;
  show(r, name); out.focus({ preventScroll: true }); out.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
}
const f = $('f'), drop = document.querySelector('.drop');
f.onchange = () => { open(f.files[0]); f.value = ''; };
addEventListener('dragover', e => { e.preventDefault(); drop.classList.add('over'); });
addEventListener('dragleave', e => { if (!e.relatedTarget) drop.classList.remove('over'); });
addEventListener('drop', e => { e.preventDefault(); drop.classList.remove('over'); open(e.dataTransfer.files[0]); });
const T = text => ({ k: 's', v: text, text, fmt: '' });
$('hook').append(tiles(T('\u0422\u0420-8080'), T('TP-8080'), 'Your order', 'The list'), el('p', '', 'The T and the P in the order are Cyrillic letters. Excel sees two different part numbers.'));
show(checkLookups(Uint8Array.from(atob(sample), c => c.charCodeAt(0))), 'Workshop orders.xlsx', true);
