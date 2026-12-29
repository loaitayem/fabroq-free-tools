/* (c) 2026 FABROQ LLC. Terms of use: https://loaitayem.github.io/fabroq-free-tools/terms/ */
export function check(s) {
// Reads the pasted invoice list and returns one item for each line to look at.
const stop = text => { throw new Error(text); };
if (typeof s.csv !== 'string' || !s.csv.trim()) stop('Paste your invoice list into the field csv.');
if (s.csv.length > 1000000) stop('The list is longer than 1,000,000 characters. Check it in parts.');
if (!['YMD', 'DMY', 'MDY'].includes(s.dateOrder)) stop('dateOrder must be YMD, DMY or MDY.');
if (!['.', ','].includes(s.decimalSign)) stop('decimalSign must be a point or a comma.');
if (![',', ';', 'tab'].includes(s.separator)) stop('separator must be a comma, a semicolon or the word tab.');
const separator = s.separator === 'tab' ? '\t' : s.separator;

// Quoted fields may hold the separator, doubled quotes and line breaks.
function readRows(text) {
  const rows = [];
  let fields = [], field = '', quoted = false, closed = false, line = 1, start = 1;
  const endRow = () => {
    fields.push(field);
    if (fields.some(f => f.trim() !== '')) rows.push({ line: start, fields: fields.map(f => f.trim()) });
    fields = []; field = ''; closed = false;
  };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '\n') line++;
    if (quoted) {
      if (c !== '"') field += c;
      else if (text[i + 1] === '"') { field += '"'; i++; }
      else { quoted = false; closed = true; }
    } else if (c === '"' && !closed && field.trim() === '') { field = ''; quoted = true; }
    else if (c === separator) { fields.push(field); field = ''; closed = false; }
    else if (c === '\n') { endRow(); start = line; }
    else if (!closed) field += c;
    else if (c.trim()) stop('Check the quotation marks from line ' + start + ' to line ' + line + ': there is text behind a closing one.');
  }
  if (quoted) stop('A quotation mark opened in line ' + start + ' is never closed.');
  endRow();
  return rows;
}

function readDate(text) {
  const parts = /^(\d{1,4})[-/.](\d{1,2})[-/.](\d{1,4})(?:[T ]+\d{1,2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?: ?[AP]M|Z)?)?$/i.exec(text);
  if (!parts) return null;
  const at = letter => Number(parts[s.dateOrder.indexOf(letter) + 1]);
  const [y, m, d] = [at('Y'), at('M'), at('D')];
  if (y < 1900 || y > 2200) return null;
  const day = new Date(Date.UTC(y, m - 1, d));
  return day.getUTCMonth() === m - 1 && day.getUTCDate() === d ? day.toISOString().slice(0, 10) : null;
}

// Only known currency signs and codes may stand beside the digits. Anything else, such as the letter O for a zero, is not read.
// A bare $, kr or ¥ can mean several currencies.
const names = { '$': 'USD CAD AUD NZD SGD HKD MXN', 'US$': 'USD', '€': 'EUR', '£': 'GBP EGP', '¥': 'JPY CNY', '₹': 'INR', 'Rs': 'INR', 'Rs.': 'INR', 'kr': 'SEK NOK DKK', 'kr.': 'SEK NOK DKK', 'zł': 'PLN', 'Fr.': 'CHF', 'R$': 'BRL', 'A$': 'AUD', 'C$': 'CAD' };
for (const code of 'USD EUR GBP JPY CNY INR CHF CAD AUD NZD SEK NOK DKK PLN CZK HUF RON TRY BRL MXN ZAR SGD HKD KRW ILS AED SAR EGP JOD QAR THB PHP IDR MYR'.split(' ')) names[code] = code;
const money = Object.keys(names).sort((x, y) => y.length - x.length).map(n => n.replace(/[$.]/g, '\\$&')).join('|');
const group = s.decimalSign === '.' ? "[, ']" : "[. ']";
const digits = '[1-9]\\d{0,2}(?:' + group + '\\d{3})+|\\d+';
const amountPattern = new RegExp('^(\\()? ?([+-])? ?(' + money + ')? ?([+-])? ?(' + digits + ')(?:\\' + s.decimalSign + '(\\d{1,2}))? ?(' + money + ')? ?([+-]|CR|DR)? ?(\\))?$');
function readAmount(text) {
  if (/[\r\n]/.test(text.trim())) return null;
  const p = amountPattern.exec(text.replace(/[\u2212\u2013]/g, '-').replace(/[\s\u00a0\u202f]+/g, ' ').trim());
  if (!p) return null;
  const [, open, first, before, second, whole, part, after, last, close] = p;
  const signs = [first, second, last, open].filter(Boolean);
  if (Boolean(open) !== Boolean(close) || signs.length > 1 || (before && after)) return null;
  const cents = Number(whole.replace(/\D/g, '')) * 100 + Number((part ?? '').padEnd(2, '0'));
  if (!Number.isSafeInteger(cents)) return null;
  return { cents: ['-', '(', 'CR'].includes(signs[0]) ? -cents : cents, currency: names[before ?? after] ?? '' };
}

