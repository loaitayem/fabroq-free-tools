/* (c) 2026 FABROQ LLC. Terms of use: https://loaitayem.github.io/fabroq-free-tools/terms/ */
// Seventh release: the copy saved from Excel (now) beside the file as it was before Excel opened it (old).
// Neither file says who changed a cell. Each difference between two paired rows is put in a group by what Excel is on record to do with the original entry
// (fate() in damage.js, the model checked against Excel 16 line by line in test/truth.tsv):
//   harm : the copy holds exactly what Excel makes of the original entry, and the original can't be had back from the copy alone (00123 as 123, 10-12 as 12-Oct)
//   form : the same value written Excel's way (12.50 as 12.5, 2024-01-05 as 1/5/2024, true as TRUE), or only spaces at the ends differ
//   ask  : day and month stand the other way round, which Excel does under other regional settings than the ones on record
//   other: nothing Excel is on record to do by itself. The page takes it for an edit and keeps it.
// Rows are paired without trusting any one column: Excel changes the very codes that name a row.
import { fate, west, AHEAD, dayHead } from './damage.js';
import { accents } from './excel.js';

const bare = s => s.replace(/^[ \t]+|[ \t]+$/g, '');
// what a cell holds, as text. In a workbook a date cell is written month/day/year and a number with a format as Excel shows it
export function entry(y, book, secs = false) { // secs: with the seconds of a time, for a workbook given as the original (check 37, note 4)
  if (!y) return ''; if (!book) return String(y.raw ?? y.v ?? '');
  if (y.when) { const [d, m, yr] = y.when.at, min = Math.floor(y.when.part * 1440 + 1e-6), s = secs ? Math.round(y.when.part * 86400) - min * 60 : 0, ss = s > 0 && s < 60 ? `:${String(s).padStart(2, '0')}` : ''; return `${m + 1}/${d}/${yr}${min || ss ? ` ${Math.floor(min / 60)}:${String(min % 60).padStart(2, '0')}${ss}` : ''}` }
  return String(y.v ?? '');
}
// one form for an entry and for everything Excel makes of it: letters put right, then through Excel until nothing changes
function canonOf(comma) {
  const memo = new Map();
  return v => { let t = memo.get(v); if (t !== undefined) return t; t = bare(v); t = accents(t) ?? t;
    for (let i = 0; i < 3; i++) { let k = null; try { k = fate(t, comma) } catch { } if (!k || k[1] == null || k[1] === t) break; t = k[1] }
    if (comma && /^-?\d+,\d*0$/.test(t)) t = t.replace(/,?0+$/, ''); // a decimal comma: 12,50 and 12,5 are one number to Excel under those settings
    memo.set(v, t); return t };
}
const headKey = h => { const t = bare(String(h ?? '')); return (accents(t) ?? t).toLowerCase().replace(/[\s_]+/g, ' ') };
// a date with or without a time, as American Excel reads the entry: { y, m, d, part of the day }
function dateOf(x, comma) {
  const t = bare(x); let s = t; try { const k = fate(t, comma); if (k && k[1]) s = k[1] } catch { }
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?: (\d{1,2}):(\d\d))?$/.exec(s); if (!m) return null;
  { const D = new Date(Date.UTC(+m[3], +m[1] - 1, +m[2])); if (D.getUTCMonth() !== +m[1] - 1 || D.getUTCDate() !== +m[2] || +(m[4] ?? 0) > 23 || +(m[5] ?? 0) > 59) return null } // check 37, blocker 9: a day that is on no calendar is not a date
  const sec = /\d:\d\d:(\d\d)$/.exec(t), part = ((+(m[4] ?? 0)) * 3600 + (+(m[5] ?? 0)) * 60 + (sec ? +sec[1] : 0)) / 86400;
  return { y: +m[3], m: +m[1], d: +m[2], part, count: Date.UTC(+m[3], +m[1] - 1, +m[2]) / 864e5 + 25569 + part };
}
// the number Excel keeps in the cell for an entry, null when it keeps text: 12.50 is 12.5, $5.00 is 5, 50% is 0.5, 1:30 is a part of a day, 3/4/2026 a count of days
export function kept(o, comma) {
  const t = bare(o); let s = t; try { const k = fate(t, comma); if (k) { if (k[1] == null) return null; s = k[1] } } catch { }
  const d = dateOf(t, comma); if (d && /^\d{1,2}\/\d{1,2}\/\d{4}/.test(s)) return d.count;
  let m = /^(\d{1,4}):(\d\d)(?::(\d\d))?(?: ([AP])M)?$/.exec(s);
  if (m) { const sec = /\d:\d{1,2}:(\d{1,2})$/.exec(t); if (+m[2] > 59 || +(m[3] ?? (sec ? sec[1] : 0)) > 59 || m[4] && (+m[1] < 1 || +m[1] > 12 || m[1].length > 2)) return null; const h = m[4] ? +m[1] % 12 + (m[4] === 'P' ? 12 : 0) : +m[1]; return (h * 3600 + +m[2] * 60 + +(m[3] ?? (sec ? sec[1] : 0))) / 86400 }
  m = /^(-|\()?([$€£])?(\d{1,3}(?:,\d{3})+|\d+)?(\.\d*)?(%)?(\))?$/.exec(s);
  if (m && (m[3] || m[4] && m[4].length > 1) && !m[1] === !m[6] || m && m[1] === '-' && !m[6] && (m[3] || m[4] && m[4].length > 1)) { const n = +((m[3] || '0').replace(/,/g, '') + (m[4] && m[4].length > 1 ? m[4] : '')); return (m[1] ? -n : n) / (m[5] ? 100 : 1) }
  if (/^-?(\d+\.?\d*|\.\d+)E[+-]?\d+$/i.test(s)) return +s;
  return null;
}
// check 39, blockers 1 and 2: two numbers are the same only when Excel could not tell them apart: equal in the 15 digits it keeps, or a rounding step or two away
const near = (a, b) => a === b || Math.abs(a - b) <= 2 * Number.EPSILON * Math.max(Math.abs(a), Math.abs(b)) || a.toPrecision(15) === b.toPrecision(15);
// the kind and the group of one difference between the original entry o and the copy's entry v
export function judge(o, v, { comma = false, book = false, head = '', number = false, raw = null, when = false, plain = false, shift = 0 } = {}) {
  const bo = bare(o), bv = bare(v); if (bo === bv) return ['spaces', 'form'];
  // check 38, blocker 2: a workbook set to count its days from 1904 holds 1462 less for the same day. Only a day is moved: an amount or a time of day is the same number in both systems
  const mine = () => { if (!(book && number && raw !== null && isFinite(+raw))) return false; const n = kept(o, comma); if (n === null) return false; const d = shift ? dateOf(o, comma) : null, x = +raw + (d && d.count === n ? shift : 0); return near(n, x) || when && Math.abs(n - x) < 5e-6 }; // a date or time cell shows the same second when its number is within half a second (5e-6 of a day is 0.43 s), however few digits the program that wrote the workbook kept
  const holds = mine(); // the workbook's own number is the one Excel reads from the original entry
  const group = kind => holds && (kind === 'seconds' || kind === 'count') ? 'form' : AHEAD.harm.includes(kind) || kind === 'count' ? 'harm' : 'form'; // a workbook keeps the seconds and the day in the number, whatever the cell shows
  // 12.50 as 12.5 lost a zero at the end. .5 as 0.5, 12. as 12 and -0 as 0 did not: those are 'plain' (check 37, blocker 7)
  const named = kind => kind === 'day' && /^\d{1,2}[-/]\d{1,2}[-/]\d{1,2}$/.test(bo) && !dayHead(head) ? 'date' : kind === 'ends' && !(/\.\d*0$/.test(bo) && bo.replace(/0+$/, '').replace(/\.$/, '') === bv) ? 'plain' : kind;
  // a decimal comma file: Excel under those settings shows the long number with a comma, and drops the zeros after the comma
  if (comma && /^-?\d+,\d*0$/.test(bo) && bv === bo.replace(/,?0+$/, '')) return ['ends', 'form'];
  let k = null; try { k = fate(o, comma) } catch { }
  if (k) {
    const kind = named(k[0]);
    { const lit = /^="((?:[^"]|"")*)"$/.exec(bo); if (lit && lit[1].replace(/""/g, '"') === bv) return ['formula', 'harm'] } // ="00123" shows 00123: a result the page does know
    if (k[1] === null) return /^#(VALUE!|NAME\?|REF!|DIV\/0!|N\/A|NUM!|NULL!)$/.test(bv) ? ['formula', 'harm'] : ['guess', 'ask']; // an error value is Excel's own word for a formula that failed: nobody types #VALUE! over an entry. check 37, blocker 2: the page doesn't know the result of this formula, so it can't tell Excel's result from an edit. Never put back unasked
    if (k[1] === bv || comma && k[1].replace(',', '.') === bv) return [kind, group(kind)];
    let k2 = null; try { k2 = fate(k[1], comma) } catch { } if (k2 && k2[1] === bv) return [kind, 'harm'];
    const av = accents(bv); if (av && k[1] === av) return [kind, 'harm'];
  }
  { const w = west(bo); if (w === bv || accents(bv) === bo || west(w) === bv) return ['letters', 'harm'] } // read wrong once, or twice: José as JosÃ© and then as JosÃƒÂ© (check 37, note 7)
  if (/^\d{16,}$/.test(bo) && bv === bo.slice(0, 15) + '0'.repeat(bo.length - 15)) return ['long', 'harm']; // also in a CSV: the column was given a number format before the file was saved
  // a workbook keeps a number, whatever it shows: the same number as Excel reads from the original entry is the same value
  if (holds) { if (dateOf(o, comma) && !when) return ['count', 'form']; if (plain && /^(\d+:\d\d?(:\d\d?)?( ?[ap]m?)?|\d{1,2} ?[ap]m?)$/i.test(bo) && /^\d*\.?\d+(E-?\d+)?$/i.test(bv) && (!k || named(k[0]) === 'clock')) return ['part', 'form']; if (!k) return null; const kind = named(k[0]); return [kind, group(kind), ...(plain ? [] : [k[1]])] } // third: what Excel shows for that number, when the cell's own text is the bare number
  const d = dateOf(o, comma);
  if (d && /^\d{1,7}(\.\d+)?$/.test(bv) && Math.abs(+bv - d.count + (book && number ? shift : 0)) < 2e-5) return ['count', 'harm']; // a number cell of a workbook that counts from 1904 holds 1462 less for that day
  const e = d && dateOf(v, comma);
  if (d && e && d.y === e.y && d.m === e.d && d.d === e.m && d.m !== d.d && Math.abs(d.part - e.part) < 1e-9) return ['swap', 'ask'];
  return ['other', 'other'];
}

