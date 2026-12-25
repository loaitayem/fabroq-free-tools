/* (c) 2026 FABROQ LLC. Terms of use: https://loaitayem.github.io/fabroq-free-tools/terms/ */
// Opens an .xlsx in memory, reads its cells, and writes a copy with some parts replaced. No network, no library.
import { inflate } from './inflate.js';
const MAX_PART = 96 * 1024 * 1024, MAX_ALL = 256 * 1024 * 1024, ROWS = 1048576, COLS = 16384;

// ---- one XML reader. Every part of a workbook is read by parse() below, character by character. No pattern reads markup anywhere in the page.
// It knows the XML declaration, processing instructions, comments, CDATA, the five named entities, numeric character references, attributes in either quote, and namespaces.
// Anything else (a DOCTYPE, an entity of the file's own, a tag that doesn't close, a character XML forbids, an encoding other than UTF-8 or UTF-16) throws, and the page refuses the whole workbook.
const NS = new Set(['http://schemas.openxmlformats.org/spreadsheetml/2006/main', 'http://purl.oclc.org/ooxml/spreadsheetml/main', 'http://schemas.openxmlformats.org/package/2006/relationships', 'http://schemas.openxmlformats.org/package/2006/content-types']);
const LINKS = ['http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'http://purl.oclc.org/ooxml/officeDocument/relationships'];
const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }, BASE = Object.assign(Object.create(null), { xml: 'http://www.w3.org/XML/1998/namespace' });
export const no = what => { throw new Error('xml: ' + what); };
const sp = c => c === 32 || c === 9 || c === 10 || c === 13;
// a name as XML allows it (repair 21): a letter, _ or : first, then letters, digits, - . _ : and the marks XML lists. Anything else, as <9invalid/>, throws
const first = n => n === 58 || n === 95 || n >= 65 && n <= 90 || n >= 97 && n <= 122 || n >= 0xc0 && n <= 0xd6 || n >= 0xd8 && n <= 0xf6 || n >= 0xf8 && n <= 0x2ff || n >= 0x370 && n <= 0x37d || n >= 0x37f && n <= 0x1fff || n === 0x200c || n === 0x200d || n >= 0x2070 && n <= 0x218f || n >= 0x2c00 && n <= 0x2fef || n >= 0x3001 && n <= 0xd7ff || n >= 0xf900 && n <= 0xfdcf || n >= 0xfdf0 && n <= 0xfffd || n >= 0x10000 && n <= 0xeffff;
const later = n => first(n) || n === 45 || n === 46 || n >= 48 && n <= 57 || n === 0xb7 || n >= 0x300 && n <= 0x36f || n === 0x203f || n === 0x2040;
const named = s => { let k = 0; for (const ch of s) { const n = ch.codePointAt(0); if (!(k++ ? later(n) : first(n))) no('a name XML does not allow: ' + s); } return s; };
const legal = n => n === 9 || n === 10 || n === 13 || n >= 32 && n <= 0xd7ff || n >= 0xe000 && n <= 0xfffd || n >= 0x10000 && n <= 0x10ffff;
const lf = s => s.indexOf('\r') < 0 ? s : s.split('\r\n').join('\n').split('\r').join('\n'); // a line break is one character, however the part was written
function refs(s) { // &amp; &lt; &gt; &quot; &apos; &#10; &#x0A; and nothing else
  let i = s.indexOf('&'); if (i < 0) return s; let out = '', o = 0;
  for (; i >= 0; i = s.indexOf('&', o)) {
    const e = s.indexOf(';', i); if (e < 0) no('entity'); const k = s.slice(i + 1, e); let c;
    if (k.charCodeAt(0) === 35) {
      const hex = k.charCodeAt(1) === 120, d = k.slice(hex ? 2 : 1); let v = 0; if (!d.length || d.length > 8) no('reference');
      for (let j = 0; j < d.length; j++) { const x = d.charCodeAt(j), g = x >= 48 && x <= 57 ? x - 48 : hex && x >= 97 && x <= 102 ? x - 87 : hex && x >= 65 && x <= 70 ? x - 55 : -1; if (g < 0) no('reference'); v = v * (hex ? 16 : 10) + g; }
      if (!legal(v)) no('reference'); c = String.fromCodePoint(v);
    } else { if (!Object.hasOwn(NAMED, k)) no('entity'); c = NAMED[k]; }
    out += s.slice(o, i) + c; o = e + 1;
  }
  return out + s.slice(o);
}
const flat = v => { if (v.indexOf('\n') < 0 && v.indexOf('\r') < 0 && v.indexOf('\t') < 0) return v; let r = ''; for (const ch of lf(v)) r += ch === '\t' || ch === '\n' ? ' ' : ch; return r; };
function tagAt(t, i) { // the tag that opens at i: its name as written, its attributes in order, and the place right after the last of them
  const n = t.length; let j = i + 1;
  for (; j < n; j++) { const c = t.charCodeAt(j); if (sp(c) || c === 62 || c === 47) break; if (c === 60 || c === 61 || c === 34 || c === 39 || c === 38) no('tag'); }
  const raw = t.slice(i + 1, j), list = []; if (!raw) no('tag'); if (t.charCodeAt(i + 1) !== 63) named(raw);
  for (;;) {
    const had = j; while (j < n && sp(t.charCodeAt(j))) j++; if (j >= n) no('tag');
    const c = t.charCodeAt(j); if (c === 62 || c === 47 || c === 63) break; if (j === had) no('attribute');
    const a = j; for (; j < n; j++) { const d = t.charCodeAt(j); if (sp(d) || d === 61) break; if (d === 60 || d === 62 || d === 47 || d === 34 || d === 39 || d === 38) no('attribute'); }
    const name = t.slice(a, j); if (!name) no('attribute'); named(name); while (j < n && sp(t.charCodeAt(j))) j++; if (t.charCodeAt(j) !== 61) no('attribute'); j++; while (j < n && sp(t.charCodeAt(j))) j++;
    const q = t.charCodeAt(j); if (q !== 34 && q !== 39) no('attribute'); const e = t.indexOf(q === 34 ? '"' : "'", j + 1); if (e < 0) no('attribute');
    const v = t.slice(j + 1, e); if (v.indexOf('<') >= 0) no('attribute'); for (const x of list) if (x[0] === name) no('attribute twice');
    list.push([name, refs(flat(v))]); j = e + 1;
  }
  return { raw, list, j };
}
// The element tree of one part. Each element: n (its name, when it is in the spreadsheet or package namespace or in none; '' for an element of any other namespace), l (the name whatever the namespace),
// raw (as written, with its prefix), a (attributes by name; one with a prefix is kept under "namespace name"), at (attributes as written, in order), kids (elements and strings of text), up, d (depth; the root is 1),
// s, o, c, e (where the element starts, where its opening tag ends, where its closing tag starts, where it ends), empty.
// done(element, parent) is called when an element closes; when it answers true the element is dropped from the tree, so a sheet of a million cells is read without holding them all.
export function parse(t, done) {
  const n = t.length; let i = t.charCodeAt(0) === 0xfeff ? 1 : 0;
  for (let k = i; k < n; k++) { const c = t.charCodeAt(k); if (c < 32 ? c !== 9 && c !== 10 && c !== 13 : c === 0xfffe || c === 0xffff) no('character'); }
  const top = { n: '', l: '', kids: [], ns: BASE, up: null, d: 0 }; let cur = top, root = null;
  if (t.startsWith('<?xml', i) && sp(t.charCodeAt(i + 5))) {
    const { list, j } = tagAt(t, i); if (!t.startsWith('?>', j)) no('declaration');
    // only UTF-8 (repair 21): a copy is always written in UTF-8, so a part written another way would come out saying one thing and holding another
    const enc = list.find(x => x[0] === 'encoding'); if (enc && !['utf-8', 'utf8', 'us-ascii', 'ascii'].includes(enc[1].toLowerCase())) no('encoding'); i = j + 2;
  }
  while (i < n) {
    const lt = t.indexOf('<', i), end = lt < 0 ? n : lt;
    if (end > i) { if (cur === top) { for (let k = i; k < end; k++) if (!sp(t.charCodeAt(k))) no('text outside the root'); } else { const s = t.slice(i, end); if (s.indexOf(']]>') >= 0) no('text'); cur.kids.push(refs(lf(s))); } }
    if (lt < 0) break; i = lt; const c = t.charCodeAt(i + 1);
    if (c === 33) {
      if (t.startsWith('<!--', i)) { const e = t.indexOf('--', i + 4); if (e < 0 || t.charCodeAt(e + 2) !== 62) no('comment'); i = e + 3; continue; }
      if (t.startsWith('<![CDATA[', i) && cur !== top) { const e = t.indexOf(']]>', i + 9); if (e < 0) no('CDATA'); cur.kids.push(lf(t.slice(i + 9, e))); i = e + 3; continue; }
      no('declaration');
    }
    if (c === 63) { const e = t.indexOf('?>', i + 2); let j = i + 2; while (j < n && !sp(t.charCodeAt(j)) && t.charCodeAt(j) !== 63) j++; const target = t.slice(i + 2, j); if (e < 0 || !target || target.toLowerCase() === 'xml') no('instruction'); i = e + 2; continue; }
    if (c === 47) {
      const e = t.indexOf('>', i + 2); if (e < 0 || cur === top) no('closing tag'); let j = e; while (sp(t.charCodeAt(j - 1))) j--; if (t.slice(i + 2, j) !== cur.raw) no('closing tag');
      cur.c = i; cur.e = e + 1; const x = cur; cur = cur.up; if (done && done(x, cur) === true) cur.kids.pop(); i = e + 1; continue;
    }
    if (cur === top && root) no('second root');
    const { raw, list, j } = tagAt(t, i), empty = t.charCodeAt(j) === 47; if (t.charCodeAt(empty ? j + 1 : j) !== 62) no('tag'); const o = j + (empty ? 2 : 1);
    let ns = cur.ns; for (const [k, v] of list) if (k === 'xmlns' || k.startsWith('xmlns:')) { if (ns === cur.ns) ns = Object.assign(Object.create(null), ns); ns[k.slice(6)] = v; }
    const p = raw.indexOf(':'), pre = p < 0 ? '' : raw.slice(0, p), l = p < 0 ? raw : raw.slice(p + 1); if (p >= 0 && (!pre || !l || l.indexOf(':') >= 0)) no('name');
    const uri = ns[pre]; if (pre && uri === undefined) no('prefix');
    const a = Object.create(null); for (const [k, v] of list) { const q = k.indexOf(':'); if (q < 0) { if (k !== 'xmlns') a[k] = v; continue; } const ap = k.slice(0, q); if (ap === 'xmlns') continue; const u = ns[ap]; if (u === undefined) no('prefix'); a[u + ' ' + k.slice(q + 1)] = v; }
    const x = { n: uri === undefined || uri === '' || NS.has(uri) ? l : '', l, raw, a, at: list, kids: [], up: cur, d: cur.d + 1, ns, s: i, o, c: o, e: o, empty };
    cur.kids.push(x); if (cur === top) root = x;
    if (empty) { if (done && done(x, cur) === true) cur.kids.pop(); } else cur = x;
    i = o;
  }
  if (cur !== top || !root) no('an element is left open');
  return root;
}
const blank = s => { for (let k = 0; k < s.length; k++) if (!sp(s.charCodeAt(k))) no('text where none belongs'); };
export const kids = (x, name) => x ? x.kids.filter(k => typeof k !== 'string' && k.n === name) : [];
export const kid = (x, name) => x ? x.kids.find(k => typeof k !== 'string' && k.n === name) : undefined;
export const link = x => x.a[LINKS[0] + ' id'] ?? x.a[LINKS[1] + ' id']; // r:id
// the text of an element that may hold nothing but text
export const text = x => { let r = ''; for (const k of x.kids) { if (typeof k !== 'string') no('an element inside text'); r += k; } return r; };
// every child is one of the named elements; text between them is blank
const only = (x, names) => { for (const k of x.kids) { if (typeof k === 'string') blank(k); else if (!names.includes(k.n)) no('an element the page does not know: ' + k.raw); } };
// A spreadsheet writes a character it can't put in XML as _xHHHH_, and an underscore that would start such a code as _x005F_
const hexd = c => c >= 48 && c <= 57 || c >= 65 && c <= 70 || c >= 97 && c <= 102;
export function said(s) {
  let i = s.indexOf('_x'); if (i < 0) return s; let out = '', o = 0;
  for (; i >= 0; i = s.indexOf('_x', i)) {
    if (s.charCodeAt(i + 6) === 95 && hexd(s.charCodeAt(i + 2)) && hexd(s.charCodeAt(i + 3)) && hexd(s.charCodeAt(i + 4)) && hexd(s.charCodeAt(i + 5))) { out += s.slice(o, i) + String.fromCharCode(parseInt(s.slice(i + 2, i + 6), 16)); o = i = i + 7; } else i++;
  }
  return out + s.slice(o);
}
// The text of a shared string or an inline string: its own t elements and the t elements of its runs, in order. Phonetic runs (rPh) and phonetic settings are not part of the text.
// Only real elements count: the characters <rPh> inside CDATA or written as &lt;rPh&gt; are text.
export function words(si) {
  let r = '', ts = 0, rs = 0;
  for (const k of si.kids) {
    if (typeof k === 'string') { blank(k); continue; }
    // a string is one t, or runs: two t elements side by side, or a t beside runs, is not a string Excel writes, and the page doesn't guess how to join them (repair 21)
    if (k.n === 't' ? ++ts > 1 || rs : k.n === 'r' && ++rs && ts) no('a text written twice');
    if (k.n === 't') r += said(text(k));
    else if (k.n === 'r') { for (const j of k.kids) { if (typeof j === 'string') blank(j); else if (j.n === 't') r += said(text(j)); else if (j.n !== 'rPr') no('an element the page does not know: ' + j.raw); } }
    else if (k.n !== 'rPh' && k.n !== 'phoneticPr' && k.n !== 'extLst') no('an element the page does not know: ' + k.raw);
  }
  return r;
}
// an opening tag written again, with some attributes set or left out
const esc = s => { let r = ''; for (const ch of String(s)) r += ch === '&' ? '&amp;' : ch === '<' ? '&lt;' : ch === '"' ? '&quot;' : ch === '\t' ? '&#9;' : ch === '\n' ? '&#10;' : ch === '\r' ? '&#13;' : ch; return r; };
export function retag(x, set = {}, drop = []) {
  const seen = new Set(); let s = '<' + x.raw;
  for (const [k, v] of x.at) { if (drop.includes(k)) continue; seen.add(k); s += ` ${k}="${esc(k in set ? set[k] : v)}"`; }
  for (const k in set) if (!seen.has(k)) s += ` ${k}="${esc(set[k])}"`;
  return s + (x.empty ? '/>' : '>');
}
export const tagOf = (t, i) => { const { raw, list, j } = tagAt(t, i); return { raw, at: list, empty: t.charCodeAt(j) === 47 }; };
// a text with some stretches replaced: edits are [from, to, new text]
export function splice(t, edits) { let o = 0; const s = []; for (const [a, b, v] of [...edits].sort((x, y) => x[0] - y[0])) { if (a < o) throw new Error('cells'); s.push(t.slice(o, a), v); o = b; } s.push(t.slice(o)); return s.join(''); }

