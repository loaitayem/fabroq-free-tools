/* (c) 2026 FABROQ LLC. Terms of use: https://loaitayem.github.io/fabroq-free-tools/terms/ */
// Turns pasted lines into invoices: what each column is, which comma is a comma, which rows are not invoices.
const CURRENCY = /[$€£¥₹₪₺₩₽฿]|\b(?:USD|EUR|GBP|CAD|AUD|NZD|CHF|SEK|NOK|DKK|PLN|CZK|HUF|RON|ZAR|AED|SAR|QAR|KWD|BHD|OMR|JOD|EGP|ILS|TRY|INR|PKR|SGD|HKD|MYR|THB|PHP|IDR|JPY|CNY|MXN|BRL)\b|\b(?:C|A|US|CA|AU|NZ|HK|S|R|MX)(?=\$)|\bkr\b|\bz\u0142|\bRs\.?/gi;
const NUMBER = /^\d{1,3}(?:([.,'\u2019 ])\d{3})(?:\1\d{3})*(?:[.,]\d{1,4})?$|^\d+(?:[.,]\d{1,4})?$|^[.,]\d{1,4}$|^\d{1,2}(?:,\d{2})+,\d{3}(?:\.\d{1,4})?$/;

// "(1,240.00)", "1.240,00-", "$ 85", "120.50 CR" -> the digits as written, and the sign
function bare(text) {
  let t = String(text).replace(/[\u00a0\u202f\u2009]/g, ' ').replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '').replace(/[\u2212\u2013\u2014]/g, '-').trim(), minus = false;
  if (!/\d/.test(t)) return null;
  t = t.replace(CURRENCY, '').trim();
  if (/^\(.*\)\s*(?:CR)?$/i.test(t)) t = t.replace(/\s*CR$/i, '');
  if (/^\(.*\)$/.test(t)) { minus = true; t = t.slice(1, -1).trim() }
  if (/[\d)]\s*CR$/i.test(t)) { minus = !minus; t = t.replace(/\s*CR$/i, '') } else t = t.replace(/\s*DR$/i, '');
  if (/^-/.test(t) || /-$/.test(t)) { minus = !minus; t = t.replace(/^-\s*|\s*-$/g, '') } else t = t.replace(/^\+\s*/, '');
  t = t.trim();
  return NUMBER.test(t) ? { t, minus } : null;
}
// Which sign stands before the cents? Read from all amounts together; null when nothing settles it.
export function decimalOf(texts) {
  let dot = 0, comma = 0;
  for (const x of texts) {
    const b = bare(x); if (!b) continue; const t = b.t;
    const d = t.lastIndexOf('.'), c = t.lastIndexOf(',');
    if (d >= 0 && c >= 0) d > c ? dot += 5 : comma += 5;
    else if (d >= 0) { if (t.indexOf('.') !== d) comma += 3; else if (t.length - d - 1 !== 3) dot += 2 }
    else if (c >= 0) { if (t.indexOf(',') !== c) dot += 3; else if (t.length - c - 1 !== 3) comma += 2 }
  }
  return dot === comma ? null : dot > comma ? '.' : ',';
}
// "1.200" and "500": nothing but groups of three behind the sign, so it parts the thousands.
const THREE = /\b(?:KWD|BHD|OMR|JOD|TND|IQD|LYD)\b/i;
function grouped(texts) {
  const t = texts.map(bare).filter(Boolean).map(b => b.t).filter(x => /^\d+[.,]\d{3}$/.test(x)); if (!t.length || texts.some(x => THREE.test(x))) return null;
  if (t.some(x => /^0/.test(x) || /^\d{4,}/.test(x))) return /\./.test(t[0]) ? '.' : ',';
  return t.every(x => x.includes('.')) ? ',' : t.every(x => x.includes(',')) ? '.' : null;
}
export function money(text, decimal = '.') {
  const b = bare(text); if (!b) return null;
  // "12.50" in a list with decimal commas can't be 1,250: two digits behind the sign are cents.
  const odd = /^\d+([.,])(\d{1,2}|\d{4})$/.exec(b.t); if (odd && odd[1] !== decimal) decimal = odd[1];
  let t = b.t.replace(decimal === '.' ? /[,'\u2019 ]/g : /[.'\u2019 ]/g, ''); const i = t.lastIndexOf(decimal);
  if (i !== t.indexOf(decimal)) return null;
  const whole = i < 0 ? t : t.slice(0, i), part = i < 0 ? '' : t.slice(i + 1);
  return { minus: b.minus, whole: whole.replace(/^0+(?=\d)/, '') || '0', part };
}
export const units = (m, places) => { const v = Number(m.whole + m.part.padEnd(places, '0')); return m.minus && v ? -v : v };

const MONTHS = { jan: 1, ene: 1, gen: 1, feb: 2, fev: 2, mar: 3, maa: 3, mrt: 3, apr: 4, avr: 4, abr: 4, may: 5, mai: 5, mei: 5, mag: 5, jun: 6, juin: 6, giu: 6, jul: 7, juil: 7, lug: 7, aug: 8, aou: 8, ago: 8, sep: 9, sept: 9, set: 9, oct: 10, okt: 10, ott: 10, out: 10, nov: 11, dec: 12, dez: 12, dic: 12 };
const plain = t => String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '');
function dateParts(text) {
  const t = plain(text).trim().replace(/[ T]\d{1,2}:\d{2}.*$/, '').replace(/ de /gi, ' '); let m;
  if (m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(t)) return { y: +m[1], a: +m[2], b: +m[3], fixed: 'md' };
  if (m = /^(\d{1,2})[-/. ](\d{1,2})[-/. ](\d{4}|\d{2})$/.exec(t)) return { y: year(m[3]), a: +m[1], b: +m[2] };
  if (m = /^(?:[a-z]{3,9},? )?(\d{1,2})(?:st|nd|rd|th)?[-/. ]+([a-z]{3,9})\.?,?[-/. ]+(\d{4}|\d{2})$/i.exec(t)) return named(m[2], m[1], m[3]);
  if (m = /^(?:[a-z]{3,9},? )?([a-z]{3,9})\.?[-/. ]+(\d{1,2})(?:st|nd|rd|th)?,?[-/. ]+(\d{4}|\d{2})$/i.exec(t)) return named(m[1], m[2], m[3]);
  return null;
}
const year = y => y.length === 2 ? 2000 + +y : +y;
const named = (name, day, y) => { const w = name.toLowerCase(), k = MONTHS[w.slice(0, 4)] || MONTHS[w.slice(0, 3)]; return k ? { y: year(y), a: k, b: +day, fixed: 'md' } : null };
const real = (y, m, d) => { if (m < 1 || m > 12 || d < 1) return null; const t = Date.UTC(y, m - 1, d); return new Date(t).getUTCDate() === d ? t : null };
// Reads a column of dates. Day first or month first is settled by the column; `unsure` when nothing settles it.
export function dates(texts, force) {
  const p = texts.map(dateParts), loose = p.filter(x => x && !x.fixed);
  const dayFirst = loose.some(x => x.a > 12), monthFirst = loose.some(x => x.b > 12);
  const at = day => p.map(x => !x ? null : x.fixed || !day ? real(x.y, x.a, x.b) : real(x.y, x.b, x.a));
  const steps = v => { let up = 0, down = 0, last = null; for (const x of v) { if (x === null) continue; if (last !== null) x > last ? up++ : x < last && down++; last = x } return Math.min(up, down) };
  let day = dayFirst && !monthFirst, unsure = false;
  if (loose.length && dayFirst === monthFirst) {
    const a = steps(at(false)), b = steps(at(true));
    if (a !== b) day = b < a;          // the order of the lines is a hint, not a proof
    unsure = loose.some(x => x.a !== x.b);
  }
  if (force !== undefined && unsure) day = force;
  return { at: at(day), dayFirst: day, unsure };
}