const [head, ...rows] = readRows(s.csv.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n'));
if (!head) stop('The list is empty: it holds only separators.');
const column = (name, needed) => {
  const wanted = String(name ?? '').trim().toLowerCase();
  if (!wanted) return needed ? stop('Name the columns for the invoice number, the date and the amount.') : -1;
  const places = head.fields.flatMap((h, i) => (h.toLowerCase() === wanted ? [i] : []));
  if (places.length !== 1) stop((places.length ? 'Two columns are called ' : 'There is no column called ') + name + '. Your columns: ' + head.fields.join(' | '));
  return places[0];
};
const at = { number: column(s.numberColumn, true), date: column(s.dateColumn, true), amount: column(s.amountColumn, true), customer: column(s.customerColumn, false) };
if (!rows.length) stop('The list has headings but no invoices.');

const found = [];
const report = (row, problem, detail) => found.push({ line: row.line, invoice: row.fields[at.number] ?? '', problem, detail });
const byNumber = new Map(), byContent = new Map();
const keep = (map, key, row) => { if (map.has(key)) map.get(key).push(row); else map.set(key, [row]); };
for (const row of rows) {
  if (row.fields.length !== head.fields.length) { report(row, 'wrong number of columns', row.fields.length + ' instead of ' + head.fields.length); continue; }
  const number = row.fields[at.number], date = readDate(row.fields[at.date]), amount = readAmount(row.fields[at.amount]);
  if (!number) report(row, 'no invoice number', ''); else keep(byNumber, number.toLowerCase().replace(/\s+/g, ''), row);
  if (!date) report(row, 'date cannot be read', row.fields[at.date]);
  if (amount === null) report(row, 'amount cannot be read', row.fields[at.amount]);
  if (amount && amount.cents < 0) report(row, 'amount below zero', row.fields[at.amount]);
  if (at.customer >= 0 && !row.fields[at.customer]) report(row, 'no customer', '');
  const customer = at.customer < 0 ? '' : row.fields[at.customer].toLowerCase().replace(/\s+/g, ' ');
  if (customer && date && amount) keep(byContent, JSON.stringify([customer, date, amount.cents]), Object.assign(row, { currency: amount.currency }));
}
const others = (group, row) => 'also in line ' + group.slice(0, 11).filter(r => r !== row).slice(0, 10).map(r => r.line).join(', ') + (group.length > 11 ? ' and more' : '');
for (const group of byNumber.values()) if (group.length > 1) for (const row of group) report(row, 'invoice number used more than once', others(group, row));
for (const all of byContent.values()) {
  // An amount without a currency can equal one with any currency; amounts in two different currencies are not compared.
  const alike = (a, b) => !a || !b || a.split(' ').some(code => b.split(' ').includes(code));
  for (const currency of new Set(all.map(r => r.currency))) {
    const group = all.filter(r => alike(r.currency, currency));
    const numbers = new Set(group.map(r => r.fields[at.number].toLowerCase().replace(/\s+/g, '')));
    if (numbers.size > 1) for (const row of group) if (row.currency === currency) report(row, 'same customer, date and amount', others(group, row));
  }
}
found.sort((a, b) => a.line - b.line);
return { found, count: rows.length };
}
