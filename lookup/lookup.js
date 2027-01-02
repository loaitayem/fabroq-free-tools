/* (c) 2026 FABROQ LLC. Terms of use: https://loaitayem.github.io/fabroq-free-tools/terms/ */
// Works out every VLOOKUP, HLOOKUP, XLOOKUP, MATCH and XMATCH of a workbook again and says why a search missed or took the wrong row.
import { openBook, resolve, at, key, colName, colNo, rangeName, outside, shift } from './book.js';
import { N, S, general, asText, valueOf, trim, toNumber, num, compare, equal, setBase, base, parse, run, area } from './formula.js';
import { makeRepair } from './repair.js';
const WANT = new Set(['VLOOKUP', 'HLOOKUP', 'XLOOKUP', 'MATCH', 'XMATCH']), FIND = /\b(VLOOKUP|HLOOKUP|XLOOKUP|XMATCH|MATCH)\(/gi;
const LAST = 1048575;

// ---- one searched column (or row), with everything needed to find a value in it
const ODD = /[\u00a0\u1680\u2000-\u200a\u202f\u205f\u3000\t\r\n]/g, GHOST = /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f\u00ad\u200b-\u200f\u202a-\u202e\u2060-\u2064\ufeff]/g;
const LIKE = new Map([...'АВЕКМНОРСТХІЈЅаеорсухіјѕΑΒΕΖΗΙΚΜΝΟΡΤΥΧο'].map((c, i) => [c, 'ABEKMHOPCTXIJSaeopcyxijsABEZHIKMNOPTYXo'[i]]));
const spaces = s => trim(s.replace(ODD, ' ')), ghosts = s => s.replace(GHOST, ''), looks = s => [...s.normalize('NFKC').replace(/[\u2010-\u2015\u2212\ufe63\uff0d]/g, '-').replace(/[\u2018\u2019\u201b\u2032\u00b4`]/g, "'").replace(/[\u201c\u201d\u2033]/g, '"')].map(c => LIKE.get(c) ?? c).join('');
const canon = s => spaces(looks(spaces(ghosts(s)))).toLowerCase();
const loose = s => { const t = canon(s).replace(/^([-+(]?)[$€£]\s*/, '$1'), n = /^0*\d+$/.test(t) && t.length < 16 ? +t : toNumber(t); return n === null ? null : general(n); };
const serial = (y, m, d) => { const t = Date.UTC(y, m - 1, d), u = new Date(t); return u.getUTCMonth() === m - 1 && u.getUTCDate() === d && y > 1904 ? t / 864e5 + base() : null; };
const MON = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const SLASH = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})(?: .*)?$/;
function orderOf(L) { // day first or month first: only a day above 12 can tell
  if (L.order !== undefined) return L.order; let d = 0, m = 0;
  for (const x of L.cells) if (x.k === 's') { const p = SLASH.exec(canon(x.v)); if (p) { if (+p[1] > 12) d++; if (+p[2] > 12) m++; } }
  return L.order = d && !m ? 'dmy' : m && !d ? 'mdy' : '';
}
function dates(s, order) { // every day a text could mean
  const t = canon(s), out = new Set(), add = v => v !== null && out.add(v); let m;
  if ((m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[t ].*)?$/.exec(t))) add(serial(+m[1], +m[2], +m[3]));
  else if ((m = SLASH.exec(t))) { const y = m[3].length === 2 ? (+m[3] < 30 ? 2000 : 1900) + +m[3] : +m[3]; if (order !== 'dmy') add(serial(y, +m[1], +m[2])); if (order !== 'mdy') add(serial(y, +m[2], +m[1])); }
  else if ((m = /^(\d{1,2})[- ]([a-z]{3})[a-z]*\.?[- ,]+(\d{4})$/.exec(t)) && MON.includes(m[2])) add(serial(+m[3], MON.indexOf(m[2]) + 1, +m[1]));
  else if ((m = /^([a-z]{3})[a-z]*\.? (\d{1,2}),? (\d{4})$/.exec(t)) && MON.includes(m[1])) add(serial(+m[3], MON.indexOf(m[1]) + 1, +m[2]));
  return [...out];
}
const exactKey = v => v.k === 's' ? 's' + v.v.toLowerCase() : v.k === 'n' ? 'n' + (v.v || 0) : v.k === 'b' ? 'b' + asText(v) : null;
function line(s, across, i) {
  const id = (across ? 'r' : 'c') + i, all = s.lines ??= new Map(); let L = all.get(id); if (L) return L;
  const cells = []; for (const x of s.cells.values()) if ((across ? x.r : x.c) === i && x.v !== null) cells.push(x);
  cells.sort((a, b) => a.r - b.r || a.c - b.c);
  const put = (m, k, x) => { if (k === null || k === undefined) return; const l = m.get(k); if (l) l.push(x); else m.set(k, [x]); };
  L = { cells, pos: x => across ? x.c : x.r, exact: new Map() };
  for (const x of cells) put(L.exact, exactKey(valueOf(x)), x);
  L.more = () => { // only built when something is missing
    if (L.near) return L; L.near = new Map(); L.bare = new Map(); L.days = new Map(); L.dayNo = new Map();
    for (const x of cells) {
      const v = valueOf(x), t = v.k === 's' || v.k === 'n' || v.k === 'b' ? asText(v) : null;
      if (t !== null && t !== '') { put(L.near, canon(t), x); put(L.bare, loose(t), x); }
      if (v.k === 's') for (const d of dates(v.v, orderOf(L))) put(L.days, d, x); else if (v.k === 'n') put(L.dayNo, Math.floor(v.v), x);
    }
    return L;
  };
  all.set(id, L); return L;
}
const wild = t => /[*?~]/.test(t), meant = t => t.replace(/~([*?~])/g, '$1');
const pattern = t => { // * any text, ? one character, ~ the next character as it stands
  const P = []; t = t.toLowerCase(); for (let i = 0; i < t.length; i++) { if (t[i] === '~' && i + 1 < t.length) P.push([t[++i]]); else if (t[i] === '*') { if (P[P.length - 1] !== '*') P.push('*'); } else P.push(t[i] === '?' ? '?' : [t[i]]); }
  return { test: s => { s = s.toLowerCase(); let i = 0, j = 0, star = -1, from = 0; while (i < s.length) { if (j < P.length && P[j] !== '*' && (P[j] === '?' || P[j][0] === s[i])) { i++; j++; } else if (P[j] === '*') { star = j++; from = i; } else if (star >= 0) { j = star + 1; i = ++from; } else return false; } while (P[j] === '*') j++; return j === P.length; } };
};
function find(L, v, a, b, wilds) { // the rows between a and b that Excel's exact search accepts, first one first
  if (v.k === 's' && wilds && wild(v.v)) { const p = pattern(v.v); return L.cells.filter(x => x.k === 's' && L.pos(x) >= a && L.pos(x) <= b && p.test(x.v)); }
  const k = exactKey(v.k === '' ? N(0) : v); return k === null ? [] : (L.exact.get(k) || []).filter(x => L.pos(x) >= a && L.pos(x) <= b);
}

// ---- why two values that look alike are not the same
export function differ(a, b) {
  const why = []; if (a.k !== b.k) why.push('type');
  const A = asText(a), B = asText(b); if (A === null || B === null) return why;
  const steps = { hidden: ghosts, space: spaces, look: looks };
  const run = skip => [A, B].map(t => { for (const [n, f] of [...Object.entries(steps), ...Object.entries(steps)]) if (n !== skip) t = f(t); return t.toLowerCase(); });
  for (const n of Object.keys(steps)) { const [p, q] = run(n); if (p !== q) why.push(n); }
  return why;
}
function apart(a, b) { // one slip of the finger: a letter changed, dropped, added or swapped
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0; while (i < a.length && a[i] === b[i]) i++;
  let x = a.length, y = b.length; while (x > i && y > i && a[x - 1] === b[y - 1]) { x--; y--; }
  const p = a.slice(i, x), q = b.slice(i, y), turned = p.length === 2 && q.length === 2 && p[0] === q[1] && p[1] === q[0]; if (/\d/.test(p + q)) return turned && a.length > 5;
  return (p.length <= 1 && q.length <= 1) || turned;
}
function beside(q, asked) { // the same value in the other columns (or rows) of the range: the nearest one, its first cell
  const { s, across, g, a, b } = q, all = s.values ??= { c: new Map(), r: new Map() }, by = across ? all.r : all.c, k = exactKey(q.v); if (k === null) return null;
  if (!by.size) { // every value of the sheet once, by column (or row), each in its order
    for (const x of [...s.cells.values()].filter(x => x.v !== null).sort((x, y) => x.r - y.r || x.c - y.c)) { const e = exactKey(valueOf(x)), i = across ? x.r : x.c; if (e === null) continue; let m = by.get(e); if (!m) by.set(e, m = new Map()); const l = m.get(i); if (l) l.push(x); else m.set(i, [x]); }
  }
  const from = across ? g.r1 : g.c1, to = across ? g.r2 : g.c2, lines = by.get(k); let best = null;
  for (const [i, l] of lines || []) if (i > from && i <= to && (!best || i < best.i)) {
    let lo = 0, hi = l.length; while (lo < hi) { const m = (lo + hi) >> 1; if (q.L.pos(l[m]) < a) lo = m + 1; else hi = m; }
    while (lo < l.length && q.L.pos(l[lo]) <= b && asked(l[lo])) lo++;
    if (lo < l.length && q.L.pos(l[lo]) <= b) best = { i, x: l[lo] };
  }
  return best && best.x;
}
function reason(q) { // q: one search that missed
  const { v, L, a, b } = q, t = asText(v), isIn = x => L.pos(x) >= a && L.pos(x) <= b, first = l => (l || []).find(isIn), asked = x => L.asked?.has(key(x.r, x.c));
  if (v.k === '' || t === '') return { why: ['blank'] };
  const M = L.more(); let x;
  if (v.k === 'n' && (x = L.cells.find(y => isIn(y) && y.k === 'n' && y.v !== v.v && Math.abs(y.v - v.v) <= Math.max(1e-12, 1e-9 * Math.abs(v.v))))) return { why: ['round'], x };
  if (t !== null) {
    if (v.k === 's' && q.wilds && /~/.test(v.v) && (x = L.cells.find(y => isIn(y) && y.k === 's' && y.v.toLowerCase() === v.v.toLowerCase()))) return { why: ['tilde'], x };
    if ((x = first(M.near.get(canon(t))))) { const w = differ(v, valueOf(x)); if (w.length) return { why: w, x }; }
    if (v.k === 's') {
      const mine = dates(v.v, q.order), l = mine.map(d => (M.dayNo.get(d) || []).find(y => isIn(y) && y.fmt === 'date')).filter(Boolean); if (l.length) return { why: ['date'], x: l[0], either: l[1] };
      if (mine.length === 1 && (x = (M.days.get(mine[0]) || []).find(y => isIn(y) && dates(y.v, orderOf(L)).length === 1))) return { why: ['date'], x };
    }
    if (v.k === 'n' && v.fmt === 'date') {
      if ((x = first(M.days.get(Math.floor(v.v))))) return { why: ['date'], x };
      if ((x = (M.dayNo.get(Math.floor(v.v)) || []).find(y => isIn(y) && y.fmt === 'date'))) return { why: ['time'], x };
    }
    const z = v.k === 'b' ? null : loose(t); if (z !== null && (x = first(M.bare.get(z)))) { const p = canon(t), r = canon(asText(valueOf(x))); return { why: [/^0\d/.test(p) || /^0\d/.test(r) ? 'zeros' : 'written', ...(v.k !== x.k ? ['type'] : [])], x }; }
  }
  const same = find(L, v, 0, LAST, false).find(y => !isIn(y) && !asked(y)); if (same) return { why: ['outside'], x: same };
  const there = q.g && t !== null && q.width > 1 ? beside(q, asked) : null;
  if (there && (v.k === 's' ? t.length > 1 : v.k === 'n' && Math.abs(v.v) >= 1000)) return { why: ['column'], x: there };
  if (v.k === 's' && t.trim().length >= 5) { const c = canon(t), l = []; for (const [k, xs] of M.near) if (Math.abs(k.length - c.length) < 2 && apart(c, k)) { const y = first(xs); if (y && y.k === 's') l.push(y); } if (l.length === 1) return { why: ['near'], x: l[0] }; }
  // a small number, one letter or TRUE can stand in another column by chance: it is named there, never counted as the cause
  return there ? { why: ['absent'], x: there } : { why: ['absent'] };
}

// ---- reading one call
function plan(n, w) { // n: the call as it was read, w: the cell it sits in
  const a = n.args, fn = n.name, { book, s } = w, reads = [], v = run(n.a[0], { ...w, reads });
  if (/\[\d+\]|\[[^\]]+\.xl\w+\]/i.test(a[1] || '')) return { no: 'other' };
  if (!v || v.rough || a.length < 2) return { no: 'key' };
  if (fn === 'MATCH' && n.a[1]?.t === 'call' && n.a[1].name === 'INDEX') return cleaned(n, v, w);
  const g = area(n.a[1], w); if (!g) return { no: 'range' };
  const flag = (i, none) => { if (!n.a[i]) return none; if (n.a[i].none) return 0; const y = run(n.a[i], w), z = y && num(y); return z && z.k === 'n' ? z.v : null; };
  const q = { fn, v, g, s: g.s, from: v.from, args: a, start: n.start, end: n.end, reads };
  let mode, way = 1;
  if (fn === 'VLOOKUP' || fn === 'HLOOKUP') {
    q.across = fn === 'HLOOKUP'; mode = flag(3, 1); if (mode === null) return { no: 'mode' }; mode = mode ? 1 : 0; q.said = a.length > 3; q.wilds = true;
    const i = flag(2, null); q.index = i === null ? null : Math.trunc(i);
    q.width = q.across ? g.r2 - g.r1 + 1 : g.c2 - g.c1 + 1;
    if (q.index === null || q.index < 1 || q.index > q.width) return { no: 'index' };
  } else {
    if (g.r1 !== g.r2 && g.c1 !== g.c2) return { no: 'range' };
    q.across = g.r1 === g.r2 && g.c1 !== g.c2; q.width = 1;
    if (fn === 'XLOOKUP') { mode = flag(4, 0); way = flag(5, 1); q.back = n.a[2] && area(n.a[2], w); if (n.a[3] && !n.a[3].none) q.told = n.a[3]; }
    else { mode = flag(2, fn === 'MATCH' ? 1 : 0); if (fn === 'XMATCH') way = flag(3, 1); q.said = a.length > 2; }
    q.wilds = fn === 'MATCH' || mode === 2; if (fn !== 'MATCH' && mode === 2) mode = 0;
    if ((way || 1) !== 1 && way !== -1) return { no: 'other' }; q.last = way === -1; // 2 and -2 trust the list to be in order
    if (mode !== 0 && !(fn === 'MATCH' && mode === 1)) return { no: 'mode' };
  }
  q.order = v.from ? orderOf(line(v.from.s, false, v.from.c)) : ''; q.mode = mode; q.a = q.across ? g.c1 : g.r1; q.b = q.across ? g.c2 : g.r2; q.L = line(g.s, q.across, q.across ? g.r1 : g.c1);
  const asked = q.L.asked ??= new Set(); for (const r of reads) { const [no, k] = r.split('|'); if (+no === g.s.no) asked.add(+k); } // cells that ask are not part of the list
  const take = (s, r, c) => { const y = s.cells.get(key(r, c)); return y && y.v === null ? null : valueOf(y); };
  q.at = y => { // the answer Excel takes from the row of y
    if (fn === 'MATCH' || fn === 'XMATCH') return N(q.L.pos(y) - q.a + 1);
    if (fn === 'XLOOKUP') { const r = q.back; if (!r || (q.across ? r.r1 !== r.r2 : r.c1 !== r.c2)) return null; const d = q.L.pos(y) - q.a; return q.across ? take(r.s, r.r1, r.c1 + d) : take(r.s, r.r1 + d, r.c1); }
    return q.across ? take(g.s, g.r1 + q.index - 1, y.c) : take(g.s, y.r, g.c1 + q.index - 1);
  };
  return q;
}
const fixed = m => m.t === 'v' || m.t === 'ref' || (m.t === 'call' && !/^(ROW|COLUMN)S?$/.test(m.name) && m.a.every(fixed)); // nothing in it depends on the row it sits in
function cleaned(n, v, w) { // each cell of the list goes through the same functions first
  const [inner, zero] = n.a[1].a, nought = m => { const y = m && run(m, w); return !!y && y.k === 'n' && y.v === 0; }, refs = [], walk = m => { if (m?.t === 'ref') refs.push(m); else if (m?.t === 'call') m.a.forEach(walk); }; walk(inner);
  const g = refs.length === 1 && area(refs[0], w); if (!g || (g.r1 !== g.r2 && g.c1 !== g.c2) || !nought(zero) || !nought(n.a[2]) || (v.k === 's' && wild(v.v))) return { no: 'range' };
  const across = g.r1 === g.r2 && g.c1 !== g.c2, L = line(g.s, across, across ? g.r1 : g.c1), q = { fn: 'MATCH', v, g, s: g.s, done: { k: 'e', v: '#N/A' } };
  if (v.k === 'e') { q.done = { k: 'e', v: v.v }; return q; }
  if (v.k === 's' && fixed(inner)) { // the same list for every row of a fill: clean it once
    const a = across ? g.c1 : g.r1, b = across ? g.c2 : g.r2, id = [a, b, n.a[1].args[0]].join('|'), all = L.tidy ??= new Map(); let T = all.get(id);
    if (!T) { T = { first: new Map(), stop: false }; for (const y of L.cells) { const p = L.pos(y); if (p < a || p > b) continue; const u = run(inner, { ...w, each: { n: refs[0], s: g.s, r: y.r, c: y.c } }); if (!u) { T.stop = true; break; } if (u.k === 's' && !T.first.has(u.v.toLowerCase())) T.first.set(u.v.toLowerCase(), y); } all.set(id, T); }
    const y = T.first.get(v.v.toLowerCase()); if (y) { q.first = y; q.done = N(L.pos(y) - a + 1); } return y || !T.stop ? q : { no: 'range' };
  }
  for (const y of L.cells) { const p = L.pos(y); if (p < (across ? g.c1 : g.r1) || p > (across ? g.c2 : g.r2)) continue; const u = run(inner, { ...w, each: { n: refs[0], s: g.s, r: y.r, c: y.c } }); if (!u) return { no: 'range' }; if (u.k === v.k && compare(u, v) === 0) { q.first = y; q.done = N(p - (across ? g.c1 : g.r1) + 1); break; } }
  return q;
}
const steps = q => q.L.cells.filter(y => q.L.pos(y) >= q.a && q.L.pos(y) <= q.b && y.k === (q.v.k || 'n'));
function inOrder(q) { const id = `${q.a}|${q.b}|${q.v.k || 'n'}`, m = q.L.sorted ??= new Map(); let r = m.get(id); if (!r) { const l = steps(q); m.set(id, r = { l, ok: l.every((y, i) => !i || compare(valueOf(y), valueOf(l[i - 1])) >= 0) }); } return r; }
function look(n, w) { // what one lookup gives; every one that Excel had to work out is kept in w.seen
  const q = plan(n, w); w.seen.set(n, q); if (q.no) return undefined; if (q.done) return q.done;
  if (q.v.k === 'e') { q.idle = true; return { k: 'e', v: q.v.v }; }
  if (q.mode === 0) {
    const hits = q.hits = find(q.L, q.v, q.a, q.b, q.wilds); q.first = q.last ? hits[hits.length - 1] : hits[0];
    return q.first ? q.at(q.first) ?? undefined : q.told ? run(q.told, w) : { k: 'e', v: '#N/A' };
  }
  const { l, ok } = inOrder(q); q.hits = find(q.L, q.v, q.a, q.b, true); if (!ok || (q.v.k === 's' && wild(q.v.v))) return undefined;
  const v = q.v.k === '' ? N(0) : q.v; let lo = 0, hi = l.length; while (lo < hi) { const m = (lo + hi) >> 1; if (compare(valueOf(l[m]), v) <= 0) lo = m + 1; else hi = m; }
  q.step = l[lo - 1] || null; q.gives = q.step ? q.at(q.step) : { k: 'e', v: '#N/A' }; return q.gives ?? undefined;
}

const SHEET = /^((?:'(?:[^']|'')+'|[\p{L}_][\p{L}\w.]*)!)/u;
const repair = makeRepair({ asText, general, valueOf, num, trim, find, wild, canon, looks, serial, base, equal, ODD, GHOST, N, S, key, colName, colNo, at, outside, sheetOf: s => (SHEET.exec(s) || [, ''])[1] });

const searched = q => rangeName({ ...q.g, ...(q.across ? { r2: q.g.r1 } : { c2: q.g.c1 }) }); // the cells this very formula searches

const edge = q => { // where the range of the formula ends, and how it would read one row (or column) longer: only where the formula names these very cells
  const { g, across } = q, end = across ? g.c2 : g.r2; if (end >= (across ? 16383 : LAST)) return null;
  const from = rangeName(g), to = rangeName(across ? { ...g, c2: end + 1 } : { ...g, r2: end + 1 }), said = new RegExp(`(?<![\\w.])${from}(?![\\w(])`, 'i').test(q.x.f.replace(/\$/g, ''));
  return { end: across ? colName(end) : end + 1, cell: across ? at(g.r1, end + 1) : at(end + 1, g.c1), from, to: said ? to : '' };
};

// one fill, one group: every reference as a distance
const relative = (f, x) => outside(f, p => p.replace(/(?<![\w.$])(\$?)([A-Z]{1,3})(\$?)(\d{1,7})(?![\w(!.])/g, (_, d, c, e, r) => `${d ? c : `<${colNo(c) - x.c}>`}${e ? r : `<${+r - 1 - x.r}>`}`));

const BRANCH = /\b(?:IFERROR|IFNA|IF|IFS|SWITCH|CHOOSE|ISNA|ISERROR|ISNUMBER|ISERR|ISTEXT|ERROR\.TYPE|TYPE|AGGREGATE|COUNT|COUNTA|SUMPRODUCT|LET|LAMBDA|MAP|REDUCE|BYROW|FILTER|VSTACK|HSTACK)\(/i, SOFT = ['absent', 'near', 'blank', 'below'];

export function checkLookups(bytes) {
  const o = openBook(bytes); if (!o.ok) return o;
  const { book } = o, groups = new Map(), skip = { key: [], range: [], mode: [], index: [], other: [], old: [], deep: [], many: [], unsure: [] }, records = []; let total = 0, noResult = 0, found = 0, idle = 0;
  setBase(book.old);
  for (const s of book.sheets) for (const x of s.cells.values()) { // first: work every formula out
    if (!x.f || !/LOOKUP|MATCH/i.test(x.f)) continue;
    const f = parse(x.f), nodes = f ? f.calls.filter(n => WANT.has(n.name)) : [], n = f ? nodes.length : (x.f.replace(/"(?:[^"]|"")*"|'(?:[^']|'')*'/g, '').match(FIND) || []).length; if (!n) continue;
    total += n; const cell = `${s.name}!${at(x.r, x.c)}`, all = (k, m = n) => { for (let i = 0; i < m; i++) skip[k].push(cell); };
    if (x.v === null) { noResult += n; continue; }
    if (!f) { all('deep'); continue; }
    if (x.v === '#NAME?' && nodes.some(y => /^X/.test(y.name))) { all('old'); continue; } // an Excel older than XLOOKUP
    if (x.array && /:/.test(x.array)) { all('many'); continue; }
    const w = { book, s, x, look, seen: new Map() }, result = run(f.root, w); records.push({ s, x, f, nodes, seen: w.seen, result, all, cell });
  }
  const isNA = x => x.k === 'e' && x.v === '#N/A';
  for (const { s, x, f, nodes, seen, result, all, cell } of records) { // then: only speak where that ends at Excel's own answer
    const saved = { k: x.k, v: x.v }, whole = nodes.length === 1 && (f.root === nodes[0] || (f.root.t === 'plus' && f.root.a === nodes[0])), known = result !== undefined, near = whole && seen.get(nodes[0])?.mode === 1;
    if (known && !equal(result, saved) && !near) { all('unsure'); continue; }
    const branch = !known && !whole && BRANCH.test(x.f), keep = [];
    for (const n of nodes) {
      const q = seen.get(n); if (!q) { if (known) idle++; else skip.deep.push(cell); continue; }
      if (q.no) { skip[q.no].push(cell); continue; } if (q.idle) { idle++; continue; }
      q.x = x; q.whole = whole;
      if (q.mode === 0) {
        if (!known && branch) { skip.deep.push(cell); continue; }
        if (!known && (q.first ? isNA(x) : !isNA(x))) { skip.unsure.push(cell); continue; }
        if (!q.first) { q.r = reason(q); q.silent = x.k !== 'e'; }
        else {
          const { hits, v } = q, hit = q.first; q.hit = hit; const own = v.k === 's' ? hits.filter(y => [v.v, meant(v.v)].some(t => y.v.toLowerCase() === t.toLowerCase())) : hits;
          if (v.k === 's' && q.wilds && wild(v.v) && q.from && !own.includes(hit)) q.wrong = { kind: 'wild', x: hit, right: own[0] || q.L.cells.find(y => q.L.pos(y) >= q.a && q.L.pos(y) <= q.b && y.k === 's' && y.v.toLowerCase() === v.v.toLowerCase()) || null };
          else if (hits.length > 1 && !(v.k === 's' && wild(v.v) && q.wilds)) { const p = q.at(hit), other = hits.find(y => y !== hit && p && q.at(y) && !equal(q.at(y), p)); if (other && q.fn !== 'MATCH' && q.fn !== 'XMATCH') q.twice = { hits, p, other, o: q.at(other) }; }
        }
      } else { // nearest match, often by accident
        if (!near && !(known && q.step !== undefined)) { skip.mode.push(cell); continue; }
        const now = near ? saved : q.gives, { hits } = q, { ok, l } = inOrder(q), right = hits.find(y => equal(q.at(y), now)); q.now = now;
        if (now.k === 'e' && now.v !== '#N/A') { skip.unsure.push(cell); continue; }
        if (right) q.hit = right;
        else if (hits.length) { if (now.k === 'e') q.r = { why: ['unsorted'], x: hits[0] }; else if (q.at(hits[0])) q.wrong = { kind: 'nearest', now, right: hits[0], should: q.at(hits[0]) }; else { skip.mode.push(cell); continue; } }
        else {
          const v = q.v.k === '' ? N(0) : q.v, low = ok && l.length && compare(v, valueOf(l[0])) < 0;
          if (q.v.k === 'n' && ok && now.k !== 'e') { if (q.step && equal(q.gives, now)) q.band = true; else { skip.unsure.push(cell); continue; } } // a price band or a tax table: meant that way
          else if (q.v.k === '' || now.k === 'e') { q.r = reason(q); q.silent = x.k !== 'e'; if (low && q.r.why[0] === 'absent') q.r = { why: ['below'], x: l[0] }; }
          else { const r = reason(q), is = SOFT.includes(r.why[0]) ? null : r.x, should = is && !['column', 'outside'].includes(r.why[0]) ? q.at(is) : null; q.wrong = { kind: 'guess', now, why: r.why, x: r.x, right: is, should, lucky: !!should && equal(should, now), sorted: ok }; }
        }
      }
      keep.push(q);
    }
    // one value searched in two lists: missing from one is no fault when the other has it
    const got = q => q.hit && !q.wrong, key0 = q => q.args[0].replace(/\s/g, ''), shown = keep.filter(q => { const twin = keep.filter(p => p !== q && key0(p) === key0(q)); return !(q.r && (twin.some(got) || (SOFT.includes(q.r.why[0]) && twin.some(p => p.r && !SOFT.includes(p.r.why[0]))))); });
    found += keep.length - shown.length;
    for (const q of shown) {
      if (!q.r && !q.wrong) found++;
      const sig = [s.no, relative(x.f, x), q.fn, ...q.args.map(t => relative(t, x))].join('|');
      let G = groups.get(sig); if (!G) groups.set(sig, G = { sheet: s, fn: q.fn, by: new Map(), per: new Map(), cells: new Map(), same: [s.no, q.fn, q.mode, relative(q.args[0], x), relative(q.args[1], x)].join('|') });
      const id = q.from && q.mode === 0 ? `${q.from.s.no}|${q.from.r}|${q.from.c}|${q.s.no}|${q.g.r1}|${q.g.c1}|${q.g.r2}|${q.g.c2}` : `${x.r}|${x.c}`; G.cells.set(key(x.r, x.c), x); if (!G.per.has(key(x.r, x.c))) G.per.set(key(x.r, x.c), q);
      const had = G.by.get(id); if (!had) { G.by.set(id, q); q.cells = new Set([at(x.r, x.c)]); } else { had.cells.add(at(x.r, x.c)); if (!had.twice && q.twice) had.twice = q.twice; }
    }
  }
  const out = [], merged = new Map();
  const changed = { on: new Map(), leans: new Map(), spans: new Map() }; // the cells any repair of this page may change
  for (const G of groups.values()) if ([...G.by.values()].some(q => (q.r && !SOFT.includes(q.r.why[0])) || q.wrong)) changed.on.set(G.sheet, [...(changed.on.get(G.sheet) || []), ...G.cells.values()]);
  for (const G of groups.values()) {
    G.all = [...G.by.values()]; const xs = [...G.cells.values()], r1 = xs.reduce((m, x) => Math.min(m, x.r), LAST), r2 = xs.reduce((m, x) => Math.max(m, x.r), 0), c1 = xs.reduce((m, x) => Math.min(m, x.c), LAST), c2 = xs.reduce((m, x) => Math.max(m, x.c), 0); G.cols = c2 - c1 + 1;
    const solid = xs.length === (r2 - r1 + 1) * (c2 - c1 + 1), open = G.all.every(q => q.v.k === 's' && q.wilds && /[*?]/.test(q.v.v));
    if (open) for (const q of G.all) if (q.wrong?.kind === 'wild' && !q.wrong.right) { q.wrong = null; found++; } // a search box where * is typed on purpose
    const loose = q => q.wrong?.kind === 'guess' && q.wrong.sorted && !q.wrong.x, hits = G.all.filter(q => q.hit && !q.wrong).length;
    if (G.all.some(loose) && G.all.every(q => loose(q) || q.band || (q.hit && !q.wrong) || (q.r && q.r.why[0] === 'below')) && (G.all[0].said || hits * 2 < G.all.length)) for (const q of G.all) if (loose(q)) { q.wrong = null; q.band = true; found++; } // steps on a sorted list: meant that way
    const show = v => v && { k: v.k, v: v.v, text: v.k === 'n' || v.k === 's' || v.k === 'b' ? asText(v) ?? String(v.v) : v.k === '' ? '' : String(v.v), fmt: v.fmt || '' };
    const place = y => y && { cell: at(y.r, y.c), row: y.r + 1, ...show({ ...valueOf(y), fmt: y.fmt }) };
    const item = q => ({ formula: at(q.x.r, q.x.c), cells: [...q.cells], key: show(q.v), from: q.from && { cell: q.from.cell, sheet: q.from.sheet }, silent: !!q.silent, why: q.r?.why, x: place(q.r?.x), either: place(q.r?.either), across: !!q.across, listSheet: q.s.name, range: searched(q), edge: edge(q) });
    const missed = G.all.filter(q => q.r), wrong = G.all.filter(q => q.wrong), twice = G.all.filter(q => q.twice); if (!missed.length && !wrong.length && !twice.length) continue;
    const kinds = new Map(); for (const q of missed) { const k = q.r.why.join('+'); if (!kinds.has(k)) kinds.set(k, []); kinds.get(k).push(item(q)); }
    const q0 = G.all[0], slid = G.all.some(q => q.a !== q0.a), able = missed.filter(q => !SOFT.includes(q.r.why[0]));
    G.calls = parse(q0.x.f).calls.filter(n => n.name === q0.fn && n.args.join() === q0.args.join()).map(n => [n.start, n.end]).sort((a, b) => b[0] - a[0]);
    let fix = repair(G), exact = null;
    const settle = f => { // the very formula, worked out in every cell it goes into: null when one row would end wrong, or a cell it reads would change with it
      const rows = [], core = f.core; delete f.core; let known = true; const calc = (x, t) => { const n = parse(shift(t, x.r - q0.x.r, x.c - q0.x.c)), w = { book, s: G.sheet, x, look, seen: new Map() }; return { n, w, v: n ? run(n.root, w) : undefined }; };
      for (const x of xs.sort((p, q) => p.r - q.r || p.c - q.c)) {
        const q = G.per.get(key(x.r, x.c)), { n, w, v } = calc(x, f.formula.slice(1)), one = calc(x, core), hit = [...one.w.seen.values()].map(p => p.first).find(Boolean), was = { k: x.k, v: x.v };
        const old = parse(x.f), at0 = { book, s: G.sheet, x }; if (n && (moves(n.root, at0, changed) || (old && moves(old.root, at0, changed)))) return null;
        const why = q.r?.why || q.wrong?.why, aim = q.r ? !SOFT.includes(why[0]) && q.r.x : q.wrong?.right, fair = (q.hit && !q.wrong) || q.band; // a price band is right as it is
        if ((f.both || f.beside) && (q.index !== q0.index || q.last !== q0.last || q.mode !== q0.mode || q.wilds !== q0.wilds)) return null; // each row searches in a way of its own, and this formula has one way for all
        if (fair && ((v && !equal(v, was)) || (one.v && !equal(one.v, q.band ? q.gives : q.at(q.hit) ?? undefined)))) return null;
        if (!fair && one.v && (one.v.k !== 'e' || one.v.v !== '#N/A')) { // it finds a row now: the one that was meant, and there the column this very cell asks for
          const twin = hit && (hit === aim || (aim && canon(asText(valueOf(hit)) ?? '') === canon(asText(q.v) ?? '')));
          if (!twin || (/^[VH]/.test(q.fn) && !equal(one.v, q.at(hit) ?? undefined))) return null;
        }
        if (!v || !one.v) { known = false; continue; }
        const dress = u => show({ ...(u.k === '' ? N(0) : { k: u.k, v: u.v }), fmt: x.fmt });
        rows.push({ cell: at(x.r, x.c), key: show(q.v), from: q.from && { cell: q.from.cell, sheet: q.from.sheet }, was: dress(was), will: dress(v), hit: place(hit), why, x: place(q.r?.x || q.wrong?.x || q.wrong?.right), listSheet: q.s.name });
      }
      f.checked = known; if (known && G.all.every(q => q.whole && !q.told)) f.preview = rows;
      return f;
    };
    if (fix) fix = settle(fix);
    if (!fix && wrong.some(q => q.wrong.kind !== 'wild') && (q0.fn === 'VLOOKUP' || q0.fn === 'HLOOKUP' || q0.fn === 'MATCH')) { const a = [...q0.args], n = q0.fn === 'MATCH' ? 2 : 3; a[n] = n === 2 ? '0' : 'FALSE'; let f = q0.x.f; for (const [p, e] of G.calls) f = f.slice(0, p) + `${q0.fn}(${a.join(',')})` + f.slice(e); exact = settle({ core: `${q0.fn}(${a.join(',')})`, formula: '=' + f.replace(/_xlfn\.|_xlws\./gi, ''), cell: at(q0.x.r, q0.x.c) }); }
    const g = {
      sheet: G.sheet.name, fn: G.fn, head: G.cols === 1 ? above(G.sheet, q0.x) : '', first: at(r1, c1), last: at(r2, c2), solid, cells: xs.length, columns: G.cols, formula: '=' + q0.x.f.replace(/_xlfn\.|_xlws\./gi, ''), searched: G.all.length, found: G.all.length - missed.length - wrong.length,
      list: { sheet: q0.s.name, range: searched(q0) }, slid, whole: G.all.every(q => q.whole), hidden: missed.filter(q => q.silent).length, backward: !!q0.last, across: !!q0.across,
      reasons: [...kinds].map(([k, items]) => ({ why: k.split('+'), items })).sort((a, b) => order(a) - order(b) || b.items.length - a.items.length), able: able.length,
      wrong: wrong.map(q => ({ ...item(q), kind: q.wrong.kind, lucky: !!q.wrong.lucky, now: show(q.wrong.now), should: show(q.wrong.should), because: q.wrong.why, x: place(q.wrong.x), right: place(q.wrong.right) })),
      twice: twice.map(q => ({ ...item(q), times: q.twice.hits.length, takes: show(q.twice.p), other: show(q.twice.o), cells: q.twice.hits.slice(0, 5).map(y => at(y.r, y.c)) })), fix, exact, also: [],
    };
    if (!wrong.length && missed.length) { // the same rows missing for the same reason in the next column: one card
      const id = G.same + '|' + missed.map(q => `${q.from ? q.from.cell : q.x.r}:${q.r.why}`).join(), main = merged.get(id);
      if (main && main.searched === g.searched && !g.twice.length) { main.also.push(g); continue; } merged.set(id, g);
    }
    out.push(g);
  }
  const weight = g => g.able * 3 + g.wrong.filter(w => !w.lucky).length * 4 + g.reasons.reduce((n, r) => n + (r.why[0] === 'near' ? r.items.length : 0), 0) + Math.min(g.twice.length, 1);
  out.sort((a, b) => weight(b) - weight(a) || b.searched - a.searched);
  return { ok: true, total, found, idle, noResult, skip, groups: out, base: base() };
}
// does a formula read a cell that comes, straight or through other formulas, out of cells that a repair on this page would change? What cannot be followed counts as yes
function moves(root, w, changed) {
  const seen = changed.leans, spans = changed.spans;
  const inside = g => { for (const x of changed.on.get(g.s) || []) if (x.r >= g.r1 && x.r <= g.r2 && x.c >= g.c1 && x.c <= g.c2) return true; return false; };
  const span = g => { const id = [g.s.no, g.r1, g.c1, g.r2, g.c2].join(); if (!spans.has(id)) { spans.set(id, false); let yes = inside(g); if (!yes) for (const y of (g.r1 === g.r2 && g.c1 === g.c2 ? [g.s.cells.get(key(g.r1, g.c1))] : g.s.cells.values())) if (y?.f && y.r >= g.r1 && y.r <= g.r2 && y.c >= g.c1 && y.c <= g.c2 && from(g.s, y)) { yes = true; break; } spans.set(id, yes); } return spans.get(id); };
  const from = (s, y) => { const id = s.no + '|' + key(y.r, y.c); if (!seen.has(id)) { seen.set(id, false); const n = parse(y.f); seen.set(id, !n || walk(n.root, { book: w.book, s, x: y })); } return seen.get(id); };
  const walk = (m, at) => { if (!m || typeof m !== 'object') return false; if (Array.isArray(m)) return m.some(k => walk(k, at)); if (m.t === 'ref') { const g = area(m, at); return !g || span(g); } return (m.t === 'call' && /^(OFFSET|INDIRECT|CELL|INFO)$/.test(m.name)) || walk(m.a, at) || walk(m.b, at) || m.t === 'no'; };
  return walk(root, w);
}
const above = (s, x) => { const t = s.cells.get(key(x.r - 1, x.c)); return t && t.k === 's' && !t.f && t.v.trim().length < 60 ? t.v.trim() : ''; };
const order = r => ['absent', 'blank', 'below'].includes(r.why[0]) ? 2 : r.why[0] === 'near' ? 1 : 0;