function cells(line, mark) {
  if (mark !== ',' && mark !== ';' && mark !== '\t' && mark !== '|') return line.trim().split(mark);
  const out = []; let cell = '', q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) { if (c === '"') { if (line[i + 1] === '"') { cell += '"'; i++ } else q = false } else cell += c }
    else if (c === '"' && !cell.trim()) { q = true; cell = '' } else if (c === mark) { out.push(cell.trim()); cell = '' } else cell += c;
  }
  out.push(cell.trim());
  if (mark === '|' && out.length > 2 && !out[0] && !out[out.length - 1]) return out.slice(1, -1);
  return out;
}
const share = (list, f) => list.length ? list.filter(f).length / list.length : 0;
function split(lines) {
  if (share(lines, l => bare(l) !== null) >= .8 && !lines.some(l => l.includes('\t'))) return lines.map(l => [l.trim()]);
  // "1043  9 Mar 2026  1,215.40": these commas belong to the amounts, they don't part the columns.
  // "Facture 1042 85,50": and this one stands before the cents.
  const cents = lines.filter(l => l.includes(',')), tails = cents.length > lines.length * .5 && cents.every(l => /^[^,]*\s\d[\d. ]*,\d{2}\s*(?:[^\w\s,]|[A-Z]{3})?$/.test(l.trim()));
  const text = lines.join('\n'), thousands = /\d,\d{3}(?!\d)/.test(text) && / /.test(text) && !/,/.test(text.replace(/(\d),(?=\d{3}(?!\d))/g, '$1').replace(/[a-z]+\.? \d{1,2}, ?\d{4}/gi, ''));
  for (const mark of ['\t', ';', '|', ',', / {2,}/]) {
    if (mark === ',' && (thousands || tails)) continue;
    let rows = lines.map(l => cells(l, mark)); const times = {}; rows.forEach(r => { if (r.length > 1) times[r.length] = (times[r.length] || 0) + 1 });
    const most = Object.keys(times).reduce((a, b) => times[b] > (times[a] || 0) ? b : a, 0), first = rows.findIndex(r => r.length === +most);
    // The name of the firm and of the report stand above the table in many exports.
    if (first > 0 && first <= 12 && times[most] > 1 && rows.slice(0, first).every(r => r.filter(Boolean).length < Math.max(2, most - 1))) rows = rows.slice(first);
    if (rows.filter(r => r.length > 1).length < Math.max(1, rows.length * .7)) continue;
    if ((times[most] || 0) >= rows.length * .6) return rows;
  }
  // Copied from a PDF or a mail: words, with the amount at the end of the line.
  const CUR = "(?:(?:[A-Z]{1,2})?[$\u20ac\u00a3\u00a5\u20b9]|[A-Z]{3})", END = d => new RegExp(`^(.*?)\\s+((?:[-\\u2212(]\\s*)?(?:${CUR})?\\s*[-\\u2212(]?\\s*${d}\\)?-?(?:\\s*(?:${CUR}|CR))?\\)?)\\s*$`);
  const tail = END("\\d[\\d.,'\\u2019]*"), spaced = END("\\d{1,3}(?: \\d{3})+(?:[.,]\\d{1,2})?");
  return lines.map(l => {
    const long = spaced.exec(l.trim()), m = long && /\d/.test(long[1]) ? long : tail.exec(l.trim());
    if (!m) return [l.trim()];
    const d = /(?:^|\s)(\d{1,4}[-/.]\d{1,2}[-/.]\d{2,4}|\d{1,2} [A-Za-z]{3,9}\.? \d{2,4}|[A-Za-z]{3,9}\.? \d{1,2},? \d{4})(?=\s|$)/.exec(m[1]);
    const name = d && dateParts(d[1]) ? (m[1].slice(0, d.index) + ' ' + m[1].slice(d.index + d[0].length)).trim() : m[1];
    return [name, d && dateParts(d[1]) ? d[1] : '', m[2]];
  });
}
const HEAD = {
  amount: [/\b(open|outstanding|remaining|unpaid)\b|\bbalance\b|amount due|total due|\bdue amount|^due$|reste|\bsolde\b|offen|\bsaldo\b|pendiente|openstaand|residuo/i, /\b(amount|total|gross|value|sum|valor)\b|betrag|montant|import[eo]|bedrag|summe|\bpaid in\b/i, /\b(net|debit|price)\b/i],
  id: [/\b(invoice|inv|bill|document|doc|reference|ref)\b.*(no|num|nr|#|id)|\b(number|no\.?|nr\.?|num|ref|reference)\b|invoice ?#|rechnungsnummer/i, /\b(invoice|inv|bill|document|description|name)\b|#|facture|fattura|factura|rechnung|factuur/i],
  date: [/invoice date|bill date|document date|\bissued\b|rechnungsdatum/i, /^(?!.*\b(due|paid)\b).*\bdate\b|datum|fecha|^data/i, /\bdue\b|date/i],
};
const NOT = /\bpaid\b(?! in)|\bpaid out\b|payments?\b|bezahlt|\bpaye\b|pagado|pagato|\b(tax|vat|gst|discount|rate|qty|quantity|days|aging)\b/i;
// text -> { rows, columns, at: {amount, id, date}, head }
export function table(text) {
  const lines = String(text).replace(/\r\n?/g, '\n').split('\n').filter(l => l.trim()); if (!lines.length) return null;
  let rows = split(lines), wide = Math.max(...rows.map(r => r.length));
  rows = rows.map(r => r.length < wide ? [...r, ...Array(wide - r.length).fill('')] : r);
  const isHead = r => r.every(c => bare(c) === null && !dateParts(c)) && r.some(c => /[^\W\d_]/u.test(c)) && (wide === 1 || r.filter(Boolean).length > 1);
  let head = null; for (let i = 0; i < Math.min(12, rows.length - 1); i++) if (isHead(rows[i]) && (Object.values(HEAD).flat().some(h => rows[i].some(c => h.test(plain(c)))) || !rows.slice(0, i).some(r => r.some(c => bare(c) !== null)) && rows[i].some((c, k) => c && share(rows.slice(i + 1), r => bare(r[k] || '') !== null) >= .7))) { head = rows[i]; rows = rows.slice(i + 1); break }
  if (head) {                                                     // what was sold in one column, credits in another
    const at = x => head.findIndex(c => x.test(plain(c))), d = at(/^(debit|charges?|soll|debe|dare)\b/i), c = at(/^(credits?|haben|haber|avere)\b/i), some = v => { const b = bare(v || ''); return b && /[1-9]/.test(b.t) };
    if (d >= 0 && c >= 0 && rows.some(r => some(r[d])) && rows.some(r => some(r[c])) && !rows.some(r => some(r[d]) && some(r[c]))) {
      head = [...head, `${head[d]} less ${head[c].toLowerCase()}`]; wide++;
      rows = rows.map(r => [...r, some(r[c]) ? (bare(r[c]).minus ? r[c] : '-' + r[c].trim()) : r[d]]);
    }
  }
  const cols = Array.from({ length: wide }, (_, k) => rows.map(r => r[k])), full = cols.map(c => c.filter(Boolean));
  const isDate = full.map(c => share(c, x => dateParts(x) !== null) >= .7), isMoney = full.map((c, k) => !isDate[k] && share(c, x => bare(x) !== null) >= .7);
  const score = (kind, k) => { const h = plain(head && head[k] || ''); if (kind === 'amount' && / less /.test(h)) return 9; const i = HEAD[kind].findIndex(x => x.test(h)); return i < 0 ? 0 : 10 - 3 * i };
  const best = (ks, f) => ks.length ? ks.reduce((a, b) => f(b) > f(a) ? b : a) : -1, places = cols.map((_, k) => k);
  const cents = k => share(full[k], x => /[.,]\d{2}\D*$/.test(x) || /[$€£]/.test(x));
  const steps = k => { const v = full[k].map(x => +String(x).replace(/\D/g, '')); return share(v.slice(1), (x, i) => Math.abs(x - v[i]) < 20 && x !== v[i]) };
  // A balance that runs on from line to line says nothing about one invoice.
  const cent = (r, k) => { const b = bare(r[k] || ''); return b ? (b.minus ? -1 : 1) * +b.t.replace(/\D/g, '') : 0 };
  const running = k => rows.length > 2 && places.some(j => j !== k && isMoney[j] && full[j].length && share(rows.slice(1), (r, i) => cent(r, j) !== 0 && cent(r, k) - cent(rows[i], k) === cent(r, j)) >= .7);
  const empty = k => share(full[k], x => !/[1-9]/.test(x)) > .5, not = k => head && NOT.test(plain(head[k] || ''));
  const amount = best(places.filter(k => isMoney[k]), k => score('amount', k) - (score('id', k) > score('amount', k) ? 12 : 0) + 4 * cents(k) - (cents(k) ? 0 : 3 * steps(k)) - (running(k) ? 30 : 0) - (empty(k) ? 12 : 0) - (not(k) ? 20 : 0) - 6 * (1 - full[k].length / rows.length) + k / 100);
  const date = best(places.filter(k => isDate[k]), k => score('date', k) - k / 100);
  const rest = places.filter(k => k !== amount && !isDate[k] && full[k].length);
  const id = best(rest, k => score('id', k) + 3 * new Set(full[k]).size / Math.max(1, full[k].length) + (share(full[k], x => /\d/.test(x)) > .6 ? 2 : 0) - (isMoney[k] && cents(k) > .5 ? 9 : 0) - k / 100);
  return { rows, head, wide, at: { amount, date, id }, names: places.map(k => head && head[k] || `Column ${k + 1}`), money: places.filter(k => isMoney[k]), dated: places.filter(k => isDate[k]) };
}
const TOTAL = /^\W*(grand |sub)?-?total\b|^\W*(sum|balance due|amount due|summe|zwischensumme|gesamt(summe|betrag)?|endsumme|sous-total|somme|suma|totale|subtotale|totaal|subtotaal|razem)\b/i;
const SIGN = { '$': 'USD', '€': 'EUR', '£': 'GBP', '¥': 'JPY', '₹': 'INR', 'C$': 'CAD', 'CA$': 'CAD', 'A$': 'AUD', 'AU$': 'AUD', 'US$': 'USD', 'NZ$': 'NZD', 'HK$': 'HKD', 'S$': 'SGD' };
const coin = t => { const m = String(t ?? '').match(CURRENCY); if (!m) return ''; const w = m.join('').toUpperCase(); return SIGN[w] || SIGN[m[0]] || m[0].toUpperCase() };
// The invoices themselves, oldest first, and every line that was left out with the reason.
export function invoices(t, paidText, at = t.at, dayFirst, mark) {
  const texts = t.rows.map(r => r[at.amount]), left = [];
  let style = decimalOf(texts), loose = false;
  if (!style) { style = grouped(texts); loose = !!style && !decimalOf([paidText]); if (decimalOf([paidText])) style = decimalOf([paidText]) }
  if (loose && mark) style = mark; style ||= '.';
  const paid = money(paidText, decimalOf([paidText]) || style), got = texts.map(x => money(x, style));
  const places = Math.max(2, ...got.filter(Boolean).map(m => m.part.length), paid ? paid.part.length : 0);
  const when = at.date >= 0 ? dates(t.rows.map(r => r[at.date]), dayFirst) : null;
  let list = t.rows.map((r, i) => ({ line: i, id: at.id >= 0 ? r[at.id] : '', dateText: at.date >= 0 ? r[at.date] : '', time: when ? when.at[i] : null, text: texts[i], amount: got[i] ? units(got[i], places) : null }));
  // Dollars and euros don't add up. The currency of the payment stays, or the one most lines have.
  const coins = t.rows.map((r, i) => coin(texts[i]) || r.map(c => /^[A-Z]{3}$/.test(c) ? coin(c) : '').find(Boolean) || '');
  const kinds = [...new Set(coins.filter(Boolean))], often = k => coins.filter(c => c === k).length, mine = kinds.length < 2 ? '' : kinds.includes(coin(paidText)) ? coin(paidText) : kinds.reduce((a, b) => often(b) > often(a) ? b : a);
  const dateless = i => at.date < 0 || !t.rows[i][at.date];
  const total = (x, i) => TOTAL.test(plain(t.rows[i].filter(Boolean).join(' '))) || t.rows[i].some(c => /^(grand |sub)?-?totals?:?$/i.test(c)) || dateless(i) && t.rows[i].some(c => /[a-z]\W+(sub)?-?totals?:?$/i.test(c));
  list = list.filter((x, i) => {
    if (x.amount === null) { left.push({ ...x, why: x.text ? 'unread' : 'empty' }); return false }
    if (total(x, i)) { left.push({ ...x, why: 'total' }); return false }
    if (mine && coins[i] && coins[i] !== mine) { left.push({ ...x, why: 'currency' }); return false }
    if (x.amount === 0) { left.push({ ...x, why: 'zero' }); return false }
    return true;
  });
  // A line without a name that equals the sum of the lines above it is a total too.
  let since = 0, all = 0, seenNames = 0, up = -1; const marks = left.filter(x => x.why === 'total').map(x => x.line);
  list = list.filter((x, i) => {
    if (marks.some(l => l > up && l < x.line)) since = 0; up = x.line;
    if (seenNames > 1 && i > 1 && !x.id && !x.dateText && (x.amount === since || x.amount === all)) { left.push({ ...x, why: 'total' }); since = 0; return false }
    since += x.amount; all += x.amount; if (x.id || x.dateText) seenNames++; return true;
  });
  const dated = list.filter(x => x.time !== null).length, byDate = when && dated >= list.length * .9 && dated > 0;
  if (byDate) list = list.map((x, i) => [x, i]).sort((a, b) => (a[0].time ?? Infinity) - (b[0].time ?? Infinity) || a[1] - b[1]).map(x => x[0]);
  const seen = new Map(); for (const x of list) if (x.id) seen.set(x.id, (seen.get(x.id) || 0) + 1);
  const kind = (mine ? texts.filter((_, i) => coins[i] === mine) : [...texts, paidText]).join(' ').match(/[$€£¥₹]/);
  return { list, left, paid: paid ? units(paid, places) : null, places, style, byDate, unsure: !!(byDate && when.unsure), dayFirst: when && when.dayFirst, twice: [...seen].filter(x => x[1] > 1).map(x => x[0]), sign: kind ? kind[0] : '', loose, coin: mine };
}
export function show(units, { places, style, sign }) {
  const m = Math.abs(units), s = String(m).padStart(places + 1, '0'), w = s.slice(0, -places), p = s.slice(-places);
  return (units < 0 ? '\u2212' : '') + sign + w.replace(/\B(?=(\d{3})+$)/g, style === '.' ? ',' : '.') + style + p;
}
