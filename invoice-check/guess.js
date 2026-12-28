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
  const rivals = all.filter(({ n, w }) => (bare ? /inv|bill|rechn|fakt|fact|doc|vouch|beleg|receipt/i : /inv|bill|rechn|fakt|fact/i).test(n) && (/\b(no|id|ref|code)\b/.test(w) || !/\b(date|issue|issued|amount|total|gross|net|sum|paid|due|open|balance|status|state|type|terms|currency|address|billing|to|by)\b/.test(w)) || /\bexternal\b/.test(w) || /^(ref supplier|code supplier)$/.test(w));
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
// Other columns that hold dates or amounts; dates first. The check reads one of each, and the page says which it left out.
export function leftOut(text, separator, used) {
  const { head, rows } = open(text, separator, 200);
  const kind = (n, i) => /date|datum|fecha|\bdue\b/i.test(n) || rows.some(r => /^\d{1,4}[-/.]\d{1,2}[-/.]\d{2,4}\b/.test(r[i] ?? '')) ? 0 : /amount|total|betrag|gross|\bnet\b|\btax\b|\bvat\b|paid|balance|price|sum/i.test(n) ? 1 : 2;
  return head.map((n, i) => [n, kind(n, i)]).filter(([n, k]) => n && k < 2 && !used.includes(n)).sort((a, b) => a[1] - b[1]).map(([n]) => n);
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

// One cell of the saved file. A text that a spreadsheet would run as a formula gets an apostrophe in front.
export const cell = v => { const t = String(v), safe = /^[=+\-@\t\r]/.test(t) && !/^[+-]?[\d.,]+$/.test(t) ? "'" + t : t; return /[",;\t\n\r]/.test(safe) ? '"' + safe.replace(/"/g, '""') + '"' : safe; };
