/* (c) 2026 FABROQ LLC. Terms of use: https://loaitayem.github.io/fabroq-free-tools/terms/ */
// Reads an .xlsx in memory and lists what each total left out. No network, no library.
import { inflate } from './inflate.js';
const MAX_PART = 96 * 1024 * 1024, MAX_ALL = 256 * 1024 * 1024, ROWS = 1048576, COLS = 16384;

// ---- the file
const dec = b => new TextDecoder(b[0] === 0xff && b[1] === 0xfe ? 'utf-16le' : b[0] === 0xfe && b[1] === 0xff ? 'utf-16be' : 'utf-8').decode(b);
const plain = s => s.replace(/&(?:#(\d+)|#x([0-9a-f]+)|(amp|lt|gt|quot|apos));/gi, (_, d, h, n) =>
  n ? { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }[n.toLowerCase()] : String.fromCodePoint(Math.min(0x10ffff, d ? +d : parseInt(h, 16))));
const CRC = new Uint32Array(256).map((_, i) => { for (let k = 0; k < 8; k++) i = i & 1 ? 0xedb88320 ^ (i >>> 1) : i >>> 1; return i; });
export function crc32(b) { let c = -1; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; }
function unzip(b) {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength), u16 = o => v.getUint16(o, true), u32 = o => v.getUint32(o, true);
  let e = -1;
  for (let i = b.length - 22; i >= Math.max(0, b.length - 65557); i--) if (u32(i) === 0x06054b50) { e = i; break; }
  if (e < 0) return null;
  const parts = new Map(), n = u16(e + 10); let o = u32(e + 16);
  for (let i = 0; i < n && o + 46 <= b.length && u32(o) === 0x02014b50; i++) {
    const nl = u16(o + 28), at = u32(o + 42), name = new TextDecoder().decode(b.subarray(o + 46, o + 46 + nl)).replace(/\\/g, '/').replace(/^\/+/, '');
    if (at + 30 <= b.length && u32(at) === 0x04034b50) {
      const from = at + 30 + u16(at + 26) + u16(at + 28);
      parts.set(name.toLowerCase(), { method: u16(o + 10), body: b.subarray(from, from + u32(o + 20)), size: u32(o + 24), crc: u32(o + 16), secret: (u16(o + 8) & 1) === 1 });
    }
    o += 46 + nl + u16(o + 30) + u16(o + 32);
  }
  let room = MAX_ALL;
  return {
    has: p => parts.has(p.toLowerCase()),
    text(p) {
      const x = parts.get(p.toLowerCase());
      if (!x || x.secret) return null;
      let d = x.body;
      if (x.method === 8) { const r = inflate(x.body, Math.min(MAX_PART, room), true); d = r.data; if (d.length < x.size) throw new Error('part cut short'); }
      else if (x.method !== 0) return null;
      if (crc32(d) !== x.crc) throw new Error('damaged part');
      room -= d.length;
      return dec(d);
    },
  };
}
const attr = (s, k) => { const m = new RegExp(`(?:^|\\s)(?:[\\w.-]+:)?${k}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`).exec(s); return m ? plain(m[1] ?? m[2]) : null; };
const tag = (n, flags = 'g') => new RegExp(`<(?:[\\w.-]+:)?${n}(?=[\\s/>])((?:[^>"']|"[^"]*"|'[^']*')*?)(?:/>|>([\\s\\S]*?)</(?:[\\w.-]+:)?${n}\\s*>)`, flags);
const opens = n => new RegExp(`<(?:[\\w.-]+:)?${n}(?=[\\s/>])((?:[^>"']|"[^"]*"|'[^']*')*?)/?>`, 'g');
const texts = s => { let r = ''; for (const m of s.replace(tag('rPh'), '').matchAll(tag('t'))) r += plain(m[2] || ''); return r; };
function rels(zip, part) {
  const i = part.lastIndexOf('/'), dir = part.slice(0, i + 1), t = zip.text(`${dir}_rels/${part.slice(i + 1)}.rels`) || '', out = new Map();
  for (const m of t.matchAll(opens('Relationship'))) {
    const to = attr(m[1], 'Target') || '', path = [];
    for (const s of (to.startsWith('/') ? to : dir + to).split('/')) if (s === '..') path.pop(); else if (s && s !== '.') path.push(s);
    out.set(attr(m[1], 'Id'), { type: (attr(m[1], 'Type') || '').split('/').pop(), path: path.join('/') });
  }
  return out;
}

// ---- cells
export const colName = c => { let s = ''; for (c++; c; c = (c - 1) / 26 | 0) s = String.fromCharCode(65 + (c - 1) % 26) + s; return s; };
const colNo = s => { let n = 0; for (const ch of s.toUpperCase()) n = n * 26 + ch.charCodeAt(0) - 64; return n - 1; };
export const at = (r, c) => colName(c) + (r + 1);
const key = (r, c) => r * COLS + c;
export const rangeName = g => g.r1 === g.r2 && g.c1 === g.c2 ? at(g.r1, g.c1) : g.all ? `${colName(g.c1)}:${colName(g.c2)}` : `${at(g.r1, g.c1)}:${at(g.r2, g.c2)}`;

