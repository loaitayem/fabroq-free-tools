/* (c) 2026 FABROQ LLC. Terms of use: https://loaitayem.github.io/fabroq-free-tools/terms/ */
// Reads the first lines only to fill in the settings. The person can change every one of them; check.js does the checking.
export function split(text, separator, max = 2000) {
  const rows = [];
  let row = [], field = '', quoted = false, empty = true;
  const end = () => { row.push(field.trim()); field = ''; empty = true; if (row.some(Boolean)) rows.push(row); row = []; };
  for (let i = 0; i < text.length && rows.length < max; i++) {
    const c = text[i];
    if (quoted) { if (c !== '"') field += c; else if (text[i + 1] === '"') { field += '"'; i++; } else quoted = false; }
    else if (c === '"' && empty) { field = ''; quoted = true; empty = false; }
    else if (c === separator) { row.push(field.trim()); field = ''; empty = true; }
    else if (c === '\n') end();
    else { field += c; if (empty && c.trim()) empty = false; }
  }
  if (rows.length < max) end();
  return rows;
}

// Every heading becomes a few plain words: "Rechnungsnr", "InvoiceNumber" and "Invoice #" are all "invoice no".
const same = { no: 'no nr num number nummer nº n° número numero', id: 'id', ref: 'ref reference referenz', date: 'datum fecha date', amount: 'amount betrag summe importe importo montant', invoice: 'invoice inv bill rechnung factura fattura facture', customer: 'customer client kunde cliente', supplier: 'vendor supplier company contact lieferant debtor payee', issue: 'issue issued', gross: 'gross brutto grand' };
const plain = Object.fromEntries(Object.entries(same).flatMap(([word, all]) => all.split(' ').map(w => [w, word])));
export function wordsOf(heading) {
  let t = heading.replace(/([a-zäöü])([A-Z])/g, '$1 $2').toLowerCase().replace(/#/g, ' no ');
  t = t.replace(/rechnungs(?=[\s_-]*[a-zäöü])/g, 'rechnung ').replace(/kunden(?=[\s_-]*[a-zäöü])/g, 'kunde ').replace(/\b(invoice|customer|client|contact|company|vendor|supplier|document|voucher)(?=(number|no|nr|id|code|date|name|total|amount|reference)\b)/g, '$1 ');
  let words = t.split(/[^\p{L}\p{N}°º]+/u).filter(Boolean).map(w => plain[w] ?? w);
  if (words.some(w => /^incl/.test(w))) words = words.filter(w => !/^(incl.*|vat|tax|mwst)$/.test(w));
  return [...new Set(words.filter(w => !/^(the|of|on|in|usd|eur|gbp|sales)$/.test(w)))].sort().join(' ');
}
// Best first. A heading counts only if it says nothing else, so "PO Number" or "Invoice Paid" is never taken.
const wanted = {
  date: [['date invoice'], ['date issue', 'issue', 'date document', 'invoiced'], ['date']],
  amount: [['amount gross invoice', 'amount gross', 'gross total', 'amount invoice', 'invoice total', 'amount total'], ['total'], ['amount', 'gross']],
  customer: [['customer name'], ['customer'], ['name supplier', 'supplier', 'bill to', 'invoice to'], ['name']],
};

export function guess(text) {
  const { separator, head, rows } = open(text, undefined, 2000), names = head.filter(Boolean), columns = { number: numberOf(names) };
  for (const what in wanted) {
    columns[what] = '';
    for (const good of wanted[what]) {
      const hits = names.filter(n => good.includes(wordsOf(n)));
      if (hits.length === 1) columns[what] = hits[0];
      if (hits.length) break; // Two that fit equally well: the person chooses.
    }
  }
  return { separator, names, ...columns, ...formats(head, rows, columns, separator) };
}
// The invoice number is taken only when one heading plainly says so and no other one speaks of an invoice number; else the person chooses.
// A wrong column would make the page say "Nothing found" about a list with a repeated invoice.
function numberOf(names) {
  const all = names.map(n => ({ n, w: wordsOf(n) }));
  const plainly = all.filter(({ w }) => /^(invoice|invoice no|invoice ref|invoice no supplier|invoice ref supplier)$/.test(w));
  const bare = plainly[0]?.w === 'invoice'; // A bare "Invoice" may also be an amount or a link.
  const rivals = all.filter(({ n, w }) => (bare ? /inv|bill|rechn|fakt|fact|doc|vouch|beleg|receipt/i : /inv|bill|rechn|fakt|fact/i).test(n) && (/\b(no|id|ref|code)\b/.test(w) || !/\b(date|issue|issued|amount|total|gross|net|sum|paid|due|open|balance|status|state|type|terms|currency|address|billing|to|by)\b/.test(w)) || /^extern\w*$/.test(w) || (/\b(ext|extern\w*)\b/.test(w) && /\b(no|id|voucher)\b/.test(w)) || (/\b(supplier|ext|extern\w*)\b/.test(w) && /\b(ref|code|document|doc|invoice|beleg\w*)\b/.test(w) && !/\b(date|amount|total|status)\b/.test(w)));
  return plainly.length === 1 && rivals.every(r => r.n === plainly[0].n) ? plainly[0].n : '';
}
function open(text, name, max = Infinity) {
  text = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const separators = { ',': ',', ';': ';', tab: '\t' };
  let separator = name ?? ',', most = 0;
  if (!name) for (const n in separators) { const k = (split(text, separators[n], 1)[0] ?? []).length; if (k > most) { most = k; separator = n; } }
  const [head = [], ...rows] = split(text, separators[separator], max);
  return { separator, head, rows };
}
const cellsOf = (head, rows, name) => (name ? rows.map(r => r[head.indexOf(name)] ?? '').filter(Boolean) : []);
const formats = (head, rows, columns, separator) => ({ dateOrder: orderOf(cellsOf(head, rows, columns.date), separator).order, decimalSign: signOf(cellsOf(head, rows, columns.amount), separator) });
// Other columns that hold dates or amounts; due dates first, then other dates. The check reads one of each, and the page says which it left out.
const DATE = /\b(due|invoice|paid|issue|ship|shipping|delivery|order|document|payment|bill)?dates?\b|datum|fecha|\b(due|maturity|delivered|shipped|sent|period)\b|paid on|fällig|zahlungsziel|^created([ _-]?(at|on|date))?$/i, SUM = /amount|total|betrag|\b(gross|net|netto|tax|vat|mwst|ust|discount|rabatt|freight|shipping|costs?|kosten|fees?|price|paid|open|outstanding|balances?|sum|summe|importe|montant|unpaid)\b|netto|brutto|summe/i;
const NEITHER = /\b(address|street|city|zip|postcode|post|postal|center|centre|code|type|list|phone|mobile)\b/i;
const isDate = v => { if (/^\d{1,2}(\.|st|nd|rd|th)? ?(jan(uary?|uar)?|feb(ruary?|ruar)?|mar(ch)?|märz?|mrz|apr(il)?|may|mai|june?|juni|july?|juli|aug(ust)?|sept?(ember)?|o[ck]t(ober)?|nov(ember)?|de[cz](ember)?)[., ]+\d{4}$/i.test(v)) return true; const p = /^(\d{1,4})[-/.](\d{1,2})[-/.](\d{1,4})(?!\d)/.exec(v); return Boolean(p) && (p[1].length === 4 ? p[2] <= 31 && p[3] <= 31 : p[1] <= 31 && p[2] <= 31 && (p[1] <= 12 || p[2] <= 12) && [2, 4].includes(p[3].length)); };
export function leftOut(text, separator, used) {
  const { head, rows } = open(text, separator);
  const kind = (n, i) => {
    // A tax column is a sum only if its heading says the tax and nothing else, or with its rate ("Umsatzsteuer 19%"), and the cells are no percentages. Every other heading follows the rules below.
    if (/^(umsatz|mehrwert)steuer([ _-]*\(?\d+([.,]\d+)? ?%\)?)?$/i.test(n) && rows.some(r => /^(EUR|CHF|[-+(€])?\s*\d/i.test(r[i] ?? '') && !/%/.test(r[i]))) return 2;
    if (/\blist[ _-]?price\b/i.test(n) && rows.some(r => /\d/.test(r[i] ?? ''))) return 2;
    const words = n + ' ' + n.replace(/([a-zäöü])([A-Z])/g, '$1 $2').replace(/[_-]/g, ' '), due = /\bdue|fällig|zahlungsziel/i.test(words) ? 0 : 1;
    if (rows.some(r => isDate(r[i] ?? ''))) return due;
    if (NEITHER.test(words) || (/\b(no|id|ref)\b/.test(wordsOf(n)) && !/amount|total|betrag/i.test(n)) || !rows.some(r => /\d/.test(r[i] ?? ''))) return 3;
    return (DATE.test(words) || DATE.test(n)) && !/amount|balance|total|betrag/i.test(words) ? due : SUM.test(words) ? 2 : 3; // "Amount Due" is a sum.
  };
  // A list with more columns than this is no invoice list; the check itself still reads it.
  return head.slice(0, 200).map((n, i) => [n, n && !used.includes(n) ? kind(n, i) : 3]).filter(([, k]) => k < 3).sort((a, b) => a[1] - b[1]).map(([n]) => n);
}
// What a column chosen by hand says about the order of its dates and its decimal sign.
export function look(text, separator, columns) {
  const { head, rows } = open(text, separator);
  return { ...formats(head, rows, columns, separator), ...{ dates: orderOf(cellsOf(head, rows, columns.date), separator) } };
}

// The order; how many dates fit only day first (DMY) or only month first (MDY); and for each order a real date as an example.
export function orderOf(dates, separator) {
  let ymd = 0, points = 0, all = 0; const only = { DMY: 0, MDY: 0 }, example = {}, clear = {};
  for (const text of dates) {
    const p = /^(\d{1,4})([-/.])(\d{1,2})[-/.](\d{1,4})/.exec(text);
    if (!p) continue;
    if (p[1].length > 2) { ymd++; continue; }
    if (p[2] === '.') { points++; continue; }
    all++;
    const a = Number(p[1]), b = Number(p[3]), y = p[4], real = { DMY: exists(y, b, a), MDY: exists(y, a, b) };
    for (const [order, other] of [['DMY', 'MDY'], ['MDY', 'DMY']]) {
      const alone = real[order] && !real[other] && (order === 'DMY' ? a : b) > 12;
      if (alone) only[order]++;
      if (alone && !clear[order]) clear[order] = p[0];
      if (real[order] && !example[order]) example[order] = p[0];
    }
  }
  Object.assign(example, clear);
  let order = 'YMD';
  if (points > all + ymd) order = 'DMY';
  else if (all > ymd) order = only.DMY > only.MDY ? 'DMY' : only.MDY > only.DMY ? 'MDY' : separator === ';' ? 'DMY' : 'MDY';
  else if (!all && !ymd) order = points || separator === ';' ? 'DMY' : 'YMD';
  return all ? { order, all, only, example } : { order };
}
function exists(y, m, d) {
  if (y.length !== 4 || y < 1900 || y > 2200) return false;
  const day = new Date(Date.UTC(y, m - 1, d));
  return day.getUTCMonth() === m - 1 && day.getUTCDate() === d;
}

export function signOf(amounts, separator) {
  let point = 0, comma = 0;
  for (const a of amounts) { if (/\.\d{1,2}\D*$/.test(a)) point++; else if (/,\d{1,2}\D*$/.test(a)) comma++; }
  return point === comma ? (separator === ';' ? ',' : '.') : point > comma ? '.' : ',';
}

// Nothing in it but separators, quotation marks and blanks.
export const blank = text => !/[^\s,;"\uFEFF]/.test(text);

// One cell of the saved file. A text that a spreadsheet would run as a formula gets an apostrophe in front.
export const cell = v => { const t = String(v), safe = /^[=+\-@\t\r]/.test(t) && !/^[+-]?[\d.,]+$/.test(t) ? "'" + t : t; return /[",;\t\n\r]/.test(safe) ? '"' + safe.replace(/"/g, '""') + '"' : safe; };
