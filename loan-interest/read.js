/* (c) 2026 FABROQ LLC. Terms of use: https://loaitayem.github.io/fabroq-free-tools/terms/ */
// Turns pasted lines into a table: what each column is, which comma is a comma, which date is which.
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
export function grouped(texts) {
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
export const plain = t => String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '');
export function dateParts(text) {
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
  // Copied from a PDF: words parted by single spaces. The date stands in front, the amounts at the end, the last one under the last.
  const DATE = /^\s*(\d{1,4}[-/.]\d{1,2}[-/.]\d{2,4}|\d{1,2}[ -][A-Za-z]{3,9}\.?[ -]\d{2,4}|[A-Za-z]{3,9}\.? \d{1,2},? \d{4})(?=\s|$)/, AMOUNT = /\s((?:[-\u2212(]\s?)?[$€£¥₹]?-?(?:\d{1,3}(?:[.,'\u2019]\d{3})+|\d+)[.,]\d{2}\)?-?(?: ?(?:CR|DR))?)\s*$/i;
  const parts = lines.map(l => { const d = []; let m; while (m = DATE.exec(l)) { d.push(m[1]); l = l.slice(m[0].length) } const a = []; l = ' ' + l; while (m = AMOUNT.exec(l)) { a.unshift(m[1]); l = l.slice(0, m.index) } return { d, a, w: l.trim() } });
  const nd = Math.max(...parts.map(p => p.d.length)), na = Math.max(...parts.map(p => p.a.length)), words = parts.some(p => p.w && p.d.length); if (!nd || na < 2) return lines.map(l => [l.trim()]);
  return parts.filter(p => p.d.length).map(p => [...p.d, ...Array(nd - p.d.length).fill(''), ...(words ? [p.w] : []), ...Array(na - p.a.length).fill(''), ...p.a]);
}
const HEAD = /balance|interest|principal|payment|amount|\bdate\b|datum|fecha|zins|saldo|solde|debit|credit/i;
// text -> { rows, head, wide, names, at: { date }, money, dated }
export function table(text) {
  const lines = String(text).replace(/\r\n?/g, '\n').split('\n').filter(l => l.trim()); if (!lines.length) return null;
  let rows = split(lines), wide = Math.max(...rows.map(r => r.length));
  rows = rows.map(r => r.length < wide ? [...r, ...Array(wide - r.length).fill('')] : r);
  const isHead = r => r.every(c => bare(c) === null && !dateParts(c)) && r.some(c => /[^\W\d_]/u.test(c)) && (wide === 1 || r.filter(Boolean).length > 1);
  let head = null; for (let i = 0; i < Math.min(12, rows.length - 1); i++) if (isHead(rows[i]) && (rows[i].some(c => HEAD.test(plain(c))) || !rows.slice(0, i).some(r => r.some(c => bare(c) !== null)) && rows[i].some((c, k) => c && share(rows.slice(i + 1), r => bare(r[k] || '') !== null) >= .7))) { head = rows[i]; rows = rows.slice(i + 1); break }
  const cols = Array.from({ length: wide }, (_, k) => rows.map(r => r[k])), full = cols.map(c => c.filter(Boolean));
  const isDate = full.map(c => share(c, x => dateParts(x) !== null) >= .7), isMoney = full.map((c, k) => !isDate[k] && share(c, x => bare(x) !== null) >= .7);
  const places = cols.map((_, k) => k);
  return { rows, head, wide, at: { date: isDate.indexOf(true) }, names: places.map(k => head && head[k] || `Column ${k + 1}`), money: places.filter(k => isMoney[k]), dated: places.filter(k => isDate[k]) };
}
export const TOTAL = /^\W*(grand |sub)?-?total\b|^\W*(sum|balance due|amount due|summe|zwischensumme|gesamt(summe|betrag)?|endsumme|sous-total|somme|suma|totale|subtotale|totaal|subtotaal|razem)\b/i;
const SIGN = { '$': 'USD', '€': 'EUR', '£': 'GBP', '¥': 'JPY', '₹': 'INR', 'C$': 'CAD', 'CA$': 'CAD', 'A$': 'AUD', 'AU$': 'AUD', 'US$': 'USD', 'NZ$': 'NZD', 'HK$': 'HKD', 'S$': 'SGD' };
export const coin = t => { const m = String(t ?? '').match(CURRENCY); if (!m) return ''; const w = m.join('').toUpperCase(); return SIGN[w] || SIGN[m[0]] || m[0].toUpperCase() };
export function show(units, { places, style, sign }) {
  const m = Math.abs(units), s = String(m).padStart(places + 1, '0'), w = s.slice(0, -places), p = s.slice(-places);
  return (units < 0 ? '\u2212' : '') + sign + w.replace(/\B(?=(\d{3})+$)/g, style === '.' ? ',' : '.') + style + p;
}
