/* (c) 2026 FABROQ LLC. Terms of use: https://loaitayem.github.io/fabroq-free-tools/terms/ */
// Opens an .xlsx in memory and reads its cells, names and tables. No network, no library.
import { inflate } from './inflate.js';
const MAX_PART = 96 * 1024 * 1024, MAX_ALL = 256 * 1024 * 1024, ROWS = 1048576, COLS = 16384;

// ---- the file
const dec = b => new TextDecoder(b[0] === 0xff && b[1] === 0xfe ? 'utf-16le' : b[0] === 0xfe && b[1] === 0xff ? 'utf-16be' : 'utf-8').decode(b);
const plain = s => s.replace(/&(?:#(\d+)|#x([0-9a-f]+)|(amp|lt|gt|quot|apos));/gi, (_, d, h, n) =>
  n ? { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }[n.toLowerCase()] : String.fromCodePoint(Math.min(0x10ffff, d ? +d : parseInt(h, 16))));
const CRC = new Uint32Array(256).map((_, i) => { for (let k = 0; k < 8; k++) i = i & 1 ? 0xedb88320 ^ (i >>> 1) : i >>> 1; return i; });
export function crc32(b) { let c = -1; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; }
// ZIP integrity alone cannot tell us that an XML part ended cleanly.
// Check nesting before the lightweight readers match rows and formula tags.
function checkedXml(bytes) {
  const xml=dec(bytes), stack=[];
  let roots=0, end=0;
  const tags=/<(\/?)([\w.:-]+)(?:\s+(?:[^<>"']|"[^"]*"|'[^']*')*?)?\s*(\/?)>|<\?[\s\S]*?\?>|<!--[\s\S]*?-->/g;
  for(const match of xml.matchAll(tags)){
    if(xml.slice(end,match.index).includes('<')) throw Error('Invalid XML');
    end=match.index+match[0].length;
    const [,close,name,empty]=match;
    if(!name) continue;
    if(close) {
      if(empty || stack.pop()!==name) throw Error('Incomplete XML');
    } else {
      if(!stack.length) roots++;
      if(!empty) stack.push(name);
    }
  }
  if(stack.length || roots!==1 || xml.slice(end).trim()) throw Error('Incomplete XML');
  return xml;
}
function unzip(b) {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength), u16 = o => v.getUint16(o, true), u32 = o => v.getUint32(o, true);
  let e = -1;
  for (let i = b.length - 22; i >= Math.max(0, b.length - 65557); i--) if (u32(i) === 0x06054b50) { e = i; break; }
  if (e < 0 || e + 22 + u16(e + 20) !== b.length ||
      u32(e + 16) + u32(e + 12) !== e) return null;
  const parts = new Map(), n = u16(e + 10); let o = u32(e + 16);
  for (let i = 0; i < n && o + 46 <= b.length && u32(o) === 0x02014b50; i++) {
    const nl = u16(o + 28), at = u32(o + 42), name = new TextDecoder().decode(b.subarray(o + 46, o + 46 + nl)).replace(/\\/g, '/').replace(/^\/+/, '');
    if (at + 30 <= b.length && u32(at) === 0x04034b50) {
      const from = at + 30 + u16(at + 26) + u16(at + 28);
      parts.set(name.toLowerCase(), { method: u16(o + 10), body: b.subarray(from, from + u32(o + 20)), size: u32(o + 24), crc: u32(o + 16), secret: (u16(o + 8) & 1) === 1 });
    }
    o += 46 + nl + u16(o + 30) + u16(o + 32);
  }
  if (parts.size !== n || o !== e) return null;
  let room = MAX_ALL;
  return {
    has: p => parts.has(p.toLowerCase()),
    text(p) {
      const x = parts.get(p.toLowerCase());
      if (!x) return null;
      if (x.secret || x.size > Math.min(MAX_PART,room)) throw Error('Unsupported part');
      let d = x.body;
      if (x.method === 8) { const r = inflate(x.body, Math.min(MAX_PART, room), true); d = r.data; if (d.length < x.size) throw new Error('part cut short'); }
      else if (x.method !== 0) throw Error('Compression');
      if (d.length !== x.size || crc32(d) !== x.crc) throw new Error('damaged part');
      room -= d.length;
      return checkedXml(d);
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
export const colNo = s => { let n = 0; for (const ch of s.toUpperCase()) n = n * 26 + ch.charCodeAt(0) - 64; return n - 1; };
export const at = (r, c) => colName(c) + (r + 1);
export const key = (r, c) => r * COLS + c;
export const rangeName = g => g.r1 === g.r2 && g.c1 === g.c2 ? at(g.r1, g.c1) : g.all ? `${colName(g.c1)}:${colName(g.c2)}` : `${at(g.r1, g.c1)}:${at(g.r2, g.c2)}`;

export function outside(f, fn) { // apply fn to the parts of a formula that are not "text" or 'Sheet name'
  return f.replace(/"(?:[^"]|"")*"|'(?:[^']|'')*'|[^"']+/g, p => p[0] === '"' || p[0] === "'" ? p : fn(p));
}
export function shift(f, dr, dc) {
  const C = (d, c) => d ? d + c : colName(colNo(c) + dc), R = (d, r) => d ? d + r : String(+r + dr);
  return outside(f, p => p.replace(/(?<![\w.$])(\$?)([A-Z]{1,3})(\$?)(\d{1,7})(?![\w(!.])|(?<![\w.$])(\$?)([A-Z]{1,3}):(\$?)([A-Z]{1,3})(?![\w(!.])/g,
    (_, a, c, b, r, a1, c1, a2, c2) => c ? C(a, c) + R(b, r) : `${C(a1, c1)}:${C(a2, c2)}`));
}

const hasDay = fmt => /d/i.test(fmt.replace(/"[^"]*"|\\.|\[[^\]]*\]|_./g, '').split(';')[0].replace(/standard/i, ''));
const hasMonth = fmt => { const s = fmt.replace(/"[^"]*"|\\.|\[[^\]]*\]|_./g, '').split(';')[0]; return /m/i.test(s) && /y/i.test(s); };
function isDate(fmt) { return /[dmyhs]/i.test(fmt.replace(/"[^"]*"|\\.|\[[^\]]*\]|_./g, '').split(';')[0].replace(/general|standard/i, '')); }
export function numberStyle(f) {
  const day = hasDay(f);
  const format = isDate(f) ? 'date' : /%/.test(f) ? 'percent' : /[$€£¥₹₽₺₪₩]|[#0],[#0]|0\.0/.test(f) ? 'money' : '';
  return {format, day, month: !day && hasMonth(f)};
}
function styles(zip, path) {
  const t = path && zip.text(path), kinds = [];
  if (!t) return kinds;
  const own = new Map();
  for (const m of t.matchAll(opens('numFmt'))) own.set(attr(m[1], 'numFmtId'), attr(m[1], 'formatCode') || '');
  const xfs = tag('cellXfs', '').exec(t);
  if (xfs) for (const m of (xfs[2] || '').matchAll(opens('xf'))) {
    const id = attr(m[1], 'numFmtId') || '0', n = +id, f = own.get(id);
    if (f !== undefined) { kinds.push(numberStyle(f)); continue; }
    const day = (n >= 14 && n <= 16) || n === 22 || (n >= 27 && n <= 31) || n === 36 || (n >= 50 && n <= 58);
    const format = (n >= 14 && n <= 22) || (n >= 27 && n <= 36) || (n >= 45 && n <= 47) || (n >= 50 && n <= 58) ? 'date' : n === 9 || n === 10 ? 'percent' : (n >= 2 && n <= 8) || (n >= 37 && n <= 44) ? 'money' : '';
    kinds.push({format, day, month: !day && n === 17});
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
    const z = close.exec(data); if (!z) throw Error('Truncated cell');
    const inner = data.slice(re.lastIndex, z.index); re.lastIndex = close.lastIndex;
    const type = attr(m[2], 't') || 'n', fm = tag('f', '').exec(inner), vm = tag('v', '').exec(inner);
    let v = vm ? plain(vm[2] || '') : null, kind = 'n', f = null, block = null;
    if (type === 's') { if (v === null || strings[+v] === undefined) throw Error('Missing text'); v = strings[+v]; kind = 's'; }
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
      f = f.replace(/^\s*=/, '').trim(); if (attr(fm[1], 't') === 'array') block = attr(fm[1], 'ref') || 'one';
    }
    if (v === null && f === null) continue;
    const style = kinds[+(attr(m[2], 's') || 0)];
    if (cells.has(key(row,col))) throw Error('Duplicate cell');
    if (row < 0 || row >= ROWS || col < 0 || col >= COLS || Number.isNaN(v)) throw Error('Invalid cell');
    cells.set(key(row, col), { r: row, c: col, k: kind, v, f, fmt: style?.format || '', dateStyle: style, ...(block ? { array: block } : {}) });
    if (row > maxR) maxR = row; if (col > maxC) maxC = col;
  }
  return { cells, hidden, maxR, maxC, filtered: /<(?:[\w.-]+:)?filterColumn[\s>]/.test(rest), rest };
}

// ---- formulas
export function calls(f, want) { // every call of the wanted functions, with its arguments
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
      s.name = s.name.replace(/^_XLFN\./, ''); if (want.has(s.name)) out.push(s);
    }
  }
  return out;
}
const REF = /^(?:(?:'((?:[^']|'')+)'|([\p{L}_][\p{L}\w.]*))!)?(?:\$?([A-Z]{1,3})\$?(\d{1,7})(?::\$?([A-Z]{1,3})\$?(\d{1,7}))?|\$?([A-Z]{1,3}):\$?([A-Z]{1,3}))$/iu;
export function resolve(book, sheet, text, depth = 0) {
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
  const whole = /^([\p{L}_\\][\p{L}\w.\\]*)\[(#Data|#All)?\]$/u.exec(text); // Goods[] is how Excel stores Goods
  if (whole) { const tb = book.tables.get(whole[1].toLowerCase()), all = whole[2] === '#All'; return (tb ? { s: tb.s, r1: tb.r1 - (all ? tb.head : 0), r2: tb.r2 + (all ? tb.foot : 0), c1: tb.c1, c2: tb.c1 + tb.cols.length - 1, all: false, table: true } : null); }
  const part = /^([\p{L}_\\][\p{L}\w.\\]*)\[(?:\[#Data\],)?\[([^\[\]#@]+)\]:\[([^\[\]#@]+)\]\]$/u.exec(text);
  if (part) {
    const tb = book.tables.get(part[1].toLowerCase()), [c, e] = tb ? [part[2], part[3]].map(n => tb.cols.indexOf(n.replace(/'(.)/g, '$1').toLowerCase())) : [-1, -1];
    return c >= 0 && e >= c ? { s: tb.s, r1: tb.r1, r2: tb.r2, c1: tb.c1 + c, c2: tb.c1 + e, all: false, table: true } : null;
  }
  const tm = /^([\p{L}_\\][\p{L}\w.\\]*)\[(?:\[#Data\],)?\[?([^\[\]#@]+)\]?\]$/u.exec(text);
  if (tm) {
    const tb = book.tables.get(tm[1].toLowerCase()), c = tb ? tb.cols.indexOf(tm[2].replace(/'(.)/g, '$1').toLowerCase()) : -1;
    if (c >= 0) return { s: tb.s, r1: tb.r1, r2: tb.r2, c1: tb.c1 + c, c2: tb.c1 + c, all: false, table: true };
  }
  return null;
}
export function openBook(bytes) {
  if (bytes.length > 8 && [0xd0, 0xcf, 0x11, 0xe0].every((x, i) => bytes[i] === x)) return { ok: false, why: 'This is an old .xls file, or a workbook with a password. Save it as .xlsx without a password and try again.' };
  let zip = null; try { zip = unzip(bytes); } catch { /* not a zip */ }
  if (!zip || !zip.has('[Content_Types].xml')) return { ok: false, why: 'This is not an Excel workbook (.xlsx or .xlsm).' };
  if (/macroEnabled/i.test(zip.text('[Content_Types].xml')) || zip.has('xl/vbaProject.bin')) throw Error('Macros');
  let main = 'xl/workbook.xml';
  for (const m of (zip.text('_rels/.rels') || '').matchAll(opens('Relationship'))) if (/officeDocument$/.test(attr(m[1], 'Type') || '')) main = (attr(m[1], 'Target') || main).replace(/^\/+/, '');
  const wb = zip.text(main);
  if (!wb) return { ok: false, why: 'This workbook is in a form this page cannot read (perhaps .xlsb). Save it as .xlsx and try again.' };
  const rel = rels(zip, main), byType = t => [...rel.values()].find(x => x.type === t)?.path;
  if (!rel.size || ['sharedStrings','styles'].some(t=>byType(t) && !zip.has(byType(t)))) throw Error('Missing workbook part');
  const strings = [];
  const sst = byType('sharedStrings'); if (sst) for (const m of (zip.text(sst) || '').matchAll(tag('si'))) strings.push(texts(m[2] || ''));
  const kinds = styles(zip, byType('styles'));
  const book = { omitted: [], sheets: [], byName: new Map(), names: new Map(), tables: new Map() };
  for (const m of wb.matchAll(opens('sheet'))) {
    const x = rel.get(attr(m[1], 'id')), no = book.sheets.length, name = attr(m[1], 'name') || '';
    const t = x && x.type === 'worksheet' ? zip.text(x.path) : null;
    if (!x || !name || book.byName.has(name.toLowerCase())) throw Error('Missing sheet');
    if (x.type !== 'worksheet') book.omitted.push(name);
    else if (!t || !/<(?:[\w.-]+:)?sheetData[\s/>]/.test(t) || !/<\/(?:[\w.-]+:)?worksheet\s*>/.test(t)) throw Error('Incomplete worksheet');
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
      book.tables.set((attr(o[1], 'displayName') || attr(o[1], 'name') || '').toLowerCase(), { s, head, foot, r1: g.r1 + head, r2: g.r2 - foot, c1: g.c1, cols: [...tt.matchAll(opens('tableColumn'))].map(c => (attr(c[1], 'name') || '').toLowerCase()) });
    }
    delete s.rest;
  }
  for (const m of wb.matchAll(tag('definedName'))) { const l = attr(m[1], 'localSheetId'); book.names.set(`${l ?? ''}|${(attr(m[1], 'name') || '').toLowerCase()}`, plain(m[2] || '').trim()); }

  book.old = /<(?:[\w.-]+:)?workbookPr\s[^>]*date1904\s*=\s*["'](?:1|true)/.test(wb); // days counted from 1904
  if (!book.sheets.length || book.sheets.length === book.omitted.length) throw Error('No worksheets');
  return { ok: true, book };
}
