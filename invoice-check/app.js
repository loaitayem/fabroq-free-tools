/* (c) 2026 FABROQ LLC. Terms of use: https://loaitayem.github.io/fabroq-free-tools/terms/ */
import { check } from './check.js';
import { guess, look, leftOut, split, cell, blank } from './guess.js';
const $ = id => document.getElementById(id), out = $('out'), list = $('list');
const el = (tag, cls, ...kids) => { const n = document.createElement(tag); if (cls) n.className = cls; n.append(...kids); return n; };
const MONTHS = 'January February March April May June July August September October November December'.split(' ');
const num = v => v.toLocaleString('en-US'), SHOWN = 500;
const words = {
  'invoice number used more than once': 'This invoice number is used more than once',
  'same customer, date and amount': 'Another number has the same customer, date and amount',
  'date cannot be read': 'This date does not exist or cannot be read',
  'amount cannot be read': 'This amount cannot be read',
  'amount below zero': 'This amount is below zero',
  'no invoice number': 'The invoice number is missing',
  'no customer': 'The customer is missing',
  'wrong number of columns': 'This line has too few or too many columns',
};
const sample = 'Invoice No,Customer,Invoice Date,Total\nA-101,North Cafe,2026-11-03,"1,250.00"\nA-102,Hill Garage,2026-11-05,480.00\nA-103,North Cafe,2026-11-03,1250.00\nA-104,"Baker, Smith & Co",2026-11-31,90.50\nA-102,River Books,2026-11-09,75.00\nA-105,River Books,2026-11-12,12O.00\n';
const columns = { number: 'numberColumn', date: 'dateColumn', amount: 'amountColumn', customer: 'customerColumn' };

function fillColumns(names, chosen) {
  for (const what in columns) {
    const first = el('option', '', what === 'customer' ? 'No customer column' : 'Choose a column'); first.value = '';
    $(what).replaceChildren(first, ...[...new Set(names)].map(n => { const o = el('option', '', n); o.value = n; return o; }));
    $(what).value = chosen[what] ?? '';
  }
}
function read() {
  if (!list.value.trim()) { $('settings').hidden = true; say('Paste your invoice list first, or open a file.'); return; }
  if (blank(list.value)) { $('settings').hidden = true; say('The list is empty: it holds only separators.'); return; }
  const g = guess(list.value);
  fillColumns(g.names, g);
  $('separator').value = g.separator; $('dateOrder').value = g.dateOrder; $('decimalSign').value = g.decimalSign;
  $('settings').hidden = false;
  run();
}
// Another separator means other headings.
function headings() {
  const kept = Object.fromEntries(Object.keys(columns).map(w => [w, $(w).value]));
  const sep = $('separator').value === 'tab' ? '\t' : $('separator').value;
  const names = (split(list.value.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n'), sep, 1)[0] ?? []).filter(Boolean);
  fillColumns(names, Object.fromEntries(Object.entries(kept).map(([w, n]) => [w, names.includes(n) ? n : ''])));
  run();
}
function say(text, more) { out.replaceChildren(el('p', 'sum', text), ...(more ? [el('p', 'say', more)] : [])); }

function run() {
  const missing = ['number', 'date', 'amount'].filter(w => !$(w).value);
  if (missing.length) { say('Choose the ' + missing.map(w => ({ number: 'invoice number', date: 'date', amount: 'amount' })[w] + ' column').join(' and the ') + '.', 'Are the headings in the first line?'); return; }
  const s = { csv: list.value, separator: $('separator').value, dateOrder: $('dateOrder').value, decimalSign: $('decimalSign').value };
  for (const what in columns) s[columns[what]] = $(what).value;
  let result;
  try { result = check(s); } catch (e) { say(e.message); return; }
  const notes = [];
  if (!s.customerColumn) notes.push('Without a customer column, possible duplicates under different numbers were not checked.');
  const { dates } = look(s.csv, s.separator, { date: s.dateColumn, amount: s.amountColumn });
  const example = dates.example?.[s.dateOrder];
  if (example) {
    const day = s.dateOrder === 'DMY', [a, b, y] = example.split(/\D/), shown = dates.only[s.dateOrder], against = dates.only[day ? 'MDY' : 'DMY'];
    let note = `Dates were read as ${day ? 'day, month, year' : 'month, day, year'}. For example, ${example} is ${MONTHS[(day ? b : a) - 1]} ${Number(day ? a : b)}, ${y}.`;
    if (against && against >= shown) note += ` But ${num(against)} of your ${num(dates.all)} dates ${against === 1 ? 'is' : 'are'} valid only with the ${day ? 'month' : 'day'} first, so please check the date format above.`;
    else if (!shown) note += ' No date in the list shows which order is right.';
    else if (shown < dates.all && (shown < 3 || shown * 10 < dates.all)) note += ` Only ${num(shown)} of your ${num(dates.all)} dates ${shown === 1 ? 'makes' : 'make'} it clear that the ${day ? 'day' : 'month'} comes first. Please check that the others are written the same way.`;
    notes.push(note);
  }
  const [other] = leftOut(s.csv, s.separator, [s.numberColumn, s.dateColumn, s.amountColumn, s.customerColumn]);
  if (other) notes.push(`Other columns, such as “${other}”, were not checked. To check one, choose it above.`);
  const told = notes.map(n => el('p', 'say hint', n));
  const { found, count } = result, lines = new Set(found.map(f => f.line)).size;
  if (!found.length) {
    out.replaceChildren(el('p', 'sum', `Nothing found in ${num(count)} ${count === 1 ? 'invoice' : 'invoices'}.`), el('p', 'say', `No number in the column “${s.numberColumn}” is used twice. Every date in “${s.dateColumn}” and every amount in “${s.amountColumn}” can be read.${s.customerColumn ? ` No two invoices have the same “${s.customerColumn}”, date and amount.` : ''} If you enter a valid date or amount by mistake, the check won’t catch it.`), ...told);
    return;
  }
  const save = el('button', '', 'Save this list as a CSV file'); save.type = 'button';
  save.onclick = () => {
    const text = '\uFEFF' + [['Line', 'Invoice', 'What to check', 'Detail'], ...found.map(f => [f.line, f.invoice, words[f.problem] ?? f.problem, f.detail])].map(r => r.map(cell).join(',')).join('\r\n') + '\r\n';
    const a = el('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv' })); a.download = 'invoices-to-check.csv'; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  };
  const body = el('tbody', '', ...found.slice(0, SHOWN).map(f => el('tr', '', el('td', 'n', num(f.line)), el('td', '', f.invoice || '(none)'), el('td', '', el('b', '', words[f.problem] ?? f.problem), f.detail ? el('span', 'detail', f.detail) : ''))));
  const head = el('thead', '', el('tr', '', ...['Line', 'Invoice', 'What to check'].map(t => { const h = el('th', '', t); h.scope = 'col'; return h; })));
  out.replaceChildren(
    el('p', 'sum', `${num(lines)} of ${num(count)} ${count === 1 ? 'invoice' : 'invoices'} ${lines === 1 ? 'needs' : 'need'} a look.`),
    el('p', 'say', 'The first line contains your column headings. Not every flagged invoice is a mistake. Credit notes normally have negative amounts, and a customer can place two orders for the same amount on the same day.'),
    ...told,
    el('table', '', head, body),
    ...(found.length > SHOWN ? [el('p', 'say', `The first ${num(SHOWN)} of ${num(found.length)} entries are shown. The saved file has all of them.`)] : []),
    el('p', 'bar', save));
}