function outside(f, fn) { // apply fn to the parts of a formula that are not "text" or 'Sheet name'
  return f.replace(/"(?:[^"]|"")*"|'(?:[^']|'')*'|[^"']+/g, p => p[0] === '"' || p[0] === "'" ? p : fn(p));
}
function shift(f, dr, dc) {
  const C = (d, c) => d ? d + c : colName(colNo(c) + dc), R = (d, r) => d ? d + r : String(+r + dr);
  return outside(f, p => p.replace(/(?<![\w.$])(\$?)([A-Z]{1,3})(\$?)(\d{1,7})(?![\w(!.])|(?<![\w.$])(\$?)([A-Z]{1,3}):(\$?)([A-Z]{1,3})(?![\w(!.])/g,
    (_, a, c, b, r, a1, c1, a2, c2) => c ? C(a, c) + R(b, r) : `${C(a1, c1)}:${C(a2, c2)}`));
}

function isDate(fmt) { return /[dmyhs]/i.test(fmt.replace(/"[^"]*"|\\.|\[[^\]]*\]|_./g, '').split(';')[0].replace(/general|standard/i, '')); }
function styles(zip, path) {
  const t = path && zip.text(path), kinds = [];
  if (!t) return kinds;
  const own = new Map();
  for (const m of t.matchAll(opens('numFmt'))) own.set(attr(m[1], 'numFmtId'), attr(m[1], 'formatCode') || '');
  const xfs = tag('cellXfs', '').exec(t);
  if (xfs) for (const m of (xfs[2] || '').matchAll(opens('xf'))) {
    const id = attr(m[1], 'numFmtId') || '0', n = +id, f = own.get(id);
    kinds.push(f !== undefined ? (isDate(f) ? 'date' : /%/.test(f) ? 'percent' : /[$€£¥₹₽₺₪₩]|[#0],[#0]|0\.0/.test(f) ? 'money' : '') : (n >= 14 && n <= 22) || (n >= 27 && n <= 36) || (n >= 45 && n <= 47) || (n >= 50 && n <= 58) ? 'date' : n === 9 || n === 10 ? 'percent' : (n >= 2 && n <= 8) || (n >= 37 && n <= 44) ? 'money' : '');
  }
  return kinds;
}

function readSheet(t, strings, kinds) {
  const cells = new Map(), hidden = new Set(), shared = new Map();
  let row = -1, maxR = -1, maxC = -1, col = -1;
  const body = /<(?:[\w.-]+:)?sheetData(?=[\s>])[^>]*>/.exec(t), from = body ? body.index + body[0].length : t.length;
  const end = t.slice(from).search(/<\/(?:[\w.-]+:)?sheetData\s*>/), data = t.slice(from, end < 0 ? t.length : from + end), rest = body ? t.slice(0, body.index) + (end < 0 ? '' : t.slice(from + end)) : t;
  const re = /<(?:[\w.-]+:)?(row|c)(?=[\s/>])((?:[^>"']|"[^"]*"|'[^']*')*?)(\/?)>/g;
  const close = /<\/(?:[\w.-]+:)?c\s*>/g;
  for (let m; (m = re.exec(data));) {
    if (m[1] === 'row') {
      const r = attr(m[2], 'r'); row = r ? +r - 1 : row + 1; col = -1;
      if (/^(1|true)$/.test(attr(m[2], 'hidden') || '')) hidden.add(row);
      continue;
    }
    const ref = /^([A-Z]+)(\d+)$/i.exec(attr(m[2], 'r') || '');
    if (ref) { col = colNo(ref[1]); row = +ref[2] - 1; } else col++;
    if (m[3]) continue;
    close.lastIndex = re.lastIndex;
    const z = close.exec(data); if (!z) break;
    const inner = data.slice(re.lastIndex, z.index); re.lastIndex = close.lastIndex;
    const type = attr(m[2], 't') || 'n', fm = tag('f', '').exec(inner), vm = tag('v', '').exec(inner);
    let v = vm ? plain(vm[2] || '') : null, kind = 'n', f = null;
    if (type === 's') { v = v === null ? '' : strings[+v] ?? ''; kind = 's'; }
    else if (type === 'inlineStr') { const is = tag('is', '').exec(inner); v = is ? texts(is[2] || '') : ''; kind = 's'; }
    else if (type === 'str') { v = v ?? ''; kind = 's'; }
    else if (type === 'b') kind = 'b';
    else if (type === 'e') kind = 'e';
    else if (type === 'd') kind = 'd';
    else v = v === null || v.trim() === '' ? null : +v;
    if (fm) {
      f = plain(fm[2] || '');
      if (attr(fm[1], 't') === 'shared') {
        const si = attr(fm[1], 'si');
        if (f) shared.set(si, { f, row, col });
        else {
          const master = shared.get(si);
          if (!master) throw Error('Missing shared formula');
          f = shift(master.f, row - master.row, col - master.col);
        }
      }
      f = f.replace(/^\s*=/, '').trim();
    }
    if (v === null && f === null) continue;
    cells.set(key(row, col), { r: row, c: col, k: kind, v, f, fmt: kinds[+(attr(m[2], 's') || 0)] || '' });
    if (row > maxR) maxR = row; if (col > maxC) maxC = col;
  }
  return { cells, hidden, maxR, maxC, filtered: /<(?:[\w.-]+:)?filterColumn[\s>]/.test(rest), rest };
}

// ---- amounts typed as text
const CUR = /^(?:(?:US|CA|AU|NZ|HK|[ACSR])?\$|[€£¥₹₽₺₪₩]|(?:kr\.?|zł|Kč|Rs\.?|USD|EUR|GBP|CHF|CAD|AUD|JOD|AED|SAR|JPY|INR|SEK|NOK|DKK|PLN|BRL|MXN)(?=[\s\d.,(-]))\s*|\s*(?:[$€£¥₹₽₺₪₩]|(?<=[\s\d.,)])(?:kr\.?|zł|Kč|USD|EUR|GBP|CHF|CAD|AUD|JOD|AED|SAR|JPY|INR|SEK|NOK|DKK|PLN|BRL|MXN))$/gi;
/** A number, an object {either:[a,b]} when the text can be read two ways, or null when it is no amount. */
export function amount(text) {
  let s = String(text).replace(/[\u00a0\u2007\u202f\u2009]/g, ' ').replace(/[\u200b\u200e\u200f\ufeff]/g, '').replace(/[\u2212\u2013]/g, '-').replace(/[٠-٩]/g, d => d.charCodeAt(0) - 0x660).trim(), sign = 1;
  if (!s || s.length > 32 || !/\d/.test(s)) return null;
  for (let i = 0; i < 3; i++) {
    s = s.replace(CUR, '').trim();
    if (/^\(.*\)$/.test(s)) { sign = -sign; s = s.slice(1, -1).trim(); }
    else if (/^-/.test(s)) { sign = -sign; s = s.slice(1).trim(); }
    else if (/-$/.test(s)) { sign = -sign; s = s.slice(0, -1).trim(); }
    else if (/^\+/.test(s)) s = s.slice(1).trim();
  }
  const n = x => sign * +x;
  if (/^0\d/.test(s)) return null; // a code, not an amount
  if (/^\d+$/.test(s)) return s.length > 15 ? null : n(s);
  if (/^\d{1,3}\.\d{3}$/.test(s)) return { either: [n(s.replace('.', '')), n(s)] };
  if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) return n(s.replace(/,/g, ''));
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) return n(s.replace(/\./g, '').replace(',', '.'));
  if (/^\d{1,3}([ '’]\d{3})+([.,]\d+)?$/.test(s)) return n(s.replace(/[ '’]/g, '').replace(',', '.'));
  if (/^\d*\.\d+$/.test(s) || /^\d+\.$/.test(s)) return n(s);
  if (/^\d*,\d+$/.test(s)) return n(s.replace(',', '.'));
  return null;
}

// ---- formulas
const FN = new Set(['SUM', 'AVERAGE', 'SUBTOTAL', 'SUMIF', 'SUMIFS']);
function calls(f) { // every SUM(...), AVERAGE(...), SUBTOTAL(...) with its arguments
  const out = [], stack = [];
  for (let i = 0; i < f.length; i++) {
    const ch = f[i];
    if (ch === '"' || ch === "'") { for (i++; i < f.length; i++) if (f[i] === ch) { if (f[i + 1] === ch) i++; else break; } }
    else if (ch === '[') { let d = 1; while (d && ++i < f.length) { if (f[i] === "'") i++; else if (f[i] === '[') d++; else if (f[i] === ']') d--; } }
    else if (ch === '(' || ch === '{') {
      const name = ch === '(' ? (/([A-Za-z_][\w.]*)$/.exec(f.slice(Math.max(0, i - 60), i)) || ['', ''])[1].toUpperCase() : '';
      stack.push({ name, start: i - name.length, from: i + 1, args: [] });
    } else if (ch === ',' && stack.length) { const s = stack[stack.length - 1]; s.args.push(f.slice(s.from, i).trim()); s.from = i + 1; }
    else if ((ch === ')' || ch === '}') && stack.length) {
      const s = stack.pop(); s.args.push(f.slice(s.from, i).trim()); s.end = i + 1;
      if (FN.has(s.name)) out.push(s);
    }
  }
  return out;
}
const REF = /^(?:(?:'((?:[^']|'')+)'|([\p{L}_][\p{L}\w.]*))!)?(?:\$?([A-Z]{1,3})\$?(\d{1,7})(?::\$?([A-Z]{1,3})\$?(\d{1,7}))?|\$?([A-Z]{1,3}):\$?([A-Z]{1,3}))$/iu;
function resolve(book, sheet, text, depth = 0) {
  const m = REF.exec(text);
  if (m) {
    const name = m[1] ? m[1].replace(/''/g, "'") : m[2], s = name ? book.byName.get(name.toLowerCase()) : sheet;
    if (!s) return null;
    if (m[7]) { const a = colNo(m[7]), b = colNo(m[8]); return { s, r1: 0, r2: ROWS - 1, c1: Math.min(a, b), c2: Math.max(a, b), all: true }; }
    const c = colNo(m[3]), r = +m[4] - 1, c2 = m[5] ? colNo(m[5]) : c, r2 = m[6] ? +m[6] - 1 : r;
    if (Math.max(r, r2) >= ROWS || r < 0 || r2 < 0 || Math.max(c, c2) >= COLS) return null;
    return { s, r1: Math.min(r, r2), r2: Math.max(r, r2), c1: Math.min(c, c2), c2: Math.max(c, c2), all: false };
  }
  if (depth < 3 && /^[\p{L}_\\][\p{L}\w.\\]*$/u.test(text)) {
    const n = text.toLowerCase(), d = book.names.get(`${sheet.no}|${n}`) ?? book.names.get(`|${n}`);
    if (d) return resolve(book, sheet, d, depth + 1);
    const tb = book.tables.get(n);
    if (tb) return { s: tb.s, r1: tb.r1, r2: tb.r2, c1: tb.c1, c2: tb.c1 + tb.cols.length - 1, all: false, table: true };
  }
  const tm = /^([\p{L}_\\][\p{L}\w.\\]*)\[(?:\[#Data\],)?\[?([^\[\]#@]+)\]?\]$/u.exec(text);
  if (tm) {
    const tb = book.tables.get(tm[1].toLowerCase()), c = tb ? tb.cols.indexOf(tm[2].replace(/'(.)/g, '$1').toLowerCase()) : -1;
    if (c >= 0) return { s: tb.s, r1: tb.r1, r2: tb.r2, c1: tb.c1 + c, c2: tb.c1 + c, all: false, table: true };
  }
  return null;
}
function refsIn(book, sheet, f) { // the plain references of a formula, for "is this cell used elsewhere in it"
  const out = [];
  for (const m of f.replace(/"(?:[^"]|"")*"/g, '""').matchAll(/(?:(?:'(?:[^']|'')+'|[\p{L}_][\p{L}\w.]*)!)?(?<![\w.])\$?[A-Z]{1,3}\$?\d{1,7}(?::\$?[A-Z]{1,3}\$?\d{1,7})?(?![\w(!.])|(?<![\w.$])\$?[A-Z]{1,3}:\$?[A-Z]{1,3}(?![\w(!.])/giu)) { const g = resolve(book, sheet, m[0]); if (g) out.push(g); }
  return out;
}
const inside = (g, s, r, c) => g.s === s && r >= g.r1 && r <= g.r2 && c >= g.c1 && c <= g.c2;
const meets = (a, b) => a.s === b.s && a.r1 <= b.r2 && b.r1 <= a.r2 && a.c1 <= b.c2 && b.c1 <= a.c2;
function* walk(g) {
  const s = g.s, r2 = Math.min(g.r2, s.maxR), c2 = Math.min(g.c2, s.maxC);
  if ((r2 - g.r1 + 1) * (c2 - g.c1 + 1) > s.cells.size * 2) { for (const x of s.sorted ??= [...s.cells.values()].sort((a, b) => a.r - b.r || a.c - b.c)) if (inside(g, s, x.r, x.c)) yield x; return; }
  for (let r = g.r1; r <= r2; r++) for (let c = g.c1; c <= c2; c++) { const x = s.cells.get(key(r, c)); if (x) yield x; }
}
const yearText = s => /^\s*\d{4}\s*$/.test(s);
const yearLike = v => Number.isInteger(v) && v >= 1900 && v <= 2100;
const TOTAL = /^\s*(?:grand |sub-?|gross )?(?:total|totals|subtotal|sum|summe|gesamt\w*|zwischensumme|suma|total general|totale|somme|totaal|итого|المجموع|الإجمالي|اجمالي)(?![\p{L}])|^\s*(?!net |less |minus )[\p{L}'’]+(?: [\p{L}'’]+)? total\s*:?\s*$/iu;

const MONTHS = /^(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec|january|february|march|april|june|july|august|september|october|november|december)\b/i, WEEK = /^(?:mon|tue|tues|wed|thu|thur|thurs|fri|sat|sun)(?:day|sday|nesday|rsday|urday)?\b/i;
function series(s, r, c) { // what kind of heading stands over a column, or '' when it is not one of a series
  for (let i = r - 1; i >= 0 && i >= r - 5000; i--) {
    const x = s.cells.get(key(i, c)); if (!x) continue;
    if (x.fmt === 'date' || x.k === 'd') return 'date';
    if (x.k === 's' && x.v.trim()) { const v = x.v.trim(); return MONTHS.test(v) ? 'month' : WEEK.test(v) ? 'weekday' : /\d/.test(v) ? v.toLowerCase().replace(/\d+/g, '#') : ''; }
    if (x.k === 'n' && x.fmt !== 'money' && yearLike(x.v)) return 'year';
  }
  return '';
}

export function checkTotals(bytes) {
  if (bytes.length > 8 && [0xd0, 0xcf, 0x11, 0xe0].every((x, i) => bytes[i] === x)) return { ok: false, why: 'This is an old .xls file, or a workbook with a password. Save it as .xlsx without a password and try again.' };
  let zip = null; try { zip = unzip(bytes); } catch { /* not a zip */ }
  if (!zip || !zip.has('[Content_Types].xml')) return { ok: false, why: 'This is not an Excel workbook (.xlsx or .xlsm).' };
  let main = 'xl/workbook.xml';
  for (const m of (zip.text('_rels/.rels') || '').matchAll(opens('Relationship'))) if (/officeDocument$/.test(attr(m[1], 'Type') || '')) main = (attr(m[1], 'Target') || main).replace(/^\/+/, '');
  const wb = zip.text(main);
  if (!wb) return { ok: false, why: 'This workbook is in a form this page cannot read (perhaps .xlsb). Save it as .xlsx and try again.' };
  const rel = rels(zip, main), byType = t => [...rel.values()].find(x => x.type === t)?.path;
  const strings = [];
  const sst = byType('sharedStrings'); if (sst) for (const m of (zip.text(sst) || '').matchAll(tag('si'))) strings.push(texts(m[2] || ''));
  const kinds = styles(zip, byType('styles'));
  const book = { sheets: [], byName: new Map(), names: new Map(), tables: new Map() };
  for (const m of wb.matchAll(opens('sheet'))) {
    const x = rel.get(attr(m[1], 'id')), no = book.sheets.length, name = attr(m[1], 'name') || '';
    const t = x && x.type === 'worksheet' ? zip.text(x.path) : null;
    const s = { no, name, hiddenSheet: !!attr(m[1], 'state') && attr(m[1], 'state') !== 'visible', ...(t ? readSheet(t, strings, kinds) : { cells: new Map(), hidden: new Set(), maxR: -1, maxC: -1, rest: '' }) };
    book.sheets.push(s); book.byName.set(name.toLowerCase(), s);
    const tables = [...s.rest.matchAll(opens('tablePart'))];
    const links = tables.length && rels(zip, x.path);
    for (const part of tables) {
      const r = links.get(attr(part[1], 'id'));
      if (r?.type !== 'table') throw Error('Missing table');
      const tt = zip.text(r.path) || '', o = opens('table').exec(tt);
      const g = o && resolve(book, s, attr(o[1], 'ref') || '');
      if (!g) throw Error('Incomplete table');
      s.filtered ||= opens('filterColumn').test(tt);
      const head = attr(o[1], 'headerRowCount') === '0' ? 0 : 1, foot = +(attr(o[1], 'totalsRowCount') || 0);
      book.tables.set((attr(o[1], 'displayName') || attr(o[1], 'name') || '').toLowerCase(), { s, r1: g.r1 + head, r2: g.r2 - foot, c1: g.c1, cols: [...tt.matchAll(opens('tableColumn'))].map(c => (attr(c[1], 'name') || '').toLowerCase()) });
    }
    delete s.rest;
  }
  for (const m of wb.matchAll(tag('definedName'))) { const l = attr(m[1], 'localSheetId'); book.names.set(`${l ?? ''}|${(attr(m[1], 'name') || '').toLowerCase()}`, plain(m[2] || '').trim()); }

  // every total of the workbook
  const totals = [], conditional = [], boundaries = []; const skipped = new Set(); let noResult = 0;
  for (const s of book.sheets) for (const x of s.cells.values()) {
    if (!x.f) continue;
    const once = new Set();
    for (const c of calls(x.f)) {
      const words = x.f.slice(c.start, c.end).replace(/\$/g, '').toUpperCase(); if (once.has(words)) continue; once.add(words);
      let fn = c.name, args = c.args, mode = 0;
      if (fn === 'SUMIF' || fn === 'SUMIFS') { conditional.push(`${s.name}!${at(x.r, x.c)}`); continue; }
      if (fn === 'SUBTOTAL') { mode = +args[0]; args = args.slice(1); if (mode === 9 || mode === 109) fn = 'SUM'; else if (mode === 1 || mode === 101) fn = 'AVERAGE'; else continue; }
      const given = args.filter(a => a !== ''), plainNumbers = given.filter(a => /^-?\d+(\.\d+)?$/.test(a)), raw = given.filter(a => !plainNumbers.includes(a)), ranges = raw.map(a => resolve(book, s, a));
      if (!ranges.length) continue;
      if (ranges.some(g => !g)) { skipped.add(`${s.name}!${at(x.r, x.c)}`); continue; }
      if (ranges.every(g => g.r1 === g.r2 && g.c1 === g.c2) && ranges.length < 2) continue;
      const whole = c.start === 0 && c.end === x.f.length;
      const t = { s, x, fn, mode, ranges, raw, extra: plainNumbers.map(Number), whole, text: x.f.slice(c.start, c.end), args: c.args, halved: /^\s*(?:\/\s*2(?![\d.])|\*\s*(?:0?\.50*(?!\d)|\(?\s*1\s*\/\s*2(?!\d)))/.test(x.f.slice(c.end)) || /(?<![\d.])(?:0?\.50*|1\s*\/\s*2)\s*\)?\s*\*\s*$/.test(x.f.slice(0, c.start)) };
      totals.push(t); (x.totals ||= []).push(t);
    }
  }
  const spans = new Map(); // ranges that run down a column, by sheet: a neighbour with its own total was left out on purpose
  for (const t of totals) for (const g of t.ranges) if (g.r2 > g.r1) { if (!spans.has(g.s)) spans.set(g.s, []); spans.get(g.s).push(g); }

  const findings = [];
  const label = (s, r, c) => { for (let i = c - 1; i >= Math.max(0, c - 12); i--) { const x = s.cells.get(key(r, i)); if (x && x.k === 's' && x.v.trim() && amount(x.v) === null) return x.v.trim().slice(0, 80); } return ''; };
  const heading = (s, r, c) => { for (let i = r - 1; i >= 0 && i >= r - 5000; i--) { const x = s.cells.get(key(i, c)); if (x && x.k === 's' && x.v.trim() && amount(x.v) === null) return x.v.trim().slice(0, 80); } return ''; };
  let users = null; // which formulas name a single cell
  const named = (s, r, c) => {
    if (!users) { users = new Map(); let left = 400000; for (const q of book.sheets) for (const y of q.cells.values()) if (y.f && y.f.length < 400 && left-- > 0) for (const g of refsIn(book, q, y.f)) if (g.r1 === g.r2 && g.c1 === g.c2) { const k = `${g.s.no}|${key(g.r1, g.c1)}`; if (!users.has(k)) users.set(k, []); users.get(k).push({ s: q, y }); } }
    return users.get(`${s.no}|${key(r, c)}`) || [];
  };
  let late = 0, work = 4e7; // cells this page will look at before it says "I did not follow the rest"
  for (const t of totals) {
    work -= t.ranges.reduce((a, g) => a + Math.min(g.s.cells.size * 2, Math.max(0, Math.min(g.r2, g.s.maxR) - g.r1 + 1) * Math.max(0, Math.min(g.c2, g.s.maxC) - g.c1 + 1)), 0);
    if (work < 0) { skipped.add(`${t.s.name}!${at(t.x.r, t.x.c)}`); late++; continue; }
    const { s, x, ranges } = t, used = refsIn(book, s, x.f.replaceAll(t.text, ' '));
    const counted = [], asText = [], unclear = [], words = [], twice = [], errors = [], unseen = []; let unknown = 0, sum = 0, n = 0, uncertain = false;
    for (const g of ranges) for (const y of walk(g)) {
      if (y === x) continue;
      const hid = g.s.hidden.has(y.r);
      // SUBTOTAL 1 and 9 include manually hidden rows. The hidden flag alone
      // cannot distinguish those from filtered rows, including table filters.
      if (hid && g.s.filtered && (t.mode === 1 || t.mode === 9)) uncertain = true;
      if (t.mode && hid && (t.mode > 100 || g.s.filtered)) continue;
      if (t.mode && y.totals?.some(q => q.mode)) continue; // SUBTOTAL skips other SUBTOTALs
      if (y.k === 'e') { errors.push(y); continue; }
      if (y.k === 'n') {
        if (y.v === null) { unknown++; continue; }
        sum += y.v; n++; counted.push(y); if (hid && y.v) unseen.push(y);
        if (t.fn === 'SUM' && !t.halved && !used.some(u => inside(u, g.s, y.r, y.c)) && y.totals?.some(q => q.fn === 'SUM' && q.whole && q.ranges.every(h => ranges.some(k => k.s === h.s && h.r1 >= k.r1 && Math.min(h.r2, h.s.maxR) <= k.r2 && h.c1 >= k.c1 && h.c2 <= k.c2)) && q.ranges.some(h => !inside(h, g.s, y.r, y.c)))) twice.push(y);
      } else if (y.k === 's' && y.v.trim()) {
        const a = amount(y.v);
        if (a === null) { if (y.r > g.r1 && (y.c > g.c1 || g.c1 === g.c2) || (g.r1 === g.r2 && y.c > g.c1)) words.push(y); }
        else if (yearText(y.v) && yearLike(a) && y.r === g.r1) continue;
        else if (typeof a === 'object') unclear.push({ cell: y, either: a.either });
        else asText.push({ cell: y, value: a });
      }
    }
    if (uncertain) { skipped.add(s.name+'!'+at(x.r,x.c)); late++; continue; }
    for (const e of t.extra) { sum += e; n++; }
    // rows or columns right beside the range
    const beside = [], long = ranges.filter(g => g.r2 > g.r1 || g.c2 > g.c1);
    let grown = null;
    // a running total or a rolling average ends on its own row: the next rows are not its business
    const running = long.length === 1 && long[0].s === s && long[0].r2 > long[0].r1 && (x.c < long[0].c1 || x.c > long[0].c2) && (x.r === long[0].r1 || x.r === long[0].r2) && [-1, 1].some(d => s.cells.get(key(x.r + d, x.c))?.totals?.some(q => q.fn === t.fn && q.ranges.length === 1 && meets(q.ranges[0], long[0]) && (q.ranges[0].r1 !== long[0].r1 || q.ranges[0].r2 !== long[0].r2)));
    // several pieces of one column above the total: only the row after the last piece is looked at
    const last = ranges.length > 1 && ranges.every(g => g.s === s && g.c1 === x.c && g.c2 === x.c && !g.all && !g.table && g.r2 < x.r) ? ranges.reduce((a, g) => g.r2 > a.r2 ? g : a) : null;
    // Two vertical SUM ranges can skip or repeat a line at their boundary.
    // Show the fact, since an exclusion may be deliberate.
    if (last && t.whole && t.fn === 'SUM' && !t.mode && ranges.length === 2) {
      const [a,b] = [...ranges].sort((u,v)=>u.r1-v.r1);
      const repeated = b.r1 <= a.r2;
      if (repeated || b.r1 === a.r2 + 2) {
        const first = repeated ? b.r1 : a.r2 + 1, end = repeated ? Math.min(a.r2,b.r2) : first;
        for (const y of walk({...a,r1:first,r2:end})) {
          if (y.k !== 'n' || !y.v || y.totals || y.fmt === 'date' || y.fmt === 'percent') continue;
          boundaries.push({sheet:s.name,cell:at(x.r,x.c),formula:x.f,repeated,
            overlap:end>first ? at(first,x.c)+':'+at(end,x.c) : null,
            ref:at(y.r,y.c),value:y.v,label:label(s,y.r,y.c)});
          break;
        }
      }
    }
    const main = last ? (last.r2 > last.r1 ? last : null) : long.length === 1 && ranges.length === 1 && !long[0].all && !long[0].table && !running ? long[0] : null;
    const percent = counted.length > 0 && counted.every(y => y.fmt === 'percent');
    if (main) {
      const g = main, down = g.r2 > g.r1, S = g.s, unseenLine = i => down && t.mode && S.hidden.has(i) && (t.mode > 100 || S.filtered);
      const value = y => {
        if (!y || y === x) return null;
        if (y.k === 'n') return y.v === null || y.fmt === 'date' || (y.fmt === 'percent') !== percent ? null : y.v;
        if (y.k === 's') { const a = amount(y.v); return typeof a === 'number' ? a : null; }
        return null;
      };
      const meant = y => used.some(u => inside(u, S, y.r, y.c))
        || (y.f && (y.totals || refsIn(book, S, y.f).some(u => u.s === S && (down ? u.c1 <= g.c2 && u.c2 >= g.c1 : u.r1 <= g.r2 && u.r2 >= g.r1) || inside(u, s, x.r, x.c))))
        || (down && !y.f && /\btotals?\b/i.test(label(S, y.r, y.c))) // a total somebody typed is not one more amount
        || (down && /^(?:(?:approved|planned|annual|monthly|original)\s+)?budget\s*:?$/i.test(label(S,y.r,y.c)) && /\bactuals?\b/i.test(label(s,x.r,x.c)))
        || named(S, y.r, y.c).some(a => (down ? a.y.r !== y.r : a.y.c !== y.c) && named(s, x.r, x.c).some(b => b.y === a.y)) // one formula uses both, such as budget minus total
        || (spans.get(S) || []).some(h => down && inside(h, S, y.r, y.c) && !meets(h, g));
      // the neighbour must be the same sort of cell: a typed amount beside typed amounts, or the same formula carried on
      const shape = y => y.f ? shift(y.f, down ? g.r2 + 1 - y.r : 0, down ? 0 : g.c2 + 1 - y.c) : '';
      const alike = (y, later) => {
        const same = counted.filter(z => (down ? z.c === y.c : z.r === y.r));
        if (!same.length) return !y.f;
        return same.some(z => shape(z) === shape(y)) || (down && !y.f && (later || !same.slice(0, 60).some(z => z.f && refsIn(book, S, z.f).some(u => inside(u, S, y.r, y.c)))));
      };
      const line = i => { const a = []; for (let j = down ? g.c1 : g.r1; j <= (down ? g.c2 : g.r2); j++) { const y = S.cells.get(down ? key(i, j) : key(j, i)); if (y && !(y.k === 's' && !y.v.trim())) a.push(y); } return a; };
      const scan = (from, step, stop, over) => {
        const got = [];
        for (let i = from; i !== stop; i += step) {
          if (unseenLine(i)) continue;
          const a = line(i);
          if (!a.length) { if (over) continue; break; }
          if (a.some(y => y === x || value(y) === null || meant(y) || !alike(y, step > 0))) break;
          got.push(a);
        }
        return got;
      };
      const sameLine = s === S && (down ? x.c >= g.c1 && x.c <= g.c2 : x.r === g.r1);
      let after = [], before = [];
      if (down) {
        after = sameLine && x.r > g.r2 ? scan(g.r2 + 1, 1, x.r, true) : scan(g.r2 + 1, 1, S.maxR + 1, false);
        if (!last) before = scan(g.r1 - 1, -1, -1, false);
        const first = before[before.length - 1], year = y => { // a heading such as 2025, not an amount of 2,025
          if (y.f || y.fmt === 'money' || !(y.k === 's' ? yearText(y.v) : yearLike(y.v))) return false;
          const up = S.cells.get(key(y.r - 1, y.c)); if (!up || up.k !== 's') return true;
          return [-1, 1].some(d => { const z = S.cells.get(key(y.r, y.c + d)); return z && z.k === 'n' && Math.abs(z.v - value(y)) === 1; });
        };
        if (first && first.every(year)) before.pop();
      } else if (sameLine) { // across: outside the total the headings must belong to one series, so an article number is not an amount
        const kind = series(S, g.r1, g.c1), next = list => { const ok = []; for (const a of list) { if (!kind || series(S, g.r1, a[0].c) !== kind) break; ok.push(a); } return ok; };
        if (x.c > g.c2) { after = scan(g.c2 + 1, 1, x.c, false); before = next(scan(g.c1 - 1, -1, -1, false)); }
        else if (x.c < g.c1) { after = next(scan(g.c2 + 1, 1, S.maxC + 1, false)); before = next(scan(g.c1 - 1, -1, x.c, false)); }
      }
      const empty = a => a.every(y => !value(y) && (t.fn === 'SUM' || y.f)); // a nought changes an average
      if (before.every(empty)) before = [];
      while (after.length && empty(after[after.length - 1])) after.pop();
      for (const y of [...before.flat(), ...after.flat()]) beside.push({ cell: y, value: value(y) });
      if (beside.length) {
        grown = { ...g };
        for (const { cell: y } of beside) { if (down) { grown.r1 = Math.min(grown.r1, y.r); grown.r2 = Math.max(grown.r2, y.r); } else { grown.c1 = Math.min(grown.c1, y.c); grown.c2 = Math.max(grown.c2, y.c); } }
      }
    }
    if (unknown || errors.length) { skipped.add(s.name+'!'+at(x.r,x.c)); late++; }
    if (t.whole && x.k !== 'e' && x.v === null) noResult++;
    const right = t.fn === 'AVERAGE' ? (n ? sum / n : null) : sum;
    const near = (a, b) => Math.abs(a - b) <= Math.max(0.005, Math.abs(a) * 1e-9);
    const shown = x.k === 'n' && x.v !== null && (t.whole || (right && !unknown && !errors.length && near(x.v, right))) ? x.v : null; // IF(SUM(…)>0,SUM(…),"") still shows the sum
    const old = t.whole && shown !== null && !unknown && !errors.length && right !== null && !near(shown, right);
    const twiceSum = twice.reduce((a, y) => a + y.v, 0);
    const missed = [...asText, ...beside], add = missed.reduce((a, m) => a + m.value, 0);
    const would = errors.length || unknown ? null : t.fn === 'AVERAGE' ? (n + missed.length ? (sum + add) / (n + missed.length) : null) : sum + add - twiceSum;
    const kinds = [];
    if (errors.length && (x.k === 'e' || !t.whole)) kinds.push('error');
    if (asText.length || unclear.length) kinds.push('text');
    if (beside.length) kinds.push('short');
    if (twice.length && twiceSum) kinds.push('twice');
    if (old) kinds.push('old');
    if (!kinds.length && !unseen.length && !words.length) continue;
    work -= counted.length * 4;
    findings.push({
      sheet: s.name, cell: at(x.r, x.c), r: x.r, c: x.c, label: label(s, x.r, x.c) || heading(s, x.r, x.c), head: label(s, x.r, x.c) ? heading(s, x.r, x.c) : '', formula: '=' + x.f, part: t.whole ? null : t.text, fn: t.fn, kinds,
      shown, now: errors.length || unknown ? null : right, would, add, twiceSum,
      range: ranges.map(g => (g.s === s ? '' : g.s.name + '!') + rangeName(g)).join(', '), other: ranges[0].s === s ? '' : ranges[0].s.name,
      asText: asText.map(m => ({ cell: at(m.cell.r, m.cell.c), text: m.cell.v, value: m.value })),
      unclear: unclear.map(m => ({ cell: at(m.cell.r, m.cell.c), text: m.cell.v, either: m.either })),
      beside: beside.map(m => ({ cell: at(m.cell.r, m.cell.c), value: m.value, text: m.cell.k === 's' ? m.cell.v : null, label: label(ranges[0].s, m.cell.r, m.cell.c) })),
      twice: twice.map(y => ({ cell: at(y.r, y.c), value: y.v })), errors: errors.map(y => ({ cell: at(y.r, y.c), text: y.v })),
      words: words.map(y => ({ cell: at(y.r, y.c), text: y.v })), unseen: unseen.map(y => ({ cell: at(y.r, y.c), value: y.v })), unseenSum: unseen.reduce((a, y) => a + y.v, 0),
      fixed: grown ? '=' + x.f.replaceAll(t.text, () => widen(t, main, grown)) : null, percent, across: !!main && main.r2 === main.r1,
      strip: strip(label, ranges, counted, asText, unclear, beside, twice, words, errors),
      same: grown && kinds.join() === 'short' ? `${s.no}|${ranges[0].s.no}|${ranges[0].r2 > ranges[0].r1 ? `r${x.r}|${beside.map(m => m.cell.r)}` : `c${x.c}|${beside.map(m => m.cell.c)}`}` : null,
    });
  }
  // a total that somebody typed
  let typed = 0;
  for (const s of book.sheets) for (const x of s.cells.values()) {
    if (x.f !== null || x.k !== 'n' || x.v === null || x.fmt === 'date' || x.fmt === 'percent') continue;
    const l = label(s, x.r, x.c); if (!TOTAL.test(l)) continue;
    const run = [], near = v => Math.abs(v - x.v) <= Math.max(0.005, Math.abs(v) * 1e-9); let gap = 0, apart = false, more = false, all = 0, good = false;
    for (let r = x.r - 1; r >= 0 && r > x.r - 20000; r--) {
      const y = s.cells.get(key(r, x.c));
      if (!y || (y.k === 's' && !y.v.trim())) { if (++gap > 3) break; if (run.length) apart = true; continue; }
      const a = y.k === 'n' && y.fmt !== 'date' && y.fmt !== 'percent' ? y.v : y.k === 's' ? amount(y.v) : null;
      if (a !== null && typeof a === 'object') { more = true; break; }
      if (a === null) { if (run.length && !apart || !run.length) break; gap = 0; continue; }
      gap = 0;
      if (y.totals || TOTAL.test(label(s, r, x.c))) { if (!run.length) break; more = apart = true; good ||= near(all + a); continue; }
      if (apart) more = true; // another group stands above: the total may cover that too
      all += a; if (!more) run.push({ r, v: a, fmt: y.fmt }); else good ||= near(all);
    }
    if (run.length && run[run.length - 1].fmt !== 'money' && yearLike(run[run.length - 1].v) && !run.slice(0, -1).some(y => yearLike(y.v))) run.pop();
    if (run.length < 3) continue;
    const sum = run.reduce((a, y) => a + y.v, 0), same = near(sum);
    if (more && !same && !good) { skipped.add(`${s.name}!${at(x.r, x.c)}`); continue; }
    if (run.some(y => Math.abs(y.v - x.v) < 1e-9) && !same && new Set(run.map(y => y.v)).size < 3) continue; // a column of equal rates
    typed++; if (same || good) continue;
    const range = rangeName({ r1: run[run.length - 1].r, r2: run[0].r, c1: x.c, c2: x.c });
    findings.push({ sheet: s.name, cell: at(x.r, x.c), r: x.r, c: x.c, label: l, head: heading(s, x.r, x.c), kinds: ['typed'], typed: true, shown: x.v, would: sum, now: x.v, add: sum - x.v, range, asText: [], unclear: [], beside: [], twice: [], errors: [], words: [], unseen: [], strip: [], fixed: `=SUM(${range})` });
  }
  // the same missing row under twelve months is one story, not twelve
  const out = [], seen = new Map();
  for (const f of findings) {
    if (f.same && seen.has(f.same)) { seen.get(f.same).also.push({ cell: f.cell, shown: f.shown, would: f.would, fixed: f.fixed, add: f.add }); continue; }
    f.also = []; if (f.same) seen.set(f.same, f); out.push(f);
  }
  const size = f => Math.max(Math.abs((f.would ?? f.now ?? 0) - (f.shown ?? f.now ?? 0)), Math.abs(f.add || 0), Math.abs(f.twiceSum || 0));
  out.sort((a, b) => (b.kinds.length > 0) - (a.kinds.length > 0) || size(b) - size(a));
  return { ok: true, sheets: book.sheets.length, totals: totals.length - late + typed, skipped: [...skipped], conditional: [...new Set(conditional)], boundaries, noResult, findings: out.filter(f => f.kinds.length), notes: out.filter(f => !f.kinds.length) };
}
function widen(t, g, to) { // the same call with its range made longer, written the way it was
  const raw = t.raw[t.ranges.indexOf(g)], d = /\$/.test(raw) ? raw.match(/(\$?)[A-Z]{1,3}(\$?)\d+:(\$?)[A-Z]{1,3}(\$?)\d+$/i) : null, [a, b, c, e] = d ? d.slice(1) : ['', '', '', ''];
  const sheet = /^(?:'(?:[^']|'')+'|[^!']+)!/.exec(raw)?.[0] || (g.s === t.s ? '' : `'${g.s.name.replace(/'/g, "''")}'!`);
  const i = t.text.indexOf(raw, t.text.indexOf('(') + 1);
  return `${t.text.slice(0, i)}${sheet}${a}${colName(to.c1)}${b}${to.r1 + 1}:${c}${colName(to.c2)}${e}${to.r2 + 1}${t.text.slice(i + raw.length)}`;
}
function strip(label, ranges, counted, asText, unclear, beside, twice, words, errors) {
  const g = ranges[0]; if (ranges.length !== 1 || (g.r2 > g.r1 && g.c2 > g.c1)) return [];
  const m = new Map(), put = (l, k) => { for (const y of l) m.set(key(y.r, y.c), [y, k]); };
  put(counted, 'in'); put(twice, 'twice'); put(words, 'word'); put(errors, 'error'); put(asText.map(a => a.cell), 'out'); put(unclear.map(a => a.cell), 'out'); put(beside.map(a => a.cell), 'out');
  const all = [...m.entries()].sort((a, b) => a[0] - b[0]).map(e => e[1]), out = [];
  const near = i => { for (let j = Math.max(0, i - 2); j <= i + 2 && j < all.length; j++) if (all[j][1] !== 'in') return true; return i < 2; };
  let fold = [];
  const flush = () => { if (fold.length > 2) out.push({ k: 'fold', n: fold.length }); else fold.forEach(a => line(a)); fold = []; };
  const line = ([y, k]) => { if (out.length < 60) out.push({ cell: at(y.r, y.c), k, v: y.v, label: g.r2 > g.r1 ? label(g.s, y.r, y.c) : '' }); };
  all.forEach((a, i) => { if (a[1] === 'in' && !near(i)) fold.push(a); else { flush(); line(a); } }); flush();
  return out;
}