// ---- the file
const dec = b => { if (b[0] === 0xff && b[1] === 0xfe || b[0] === 0xfe && b[1] === 0xff) throw new Error('utf-16'); return new TextDecoder('utf-8', { fatal: true }).decode(b) };
const CRC = new Uint32Array(256).map((_, i) => { for (let k = 0; k < 8; k++) i = i & 1 ? 0xedb88320 ^ (i >>> 1) : i >>> 1; return i; });
export function crc32(b) { let c = -1; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; }
export function unzip(b) {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength), u16 = o => v.getUint16(o, true), u32 = o => v.getUint32(o, true);
  let e = -1;
  for (let i = b.length - 22; i >= Math.max(0, b.length - 65557); i--) if (u32(i) === 0x06054b50) { e = i; break; }
  if (e < 0) return null;
  const parts = new Map(), n = u16(e + 10); let o = u32(e + 16);
  for (let i = 0; i < n && o + 46 <= b.length && u32(o) === 0x02014b50; i++) {
    const nl = u16(o + 28), at = u32(o + 42), name = new TextDecoder().decode(b.subarray(o + 46, o + 46 + nl)).replace(/\\/g, '/').replace(/^\/+/, '');
    if (at + 30 <= b.length && u32(at) === 0x04034b50) {
      const from = at + 30 + u16(at + 26) + u16(at + 28);
      parts.set(name.toLowerCase(), { name,  method: u16(o + 10), body: b.subarray(from, from + u32(o + 20)), size: u32(o + 24), crc: u32(o + 16), secret: (u16(o + 8) & 1) === 1 });
    }
    o += 46 + nl + u16(o + 30) + u16(o + 32);
  }
  let room = MAX_ALL; const counted = new Set(), small = new Map(), trees = new Map();
  return {
    parts,
    has: p => parts.has(p.toLowerCase()),
    text(p) {
      const k = p.toLowerCase(), x = parts.get(k);
      if (!x || x.secret) return null;
      if (small.has(k)) return small.get(k);
      let d = x.body;
      if (x.method === 8) { const r = inflate(x.body, Math.min(MAX_PART, counted.has(k) ? MAX_PART : room), true); d = r.data; if (d.length < x.size) throw new Error('part cut short'); }
      else if (x.method !== 0) return null;
      if (crc32(d) !== x.crc) throw new Error('damaged part');
      if (!counted.has(k)) { room -= d.length; counted.add(k); }
      let s; try { s = dec(d); } catch { no('letters that are not UTF-8'); }
      if (d.length < 4e6) small.set(k, s);
      return s;
    },
    // the element tree of a small part, read once
    tree(p) { const k = p.toLowerCase(); if (!trees.has(k)) { const t = this.text(p); if (t === null) no('a part the page cannot open'); trees.set(k, parse(t)); } return trees.get(k); },
  };
}
export function rels(zip, part) {
  const i = part.lastIndexOf('/'), dir = part.slice(0, i + 1), p = `${dir}_rels/${part.slice(i + 1)}.rels`, out = new Map(); if (!zip.has(p)) return out;
  for (const m of kids(zip.tree(p), 'Relationship')) {
    if (m.a.TargetMode === 'External') continue; const to = m.a.Target || '', path = [];
    for (const s of (to.startsWith('/') ? to : dir + to).split('/')) if (s === '..') path.pop(); else if (s && s !== '.') path.push(s);
    out.set(m.a.Id, { type: (m.a.Type || '').split('/').pop(), path: path.join('/') });
  }
  return out;
}