export function compare(now, old, known = []) { // known: columns under a new heading, found by a first pass; null: do not look for any
  const book = 'path' in now, comma = old.sep === ';' || now.sep === ';', canon = canonOf(comma);
  const nv = (x, c) => entry(x.cells[c], book), ov = (x, c) => entry(x.cells[c], 'path' in old, true);
  const bareHeads = t => t.headRow < 0 && t.head.every(h => headKey(h) === '');
  if (bareHeads(now) && bareHeads(old) && now.head.length !== old.head.length) return { ok: false, why: 'cols', shared: 0, cols: [now.head.length, old.head.length] }; // check 37, note 6
  // columns: the same heading, in order of standing
  const taken = new Set(), shared = [], added = [];
  // two lists without a line of headings and with the same number of columns: column A beside column A
  if (now.headRow < 0 && old.headRow < 0 && now.head.length === old.head.length && now.head.every(h => headKey(h) === '') && old.head.every(h => headKey(h) === '')) now.head.forEach((_, c) => { taken.add(c); shared.push([c, c]) });
  else now.head.forEach((h, c) => { const k = headKey(h), oc = old.head.findIndex((g, i) => !taken.has(i) && headKey(g) === k && k !== ''); if (oc < 0) added.push(c); else { taken.add(oc); shared.push([c, oc]) } });
  let removed = old.head.map((_, i) => i).filter(i => !taken.has(i));
  const few = shared.length < Math.max(1, Math.ceil(Math.min(now.head.length, old.head.length) / 2));
  if (few) return { ok: false, why: 'headings', shared: shared.length, cols: [now.head.length, old.head.length] };
  for (const [c, oc] of known || []) { shared.push([c, oc]); added.splice(added.indexOf(c), 1); removed = removed.filter(i => i !== oc) }
  const A = now.rows, B = old.rows, ca = A.map(x => shared.map(([c]) => canon(nv(x, c)))), cb = B.map(x => shared.map(([, oc]) => canon(ov(x, oc))));
  const SEP = '\u0001', pairs = [], usedA = new Set(), usedB = new Set(), tied = [], dup = [], odd = { a: new Set(), b: new Set() }, odds = [], more = { a: [], b: [] }, how = { whole: 0, key: 0, most: 0, order: 0 };
  const pair = (a, b, by) => { pairs.push([a, b, by]); usedA.add(a); usedB.add(b); how[by]++ };
  // 1. rows that agree in every shared column once both are read as Excel reads them
  const groups = new Map(); const slot = s => { let g = groups.get(s); if (!g) groups.set(s, g = { a: [], b: [] }); return g };
  ca.forEach((r, i) => slot(r.join(SEP)).a.push(i)); cb.forEach((r, i) => slot(r.join(SEP)).b.push(i));
  for (const g of groups.values()) {
    if (!g.a.length || !g.b.length) continue;
    if (g.a.length === 1 && g.b.length === 1) { pair(g.a[0], g.b[0], 'whole'); continue }
    const raw = i => shared.map(([, oc]) => ov(B[i], oc)).join(SEP), one = new Set(g.b.map(raw)).size === 1;
    if (one) { for (let i = 0; i < Math.min(g.a.length, g.b.length); i++) { pair(g.a[i], g.b[i], 'whole'); if (g.b.length > 1) dup.push(g.a[i]) } const n = Math.min(g.a.length, g.b.length); more.a.push(...g.a.slice(n)); more.b.push(...g.b.slice(n)); if (g.a.length !== g.b.length) { odds.push(g); g.a.forEach(i => odd.a.add(i)); g.b.forEach(i => odd.b.add(i)) } } else tied.push(g);
  }
  const inTie = { a: new Set(tied.flatMap(g => g.a)), b: new Set(tied.flatMap(g => g.b)) };
  const leftA = () => A.map((_, i) => i).filter(i => !usedA.has(i) && !inTie.a.has(i)), leftB = () => B.map((_, i) => i).filter(i => !usedB.has(i) && !inTie.b.has(i));
  // 2. a column that names each row once in both files, read as Excel reads it: pairs the rows in which something else changed
  let key = null;
  if (leftA().length && leftB().length) {
    let best = null; const names = [], freeB = b => b !== undefined && !usedB.has(b) && !inTie.b.has(b), freeA = i => i !== undefined && !usedA.has(i) && !inTie.a.has(i);
    shared.forEach((_, j) => { const sa = new Map(), sb = new Map(); for (let i = 0; i < ca.length; i++) { const k = ca[i][j]; if (k === '' || sa.has(k)) return; sa.set(k, i) } for (let i = 0; i < cb.length; i++) { const k = cb[i][j]; if (k === '' || sb.has(k)) return; sb.set(k, i) }
      const K = { j, sa, sb, hits: leftA().filter(i => freeB(sb.get(ca[i][j]))).length }; names.push(K); if (K.hits && (!best || K.hits > best.hits)) best = K });
    // the two rows have to agree in half of the columns as well: a number that happens to stand once in each file names no row.
    // Check 37, blocker 1: and no other naming column may point to another row. Price said the Blue Shirt was the Red Shirt, Name said otherwise, and the page took the first: such a row is left unpaired
    // Check 38, blocker 1: and no other free row may fit as well. Ref said the Blue Shirt was the Red Shirt; size and name, in a column where Hat stands twice, said otherwise.
    // A row that agrees in s of n columns agrees in at least one of any n - s + 1 columns, so only the rows listed under the rarest entries are looked at; when that is too many, the row is left for step 3
    if (best) { const need = Math.ceil(shared.length / 2), agree = (i, b) => ca[i].filter((x, j) => x === cb[b][j]).length; let PA = null, PB = null, spend = 5e6;
      const index = rows => shared.map((_, j) => { const m = new Map(); rows.forEach((r, x) => { const l = m.get(r[j]); l ? l.push(x) : m.set(r[j], [x]) }); return m });
      const fits = (row, P, rows, s, free, skip) => { const lists = P.map((m, j) => m.get(row[j]) || []).sort((x, y) => x.length - y.length).slice(0, row.length - s + 1), seen = new Set();
        for (const l of lists) for (const x of l) { if (--spend < 0) return true; if (x === skip || seen.has(x)) continue; seen.add(x); if (!free(x)) continue; let n = 0; for (let j = 0; j < row.length; j++) if (rows[x][j] === row[j]) n++; if (n >= s) return true }
        return false };
      const beaten = (i, b) => { const s = agree(i, b); return fits(ca[i], PB ||= index(cb), cb, s, freeB, b) || fits(cb[b], PA ||= index(ca), ca, s, freeA, i) };
      const clash = (i, b) => names.some(K => K.j !== best.j && ((x => freeB(x) && x !== b)(K.sb.get(ca[i][K.j])) || (x => freeA(x) && x !== i)(K.sa.get(cb[b][K.j]))));
      const todo = leftA().map(i => [i, best.sb.get(ca[i][best.j])]).filter(([i, b]) => freeB(b) && agree(i, b) >= need && !clash(i, b) && !beaten(i, b));
      for (const [i, b] of todo) { pair(i, b, 'key'); key = shared[best.j][0] } }
  }
  // 3. no such column: the one row of the original that agrees in the most columns, when it is one row and agrees in at least half of them
  { const la = leftA(), lb = leftB(); if (la.length && lb.length && la.length * lb.length <= 250000) {
    const score = (i, b) => { let n = 0; for (let j = 0; j < shared.length; j++) if (ca[i][j] === cb[b][j]) n++; return n }, need = Math.ceil(shared.length / 2);
    const bestOf = (i, pool, f) => { let top = -1, at = -1, twice = false; for (const b of pool) { const s = f(i, b); if (s > top) { top = s; at = b; twice = false } else if (s === top) twice = true } return twice ? [-1, top] : [at, top] };
    for (const i of la) { const pool = lb.filter(b => !usedB.has(b)); if (!pool.length) break; const [b, s] = bestOf(i, pool, score); if (b < 0 || s < need) continue;
      const [back] = bestOf(b, la.filter(a => !usedA.has(a)), (bb, a) => score(a, bb)); if (back === i) pair(i, b, 'most') }
  } }
  // 4. rows that Excel makes alike though they differ in the original: paired in the order they stand, only when every other pair keeps the order of the original
  const sorted = () => { const p = [...pairs].sort((x, y) => x[0] - y[0]); return p.every((x, i) => !i || p[i - 1][1] < x[1]) };
  const loose = [];
  for (const g of tied) {
    if (g.a.length === g.b.length && sorted()) { const mark = pairs.length; g.a.forEach((a, i) => pair(a, g.b[i], 'order')); if (sorted()) continue; for (const [a, b] of pairs.splice(mark)) { usedA.delete(a); usedB.delete(b); how.order-- } }
    loose.push(g);
  }
  // check 45, blocker 1: when one file holds a row more often, which copies became partners is arbitrary, so those pairs say nothing about the order. Only the others show that the rows moved
  const crossed = (() => { const p = loose.length ? pairs.filter(x => !odd.a.has(x[0]) && !odd.b.has(x[1])).sort((x, y) => x[0] - y[0]) : []; if (p.some((x, i) => i && p[i - 1][1] > x[1])) return () => true;
    return g => g.a.some((a, i) => { let lo = 0, hi = p.length; while (lo < hi) { const m = (lo + hi) >> 1; if (p[m][0] < a) lo = m + 1; else hi = m } return lo > 0 && p[lo - 1][1] > g.b[i] || lo < p.length && p[lo][1] < g.b[i] }) })();
  // check 46, note 1: two undecided groups that changed places show it too, and so does a row with an unequal number of copies when no way of matching its copies keeps the order
  const swapped = (() => { if (!loose.length || loose.some(g => g.a.length !== g.b.length)) return () => false;
    const q = loose.flatMap(g => g.a.map((a, i) => [a, g.b[i]])).sort((x, y) => x[0] - y[0]), bad = new Set(); let top = -1, low = Infinity, spend = 5e6;
    for (const [a, b] of q) { if (top > b) bad.add(a); else top = b } for (let i = q.length; i--;) { if (low < q[i][1]) bad.add(q[i][0]); else low = q[i][1] }
    const before = (l, x) => { let lo = 0, hi = l.length; while (lo < hi) { const m = (lo + hi) >> 1; if (l[m] < x) lo = m + 1; else hi = m } return lo };
    const forced = (a, b) => odds.some(d => { if (--spend < 0) return false; const x = before(d.a, a), y = before(d.b, b); return Math.min(x, y) + Math.min(d.a.length - x, d.b.length - y) < Math.min(d.a.length, d.b.length) });
    return g => g.a.some((a, i) => bad.has(a) || forced(a, g.b[i])) })();
  const moved = loose.length > 0 && loose.every(g => g.a.length === g.b.length && (crossed(g) || swapped(g)));
  if (!pairs.length) return { ok: false, why: 'rows', shared: shared.length };
  // a column under a new heading: the same entries in at least four of five paired rows
  const renamed = [...known || []];
  if (known && !known.length) for (const c of [...added]) { let top = null; for (const oc of removed) { let same = 0, full = 0; const seen = new Set(); for (const [a, b] of pairs) { const x = canon(nv(A[a], c)), y = canon(ov(B[b], oc)); if (x !== '' || y !== '') { full++; if (x === y) { same++; seen.add(x) } } } if (full >= 3 && seen.size > 1 /* check 45, note 4: Y, Y, Y, Y under Active and under Taxable names no column */ && same / full >= 0.8 && (!top || same > top.same)) top = { oc, same } }
    if (top) { renamed.push([c, top.oc]); shared.push([c, top.oc]); added.splice(added.indexOf(c), 1); removed = removed.filter(i => i !== top.oc) } }
  // check 44, blocker 1: the rows were paired without that column. Two rows alike in every other column were paired in the order they stand, although their entries under the new heading said which was which. So the rows are paired once more, with it among the shared columns
  if (renamed.length && !known.length) { const again = compare(now, old, renamed); return again.ok ? again : compare(now, old, null) }
  // the cells of the paired rows
  const cells = []; let same = 0;
  // check 37, blocker 1: Excel turns 00123 and 000123 both into 123. A row that was edited as well is paired by a naming column or by most of its entries.
  // Where another row of the original fits that row just as well and has the other spelling, which of the two the row had rests on a guess, so the entry is listed as 'unsure' and never put back.
  // A row that agrees in s columns agrees in at least one of any n - s + 1 columns, so only the rows listed under this row's rarest entries are looked at
  const n0 = ca[0]?.length ?? 0, fit = (a, b) => { let n = 0; for (let j = 0; j < n0; j++) if (ca[a][j] === cb[b][j]) n++; return n }; let posts = null, budget = 5e6;
  const rivals = (a, b, oc, o) => { const w = bare(o), k = canon(w), s = fit(a, b);
    posts ||= Array.from({ length: n0 }, (_, j) => { const m = new Map(); cb.forEach((r, i) => { const l = m.get(r[j]); l ? l.push(i) : m.set(r[j], [i]) }); return m });
    const lists = posts.map((m, j) => m.get(ca[a][j]) || []).sort((x, y) => x.length - y.length).slice(0, n0 - s + 1), seen = new Set();
    for (const l of lists) for (const i of l) { if (i === b || seen.has(i)) continue; seen.add(i); if (--budget < 0) return true; const w2 = bare(ov(B[i], oc)); if (w2 !== w && canon(w2) === k && fit(a, i) >= s) return true }
    return false };
  const sure = (j, a, b, by, c, oc, y, o) => !j || j[1] === 'other' ? j : !y ? ['empty', 'other'] : book && y.held ? ['read', 'other'] : (by === 'key' || by === 'most') && rivals(a, b, oc, o) ? ['unsure', 'other'] : j;
  for (const [a, b, by] of pairs) for (const [c, oc] of shared) { const v = nv(A[a], c), o = ov(B[b], oc); if (v === o) { same++; continue } const y = A[a].cells[c], j = book && y?.formula ? ['held', 'other'] : sure(judge(o, v, { comma, book, head: old.head[oc] || '', number: !!y?.number, when: !!y?.when, plain: !!y?.plain, raw: y ? String(y.v ?? '') : null, shift: book ? now.shift || 0 : 0 }), a, b, by, c, oc, y, o); if (!j) { same++; continue } const [kind, group, as] = j; cells.push({ r: A[a].r, c, v, o, kind, group, by, a, b, ...(as && as !== v ? { as } : {}) }) }
  // headings spelled with wrongly read letters
  const heads = now.headRow >= 0 ? shared.filter(([c, oc]) => { const v = bare(now.head[c] || ''), o = bare(old.head[oc] || ''); return v !== o && (west(o) === v || accents(v) === o) }).map(([c, oc]) => ({ r: now.headRow, c, v: now.head[c], o: old.head[oc], kind: 'letters', group: 'harm', head: true })) : [];
  // the two files the other way round: the file given as the original holds what Excel makes of the copy's entries
  let back = 0; for (const x of cells) if (x.group === 'other' || x.group === 'form') { const j = judge(x.v, x.o, { comma, head: now.head[x.c] || '' }); if (j && j[1] === 'harm') back++ }
  const turned = back > 0 && back >= cells.filter(x => x.group === 'harm').length * 3;
  return { ok: true, turned, back, book, comma, oldHead: old.head, shared, added, removed, renamed, key, how, pairs, cells, same, heads,
    onlyNow: A.map((_, i) => i).filter(i => !usedA.has(i)), onlyOld: B.map((_, i) => i).filter(i => !usedB.has(i)), tied: loose, dup, moreNow: more.a.filter(i => !usedA.has(i)), moreOld: more.b.filter(i => !usedB.has(i)), moreFits: new Set(more.a.filter(i => !usedA.has(i)).map(i => groups.get(ca[i].join(SEP)))).size === 1 ? groups.get(ca[more.a.find(i => !usedA.has(i))].join(SEP)).b.length : 2, moreOldFits: new Set(more.b.filter(i => !usedB.has(i)).map(i => groups.get(cb[i].join(SEP)))).size, moved, kept: sorted() }; // onlyOld holds the original rows of the tied groups too: tied[].b names them; dup holds the rows paired whole with one of several originals that are the same in every shared column; moreNow and moreOld hold the rows left over because one file holds such a row more often
}
