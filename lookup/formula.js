/* (c) 2026 FABROQ LLC. Terms of use: https://loaitayem.github.io/fabroq-free-tools/terms/ */
// Reads a formula and works it out for one cell. undefined always means: this page cannot say.
import { resolve, at, key } from './book.js';

// ---- values
export const N = (v, rough) => rough ? { k: 'n', v, rough } : { k: 'n', v }, S = v => ({ k: 's', v }), B = v => ({ k: 'b', v: v ? '1' : '0' }), E = v => ({ k: 'e', v }), BLANK = { k: '', v: null };
let BASE = 25569; // the day number of 1 January 1970, in the date system of the open workbook
export const setBase = old => { BASE = old ? 24107 : 25569; }, base = () => BASE;
export function general(n) { // a number as Excel writes it into text
  if (Number.isInteger(n) && Math.abs(n) < 1e15) return String(n);
  const s = String(+n.toPrecision(15)); return Math.abs(n) >= 1e15 || /e/.test(s) ? null : s;
}
export const asText = x => x.k === 's' ? x.v : x.k === 'n' ? general(x.v) : x.k === 'b' ? (truth(x) ? 'TRUE' : 'FALSE') : x.k === '' ? '' : null;
const truth = x => x.v === true || x.v === '1' || x.v === 'true';
export const valueOf = c => !c || c.v === null ? BLANK : c.k === 'd' ? N((Date.parse(c.v) / 864e5) + BASE) : { k: c.k, v: c.v };
export const trim = s => s.replace(/ +/g, ' ').replace(/^ | $/g, '');
export function toNumber(s) {
  let t = s.replace(/^ +| +$/g, ''), sign = 1, per = 1;
  const round = /^\((.+)\)$/.exec(t); if (round) { t = round[1]; sign = -1; }
  if (/ ?%$/.test(t)) { t = t.replace(/ ?%$/, ''); per = 100; }
  const m = /^([-+]?)(\$?)([-+]?)(.*)$/s.exec(t); if ((m[1] && m[3]) || (round && (m[1] || m[3]))) return null; if (m[1] === '-' || m[3] === '-') sign = -1;
  const d = m[4]; if (!/^(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(d) && !/^\d{1,3}(,\d{3})+(\.\d*)?$/.test(d)) return null;
  return sign * +d.replace(/,/g, '') / per || 0;
}
export function num(v) { // what arithmetic makes of a value
  if (!v || v.k === 'e' || v.k === 'n') return v && v.k === 'n' ? N(v.v, v.rough) : v;
  if (v.k === '') return N(0); if (v.k === 'b') return N(truth(v) ? 1 : 0);
  const n = toNumber(v.v); if (n !== null) return N(n);
  return /\d/.test(v.v) && !/[^\W\d_]/u.test(v.v.replace(/jan|feb|mar|apr|may|june?|july?|aug|sept?|oct|nov|dec|uary|ruary|ch|il|ust|ember|ober|[ap]m|[t e]/gi, '')) ? undefined : E('#VALUE!'); // a date, a time or a fraction in text
}
const rank = v => v.k === 'n' ? 0 : v.k === 's' ? 1 : 2;
export function compare(a, b) { // as Excel puts values in order
  if (a.k === '' && b.k === '') return 0;
  const as = k => k === 's' ? S('') : k === 'b' ? B(false) : N(0); if (a.k === '') a = as(b.k); if (b.k === '') b = as(a.k);
  if (rank(a) !== rank(b)) return rank(a) - rank(b);
  if (a.k === 's') { const p = a.v.toLowerCase(), q = b.v.toLowerCase(); return p === q ? 0 : p.localeCompare(q) || 1; }
  if (a.k === 'b') return truth(a) - truth(b);
  return Math.abs(a.v - b.v) <= 1e-15 * Math.max(Math.abs(a.v), Math.abs(b.v)) ? 0 : a.v - b.v;
}
export const equal = (a, b) => { if (!a || !b) return false; if (a.k === '') a = N(0); if (b.k === '') b = N(0); return a.k === b.k && (a.k === 'n' ? Math.abs(a.v - b.v) <= 1e-12 * Math.max(1, Math.abs(a.v)) : a.k === 'b' ? truth(a) === truth(b) : a.v === b.v); };

// ---- reading
const SHEET = String.raw`(?:(?:'(?:[^']|'')+'|\[\d+\][\p{L}\w.]*|[\p{L}_][\p{L}\w.]*)!)?`;
const REF = new RegExp(String.raw`${SHEET}(?:\$?[A-Z]{1,3}\$?\d{1,7}(?::\$?[A-Z]{1,3}\$?\d{1,7})?|\$?[A-Z]{1,3}:\$?[A-Z]{1,3}|\$?\d{1,7}:\$?\d{1,7})(?![\p{L}\w(.\[!:])`, 'iuy');
const NAME = new RegExp(String.raw`${SHEET}[\p{L}_\\][\p{L}\w.\\]*`, 'uy'), NUMBER = /(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/iy, ERROR = new RegExp(String.raw`${SHEET}(#(?:N\/A|REF!|VALUE!|DIV\/0!|NAME\?|NUM!|NULL!|SPILL!|CALC!))`, 'uy'), OP = /<>|<=|>=|[-+*/^&=<>]/y;
const POWER = { '=': 1, '<>': 1, '<': 1, '>': 1, '<=': 1, '>=': 1, '&': 2, '+': 3, '-': 3, '*': 4, '/': 4, '^': 5 };
export function parse(f) { // null: a way of writing this page does not know
  let i = 0; const all = [], gap = () => { while (/\s/.test(f[i] || '')) i++; }, hit = re => { re.lastIndex = i; const m = re.exec(f); if (m) i = re.lastIndex; return m; }, fail = () => { throw new Error('unread'); };
  function unit() {
    gap(); const from = i, c = f[i]; let m;
    if (c === undefined) fail();
    if (c === '-' || c === '+') { i++; return { t: c === '-' ? 'minus' : 'plus', a: after(unit()) }; }
    if (c === '"') { m = hit(/"((?:[^"]|"")*)"/y); if (!m) fail(); return { t: 'v', v: S(m[1].replace(/""/g, '"')) }; }
    if (c === '(') { i++; const a = level(0); gap(); if (f[i++] !== ')') fail(); return { t: 'in', a }; }
    if (c === '{') { m = hit(/\{(?:[^{}"]|"(?:[^"]|"")*")*\}/y); if (!m) fail(); return { t: 'no' }; }
    if ((m = hit(ERROR))) return { t: 'v', v: E(m[1]) };
    if ((m = hit(REF))) { if (f[i] === '#') { i++; return { t: 'no' }; } return { t: 'ref', x: m[0] }; }
    if ((m = hit(NUMBER))) return { t: 'v', v: N(+m[0]) };
    if (!(m = hit(NAME))) fail();
    if (f[i] === '(') {
      i++; const n = { t: 'call', name: m[0].toUpperCase().replace(/^(?:_XLFN\.|_XLWS\.)+/, ''), start: from, args: [], a: [] }; gap();
      if (f[i] === ')') { i++; n.end = i; all.push(n); return n; }
      for (;;) { gap(); const s = i; let a = { t: 'v', v: BLANK, none: true }; if (f[i] !== ',' && f[i] !== ')') a = level(0); gap(); n.a.push(a); n.args.push(f.slice(s, i).trim()); const z = f[i++]; if (z === ')') break; if (z !== ',') fail(); }
      n.end = i; all.push(n); return n;
    }
    if (f[i] === '[') { let d = 0; do { if (f[i] === "'") i++; else if (f[i] === '[') d++; else if (f[i] === ']') d--; i++; if (i > f.length) fail(); } while (d); }
    const x = f.slice(from, i); return /^true$/i.test(x) ? { t: 'v', v: B(true) } : /^false$/i.test(x) ? { t: 'v', v: B(false) } : { t: 'ref', x };
  }
  const after = n => { for (gap(); f[i] === '%'; gap()) { i++; n = { t: 'per', a: n }; } return n; };
  function level(p) {
    let a = after(unit());
    for (;;) { gap(); OP.lastIndex = i; const m = OP.exec(f); if (!m || POWER[m[0]] <= p) return a; i = OP.lastIndex; a = { t: 'op', op: m[0], a, b: level(POWER[m[0]]) }; }
  }
  try { if (f.length > 8192) return null; const n = level(0); gap(); return i === f.length ? { root: n, calls: all } : null; } catch { return null; }
}

// ---- working it out: w = { book, s, x, look(node, w), reads }
const THIS = /^([\p{L}_\\][\p{L}\w.\\]*)\[(?:\[#This Row\],|@)\[?([^\[\]]+)\]\]?$/u;
export function area(n, w) { // the block of cells a reference stands for
  if (n.t === 'in') return area(n.a, w); if (n.t !== 'ref') return null;
  const row = THIS.exec(n.x), g = row ? resolve(w.book, w.s, `${row[1]}[${row[2]}]`) : resolve(w.book, w.s, n.x); if (!g || !row) return g;
  return w.x.r < g.r1 || w.x.r > g.r2 ? null : { ...g, r1: w.x.r, r2: w.x.r };
}
const cellAt = (s, r, c) => { const y = s.cells.get(key(r, c)); if (y && y.v === null && y.f !== null) return undefined; return { ...valueOf(y), fmt: y?.fmt || '', from: { s, r, c, cell: at(r, c), sheet: s.name } }; };
const bare = v => v && (v.from || v.fmt !== undefined) ? (v.rough ? N(v.v, true) : { k: v.k, v: v.v }) : v;
const exact = n => Number.isSafeInteger(n);
const FN = { // plain functions: every argument worked out first; an error or an unknown ends it
  TRIM: a => S(trim(a[0])), CLEAN: a => S(a[0].replace(/[\x00-\x1f]/g, '')), UPPER: a => S(a[0].toUpperCase()), LOWER: a => S(a[0].toLowerCase()), LEN: a => N(a[0].length), CONCATENATE: a => S(a.join('')), CONCAT: a => S(a.join('')), EXACT: a => B(a[0] === a[1]),
};
const whole = v => { const n = num(v); return n && n.k === 'n' ? Math.trunc(n.v) : n; };
const isErr = v => v && typeof v === 'object';
const rounded = (v, d, f) => { const p = 10 ** Math.abs(d), x = Math.abs(v) * (d < 0 ? 1 / p : p), r = f(+x.toPrecision(15)); return Math.sign(v) * (d < 0 ? r * p : r / p) || 0; };
export function run(n, w) {
  const go = m => run(m, w);
  if (n.t === 'v') return n.v; if (n.t === 'in') return go(n.a); if (n.t === 'no') return undefined;
  if (n.t === 'ref') {
    if (w.each?.n === n) return cellAt(w.each.s, w.each.r, w.each.c);
    let g = area(n, w); if (!g) return undefined;
    if (g.r1 !== g.r2 && g.c1 === g.c2 && !w.x.array && w.x.r >= g.r1 && w.x.r <= g.r2) g = { ...g, r1: w.x.r, r2: w.x.r }; // VLOOKUP(A:A, ...) means this row
    if (g.r1 !== g.r2 || g.c1 !== g.c2) return undefined;
    w.reads?.push(g.s.no + '|' + key(g.r1, g.c1)); return cellAt(g.s, g.r1, g.c1);
  }
  if (n.t === 'plus') return go(n.a);
  if (n.t === 'minus' || n.t === 'per') { const v = num(go(n.a)); return !v || v.k === 'e' ? v : n.t === 'per' ? N(v.v / 100, true) : N(-v.v || 0, v.rough); }
  if (n.t === 'op') {
    const a = go(n.a); if (!a) return undefined; const b = go(n.b); if (!b) return undefined; if (a.k === 'e') return bare(a); if (b.k === 'e') return bare(b);
    if (n.op === '&') { const p = asText(a), q = asText(b); return p === null || q === null || a.rough || b.rough ? undefined : S(p + q); }
    if (POWER[n.op] === 1) { if (a.rough || b.rough) if (a.k === 'n' && b.k === 'n' && a.v !== b.v && Math.abs(a.v - b.v) < 1e-9) return undefined; const c = compare(a, b); return B({ '=': c === 0, '<>': c !== 0, '<': c < 0, '>': c > 0, '<=': c <= 0, '>=': c >= 0 }[n.op]); }
    const x = num(a), y = num(b); if (!x || !y) return undefined; if (x.k === 'e') return x; if (y.k === 'e') return y;
    if (n.op === '/' && y.v === 0) return E('#DIV/0!');
    if ((y.v === 1 && /[*/]/.test(n.op)) || (y.v === 0 && /[-+]/.test(n.op))) return N(x.v, x.rough);
    const r = { '+': x.v + y.v, '-': x.v - y.v, '*': x.v * y.v, '/': x.v / y.v, '^': x.v ** y.v }[n.op]; if (!Number.isFinite(r)) return undefined;
    return N(r, !(exact(x.v) && exact(y.v) && exact(r) && !x.rough && !y.rough));
  }
  if (n.t !== 'call') return undefined;
  const a = n.a, name = n.name; if (['VLOOKUP', 'HLOOKUP', 'XLOOKUP', 'MATCH', 'XMATCH'].includes(name)) return w.look(n, w);
  const test = m => { const v = go(m); if (!v || v.k === 'e') return v; if (v.k === 's') return /^(true|false)$/i.test(v.v) ? B(/^t/i.test(v.v)) : E('#VALUE!'); return B(v.k === 'b' ? truth(v) : v.k === 'n' ? v.v !== 0 : false); };
  if (name === 'IF') { if (a.length < 2) return undefined; const t = test(a[0]); if (!t || t.k === 'e') return t; return truth(t) ? go(a[1]) : a[2] ? go(a[2]) : B(false); }
  if (name === 'IFS') { for (let i = 0; i + 1 < a.length; i += 2) { const t = test(a[i]); if (!t || t.k === 'e') return t; if (truth(t)) return go(a[i + 1]); } return E('#N/A'); }
  if (name === 'SWITCH') { const v = go(a[0]); if (!v || v.k === 'e') return v; let i = 1; for (; i + 1 < a.length; i += 2) { const t = go(a[i]); if (!t || t.k === 'e') return t; if (compare(v, t) === 0) return go(a[i + 1]); } return i < a.length ? go(a[i]) : E('#N/A'); }
  if (name === 'CHOOSE') { const i = whole(go(a[0])); if (i === undefined || isErr(i)) return i; return i >= 1 && i < a.length ? go(a[i]) : E('#VALUE!'); }
  if (name === 'IFERROR' || name === 'IFNA') { const v = go(a[0]); if (!v) return undefined; return v.k === 'e' && (name === 'IFERROR' || v.v === '#N/A') ? (a[1] ? go(a[1]) : N(0)) : v; }
  if (/^IS(NA|ERROR|ERR|NUMBER|TEXT|BLANK|LOGICAL|NONTEXT)$/.test(name)) { const v = go(a[0]); if (!v) return undefined; return B({ ISNA: v.k === 'e' && v.v === '#N/A', ISERROR: v.k === 'e', ISERR: v.k === 'e' && v.v !== '#N/A', ISNUMBER: v.k === 'n', ISTEXT: v.k === 's', ISNONTEXT: v.k !== 's', ISBLANK: v.k === '', ISLOGICAL: v.k === 'b' }[name]); }
  if (name === 'NOT') { const t = test(a[0]); return !t || t.k === 'e' ? t : B(!truth(t)); }
  if (name === 'AND' || name === 'OR') { let r = name === 'AND'; for (const m of a) { if (m.t === 'ref') { const g = area(m, w); if (!g || g.r1 !== g.r2 || g.c1 !== g.c2) return undefined; } const t = test(m); if (!t || t.k === 'e') return t; r = name === 'AND' ? r && truth(t) : r || truth(t); } return B(r); }
  if (name === 'TRUE' || name === 'FALSE') return B(name === 'TRUE'); if (name === 'NA') return E('#N/A');
  if (name === 'ROW' || name === 'COLUMN') { const g = a.length ? area(a[0], w) : { r1: w.x.r, c1: w.x.c, r2: w.x.r, c2: w.x.c }; return g && (name === 'ROW' ? g.r1 === g.r2 : g.c1 === g.c2) ? N((name === 'ROW' ? g.r1 : g.c1) + 1) : undefined; }
  if (name === 'ROWS' || name === 'COLUMNS') { const g = a[0] && area(a[0], w); return g ? N(name === 'ROWS' ? g.r2 - g.r1 + 1 : g.c2 - g.c1 + 1) : undefined; }
  if (name === 'INDEX') {
    const g = a[0] && area(a[0], w); if (!g || a.length < 2 || a.length > 3) return undefined; const rows = g.r2 - g.r1 + 1, cols = g.c2 - g.c1 + 1;
    let r = whole(go(a[1])); if (r === undefined || isErr(r)) return r; let c = a[2] ? whole(go(a[2])) : 1; if (c === undefined || isErr(c)) return c;
    if (!a[2] && rows === 1 && cols > 1) { c = r; r = 1; } if ((r === 0 && rows > 1) || (c === 0 && cols > 1) || r < 0 || c < 0) return undefined; r ||= 1; c ||= 1;
    return r > rows || c > cols ? E('#REF!') : bare(cellAt(g.s, g.r1 + r - 1, g.c1 + c - 1));
  }
  if (name === 'SUM' || name === 'MAX' || name === 'MIN') {
    const l = []; for (const m of a) { const g = m.t === 'ref' ? area(m, w) : null; if (m.t === 'ref' && !g) return undefined;
      if (g) { if ((g.r2 - g.r1 + 1) * (g.c2 - g.c1 + 1) > 2000) return undefined; for (let r = g.r1; r <= g.r2; r++) for (let c = g.c1; c <= g.c2; c++) { const v = cellAt(g.s, r, c); if (!v) return undefined; if (v.k === 'e') return bare(v); if (v.k === 'n') l.push(v.v); } } else { const v = num(go(m)); if (!v || v.k === 'e') return v; l.push(v.v); } }
    return N(name === 'SUM' ? l.reduce((p, q) => p + q, 0) : l.length ? Math[name.toLowerCase()](...l) : 0, true);
  }
  const v = []; for (const m of a) { const x = go(m); if (!x) return undefined; if (x.k === 'e') return bare(x); if (x.rough && name !== 'ROUND' && name !== 'ROUNDUP' && name !== 'ROUNDDOWN' && name !== 'ABS' && name !== 'INT' && name !== 'N') return undefined; v.push(x); }
  if (name === 'VALUE') return v[0].k === 'b' ? E('#VALUE!') : num(v[0]);
  if (name === 'N') return v[0].k === 'n' || v[0].k === 'b' ? num(v[0]) : N(0);
  if (name === 'T') return v[0].k === 's' ? S(v[0].v) : S('');
  if (name === 'INT' || name === 'ABS') { const x = num(v[0]); return !x || x.k === 'e' ? x : name === 'INT' ? (x.rough && Math.abs(x.v - Math.round(x.v)) < 1e-9 ? undefined : N(Math.floor(x.v))) : N(Math.abs(x.v), x.rough); }
  if (/^ROUND(UP|DOWN)?$/.test(name)) { const x = num(v[0]), d = v[1] ? whole(v[1]) : 0; if (!x || x.k === 'e') return x; if (d === undefined || isErr(d)) return d; return N(rounded(x.v, d, name === 'ROUND' ? Math.round : name === 'ROUNDUP' ? Math.ceil : Math.floor), d > 0 || !!x.rough); }
  if (name === 'DATE') { const [y, m, d] = v.map(whole); if ([y, m, d].some(z => z === undefined)) return undefined; const e = [y, m, d].find(isErr); if (e) return e; return y >= 1905 && y < 9999 ? N(Date.UTC(y, m - 1, d) / 864e5 + BASE) : undefined; }
  if (name === 'CHAR' || name === 'UNICHAR') { const c = whole(v[0]); if (c === undefined || isErr(c)) return c; return c > 0 && (c < 128 || (name === 'UNICHAR' ? c < 0xd800 : c === 160)) ? S(String.fromCharCode(c)) : undefined; }
  const t = v.map(asText); if (t.includes(null)) return undefined;
  if (Object.hasOwn(FN, name) && v.length) return FN[name](t);
  if (name === 'TEXT') { const x = v[0].k === 's' ? num(v[0]) : v[0]; if (!/^0+$/.test(t[1] || '')) return undefined; if (!x) return undefined; if (x.k === 'e' || v[0].k === 'b') return S(t[0]); const y = num(x); return Number.isInteger(y.v) && y.v >= 0 ? S(general(y.v).padStart(t[1].length, '0')) : undefined; }
  if (name === 'SUBSTITUTE') { if (v.length === 3) return S(t[1] === '' ? t[0] : t[0].split(t[1]).join(t[2])); return undefined; }
  if (name === 'LEFT' || name === 'RIGHT' || name === 'MID') {
    const c = v.slice(1).map(whole); if (c.some(z => z === undefined)) return undefined; const e = c.find(isErr); if (e) return e; if (c.some(z => z < 0) || (name === 'MID' && (c.length < 2 || c[0] < 1))) return E('#VALUE!');
    return S(name === 'LEFT' ? t[0].slice(0, c[0] ?? 1) : name === 'RIGHT' ? (c[0] === 0 ? '' : t[0].slice(-(c[0] ?? 1))) : t[0].substr(c[0] - 1, c[1]));
  }
  return undefined;
}