async function open(file) {
  if (!file) return;
  if (/\.(xlsx?|xlsm|pdf|ods|numbers)$/i.test(file.name)) { $('settings').hidden = true; say('This page reads CSV and text files. In your spreadsheet program, save the list as CSV, or copy the cells and paste them here.'); return; }
  const bytes = await file.arrayBuffer();
  const mark = new Uint8Array(bytes.slice(0, 2)), wide = mark[0] === 255 && mark[1] === 254 ? 'utf-16le' : mark[0] === 254 && mark[1] === 255 ? 'utf-16be' : '';
  let text; if (wide) text = new TextDecoder(wide).decode(bytes); else try { text = new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { text = new TextDecoder('windows-1252').decode(bytes); }
  list.value = text; read(); out.focus({ preventScroll: true }); out.scrollIntoView({ block: 'start' });
}
$('file').onchange = e => { open(e.target.files[0]); e.target.value = ''; };
$('go').onclick = () => { read(); out.scrollIntoView({ block: 'nearest' }); };
$('try').onclick = () => { list.value = sample; read(); out.scrollIntoView({ block: 'nearest' }); };
// A browser puts a long text into the field slowly; a long paste is set in one go.
list.addEventListener('paste', e => {
  const text = e.clipboardData?.getData('text/plain') ?? '';
  if (text.length > 50000) { e.preventDefault(); list.setRangeText(text, list.selectionStart, list.selectionEnd, 'end'); }
  setTimeout(read);
});
// An edited list has no result until it is checked again.
list.addEventListener('input', () => { out.replaceChildren(); $('settings').hidden = true; });
for (const id of ['number', 'customer', 'dateOrder', 'decimalSign']) $(id).onchange = run;
// Another date or amount column may be written in another way.
for (const id of ['date', 'amount']) $(id).onchange = () => {
  const f = look(list.value, $('separator').value, { date: $('date').value, amount: $('amount').value });
  if (id === 'date') $('dateOrder').value = f.dateOrder; else $('decimalSign').value = f.decimalSign;
  run();
};
$('separator').onchange = headings;
addEventListener('dragover', e => e.preventDefault());
addEventListener('drop', e => { e.preventDefault(); if (e.dataTransfer.files.length) open(e.dataTransfer.files[0]); });