// ---- cells
export const colName = c => { let s = ''; for (c++; c; c = (c - 1) / 26 | 0) s = String.fromCharCode(65 + (c - 1) % 26) + s; return s; };
export const colNo = s => { let n = 0; for (const ch of s.toUpperCase()) n = n * 26 + ch.charCodeAt(0) - 64; return n - 1; };
export const at = (r, c) => colName(c) + (r + 1);
export const key = (r, c) => r * COLS + c;
const REF = /^([A-Z]{1,3})([1-9]\d{0,6})$/; // a cell reference, read from an attribute's value
const place = s => { const m = REF.exec(s || ''); if (!m) no('a cell reference'); const c = colNo(m[1]), r = +m[2] - 1; if (c >= COLS || r >= ROWS) no('a cell reference'); return [r, c]; };

const hasDay = fmt => /d/i.test(fmt.replace(/"[^"]*"|\\.|\[[^\]]*\]|_./g, '').split(';')[0].replace(/standard/i, ''));
const hasMonth = fmt => { const s = fmt.replace(/"[^"]*"|\\.|\[[^\]]*\]|_./g, '').split(';')[0]; return /m/i.test(s) && /y/i.test(s); };
export function styles(zip, path) { // one entry per cell style: its number format, and whether that shows a day. list.codes: the workbook's own number formats by id
  const t = path && zip.text(path), list = [], own = list.codes = new Map();
  if (!t) return list;
  const root = zip.tree ? zip.tree(path) : parse(t);
  for (const m of kids(kid(root, 'numFmts'), 'numFmt')) own.set(m.a.numFmtId, m.a.formatCode || '');
  for (const m of kids(kid(root, 'cellXfs'), 'xf')) {
    const id = m.a.numFmtId || '0', n = +id, f = own.get(id);
    const day = f !== undefined ? hasDay(f) : (n >= 14 && n <= 16) || n === 22 || (n >= 27 && n <= 31) || n === 36 || (n >= 50 && n <= 58);
    list.push({ id, code: f, day, month: !day && (n === 17 && f === undefined || f !== undefined && hasMonth(f)) });
  }
  return list;
}

const NUM = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/; // a number, read from the text of a v element
// The cells of one sheet. It accepts only: one sheetData under the worksheet, rows in it, cells in the rows, and in a cell at most one formula (f), one value (v) and one inline string (is).
// Rows and cells stand in rising order, each cell once. A cell is a number, a shared string, an inline string, a formula's text, TRUE or FALSE, an error or a date. Anything else throws.
// Each cell: r, c, k (kind), v, f (the formula, or null), st, fmt, and s0, s1: where the cell starts and ends in the part, so a copy can replace exactly that stretch.
// A cell inside the range of an array formula or a data table counts as a formula cell too, though only the first cell of the range holds the f element.
export function readSheet(t, strings, kinds) {
  const cells = new Map(), hidden = new Set(), shared = new Map(), ranges = [];
  let row = -1, col = -1, maxR = -1, maxC = -1, at0 = null, known = false, filled = false, sets = 0;
  const start = rw => {
    const r = rw.a.r; at0 = rw; col = -1; filled = false;
    if (r === undefined) { row++; known = false; return; }
    if (!/^[1-9]\d{0,6}$/.test(r) || +r > ROWS || +r - 1 <= row) no('a row number'); row = +r - 1; known = true;
  };
  const root = parse(t, (x, up) => {
    if (x.d === 1) return false;
    let y = x; while (y.d > 2) y = y.up;
    if (y.n !== 'sheetData') return true; // the rest of the sheet is not read here
    if (x.d === 2) { if (++sets > 1) no('a second sheetData'); only(x, []); return true; }
    if (x.d === 3) { if (x.n !== 'row') no('an element the page does not know: ' + x.raw); if (at0 !== x) start(x); only(x, []); if (/^(1|true)$/.test(x.a.hidden || '')) hidden.add(row); return true; }
    if (x.d > 4) return false; // the inside of a cell stays until the cell closes
    if (x.n === 'extLst') return true; if (x.n !== 'c') no('an element the page does not know: ' + x.raw);
    if (at0 !== up) start(up);
    if (x.a.r !== undefined) { const [r, c] = place(x.a.r); if (r !== row) { if (known || filled || r < row) no('a cell outside its row'); row = r; } known = true; if (c <= col) no('cells out of order'); col = c; } else col++;
    if (col >= COLS || row >= ROWS) no('a cell reference'); filled = true;
    only(x, ['f', 'v', 'is', 'extLst']); const fs = kids(x, 'f'), vs = kids(x, 'v'), is = kids(x, 'is'); if (fs.length > 1 || vs.length > 1 || is.length > 1) no('a cell with two values');
    const type = x.a.t ?? 'n', s = x.a.s ?? '0'; if (is.length && (type !== 'inlineStr' || vs.length)) no('a cell with two values'); if (!/^\d{1,9}$/.test(s) || kinds.length && +s >= kinds.length) no('a cell style');
    let v = vs.length ? text(vs[0]) : null, kind = 'n', f = null, d = null;
    if (type === 's') { if (v === null || v.trim() === '') v = ''; else { if (!/^\d{1,9}$/.test(v.trim()) || +v >= strings.length) no('a shared string'); v = strings[+v]; } kind = 's'; }
    else if (type === 'inlineStr') { v = is.length ? words(is[0]) : ''; kind = 's'; }
    else if (type === 'str') { v = said(v ?? ''); kind = 's'; }
    else if (type === 'b' || type === 'e' || type === 'd') kind = type;
    else if (type === 'n') { if (v === null || v.trim() === '') v = null; else { if (!NUM.test(v.trim())) no('a number'); v = +v; } }
    else no('a cell type');
    if (fs.length) {
      f = text(fs[0]); const ft = fs[0].a.t;
      // a cell that shares another cell's formula keeps how far it lies from that cell, so the cells its formula reads can be found (repair 21)
      if (ft === 'shared') { const si = fs[0].a.si; if (!f) { const m = shared.get(si); f = m ? m.f : '?'; if (m) d = [row - m.r, col - m.c] } else shared.set(si, { f, r: row, c: col }); }
      if ((ft === 'array' || ft === 'dataTable') && fs[0].a.ref !== undefined) { const ends = fs[0].a.ref.split(':'); if (ends.length > 2) no('a cell reference'); const a = place(ends[0]), b = place(ends[ends.length - 1]); if (a[0] !== b[0] || a[1] !== b[1]) ranges.push([a, b]); }
      f = f.replace(/^\s*=/, '').trim() || '?';
    }
    if (v === null && f === null) return true;
    cells.set(key(row, col), { r: row, c: col, k: kind, v, f, ...(d ? { d } : {}), st: +s, fmt: kinds[+s], s0: x.s, s1: x.e });
    if (row > maxR) maxR = row; if (col > maxC) maxC = col;
    return true;
  });
  if (root.n !== 'worksheet') no('not a worksheet');
  if (ranges.length) for (const x of cells.values()) if (x.f === null && ranges.some(([a, b]) => x.r >= a[0] && x.r <= b[0] && x.c >= a[1] && x.c <= b[1])) x.f = '?';
  return { cells, hidden, maxR, maxC };
}

// ---- writing a copy: untouched parts keep their own bytes
async function deflate(d) {
  if (typeof CompressionStream === 'undefined') return null;
  try { return new Uint8Array(await new Response(new Blob([d]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer()); } catch { return null; }
}
export async function rezip(zip, changed) { // changed: Map of lower-case part name -> new text
  const enc = new TextEncoder(), out = [], dir = []; let at = 0, n = 0;
  for (const [k, x] of zip.parts) {
    let { method, body, size, crc } = x; if (changed.get(k) === null) continue; // this part is left out
    if (changed.has(k)) { const d = enc.encode(changed.get(k)), z = await deflate(d); size = d.length; crc = crc32(d); method = z ? 8 : 0; body = z || d; }
    const name = enc.encode(x.name), h = new DataView(new ArrayBuffer(30)), c = new DataView(new ArrayBuffer(46));
    const put = (v, o) => { v.setUint16(o, 20, true); v.setUint16(o + 2, 0x800, true); v.setUint16(o + 4, method, true); v.setUint16(o + 6, 0, true); v.setUint16(o + 8, 0x21, true); v.setUint32(o + 10, crc, true); v.setUint32(o + 14, body.length, true); v.setUint32(o + 18, size, true); v.setUint16(o + 22, name.length, true); };
    h.setUint32(0, 0x04034b50, true); put(h, 4); c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); put(c, 6); c.setUint32(42, at, true);
    out.push(new Uint8Array(h.buffer), name, body); dir.push(new Uint8Array(c.buffer), name); at += 30 + name.length + body.length; n++;
  }
  const size = dir.reduce((a, d) => a + d.length, 0), e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, n, true); e.setUint16(10, n, true); e.setUint32(12, size, true); e.setUint32(16, at, true);
  const all = [...out, ...dir, new Uint8Array(e.buffer)], r = new Uint8Array(at + size + 22); let o = 0;
  for (const p of all) { r.set(p, o); o += p.length; }
  return r;
}
