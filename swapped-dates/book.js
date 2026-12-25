/* (c) 2026 FABROQ LLC. Terms of use: https://loaitayem.github.io/fabroq-free-tools/terms/ */
// Opens an .xlsx in memory, reads its cells, and writes a copy with some parts replaced. No network, no library.
import { inflate } from './inflate.js';
const MAX_PART = 96 * 1024 * 1024, MAX_ALL = 256 * 1024 * 1024, ROWS = 1048576, COLS = 16384;

// ---- the file
const dec = b => new TextDecoder(b[0] === 0xff && b[1] === 0xfe ? 'utf-16le' : b[0] === 0xfe && b[1] === 0xff ? 'utf-16be' : 'utf-8').decode(b);
const plain = s => s.replace(/&(?:#(\d+)|#x([0-9a-f]+)|(amp|lt|gt|quot|apos));/gi, (_, d, h, n) =>
  n ? { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }[n.toLowerCase()] : String.fromCodePoint(Math.min(0x10ffff, d ? +d : parseInt(h, 16))));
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
  let room = MAX_ALL;
  return {
    parts,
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
export const attr = (s, k) => { const m = new RegExp(`(?:^|\\s)(?:[\\w.-]+:)?${k}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`).exec(s); return m ? plain(m[1] ?? m[2]) : null; };
export const tag = (n, flags = 'g') => new RegExp(`<(?:[\\w.-]+:)?${n}(?=[\\s/>])((?:[^>"']|"[^"]*"|'[^']*')*?)(?:/>|>([\\s\\S]*?)</(?:[\\w.-]+:)?${n}\\s*>)`, flags);
export const opens = n => new RegExp(`<(?:[\\w.-]+:)?${n}(?=[\\s/>])((?:[^>"']|"[^"]*"|'[^']*')*?)/?>`, 'g');
export const texts = s => { let r = ''; for (const m of s.replace(tag('rPh'), '').matchAll(tag('t'))) r += plain(m[2] || ''); return r; };
export function rels(zip, part) {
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
const key = (r, c) => r * COLS + c;

const hasDay = fmt => /d/i.test(fmt.replace(/"[^"]*"|\\.|\[[^\]]*\]|_./g, '').split(';')[0].replace(/standard/i, ''));
const hasMonth = fmt => { const s = fmt.replace(/"[^"]*"|\\.|\[[^\]]*\]|_./g, '').split(';')[0]; return /m/i.test(s) && /y/i.test(s); };
export function styles(zip, path) { // one entry per cell style: its number format, and whether that shows a day
  const t = path && zip.text(path), list = [];
  if (!t) return list;
  const own = new Map();
  for (const m of t.matchAll(opens('numFmt'))) own.set(attr(m[1], 'numFmtId'), attr(m[1], 'formatCode') || '');
  const xfs = tag('cellXfs', '').exec(t);
  if (xfs) for (const m of (xfs[2] || '').matchAll(opens('xf'))) {
    const id = attr(m[1], 'numFmtId') || '0', n = +id, f = own.get(id);
    const day = f !== undefined ? hasDay(f) : (n >= 14 && n <= 16) || n === 22 || (n >= 27 && n <= 31) || n === 36 || (n >= 50 && n <= 58);
    list.push({ id, day, month: !day && (n === 17 && f === undefined || f !== undefined && hasMonth(f)) });
  }
  return list;
}

export function readSheet(t, strings, kinds) {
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
        if (!f) f = shared.get(si) || '?'; else shared.set(si, f);
      }
      f = f.replace(/^\s*=/, '').trim();
    }
    if (v === null && f === null) continue;
    cells.set(key(row, col), { r: row, c: col, k: kind, v, f, st: +(attr(m[2], 's') || 0), fmt: kinds[+(attr(m[2], 's') || 0)] });
    if (row > maxR) maxR = row; if (col > maxC) maxC = col;
  }
  return { cells, hidden, maxR, maxC, filtered: /<(?:[\w.-]+:)?filterColumn[\s>]/.test(rest), rest };
}

// ---- writing a copy: untouched parts keep their own bytes
async function deflate(d) {
  if (typeof CompressionStream === 'undefined') return null;
  try { return new Uint8Array(await new Response(new Blob([d]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer()); } catch { return null; }
}
export async function rezip(zip, changed) { // changed: Map of lower-case part name -> new text
  const enc = new TextEncoder(), out = [], dir = []; let at = 0, n = 0;
  for (const [k, x] of zip.parts) {
    let { method, body, size, crc } = x;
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
