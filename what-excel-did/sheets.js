/* (c) 2026 FABROQ LLC. Terms of use: https://loaitayem.github.io/fabroq-free-tools/terms/ */
// Which sheet of the checked workbook belongs to which sheet of the original.
// Neither the name nor the headings prove it: Sheet1 is in every workbook, and twelve months share one line of headings. In this order:
//   1. the same name, and at least half of the rows match in full (read as Excel reads them)
//   2. another name, and at least half of the rows match in full: the sheet was renamed, or two names were exchanged
//   3. the same name, and at least one row could be paired: a sheet that was edited a lot
//   4. another name, and at least half of the rows could be paired
// With one table on either side the best fit of all is taken, as the page always did.
// now, old: the tables of the two files in their order. compare: the function of compare.js.
export const nameKey = t => String(t.name ?? '').normalize('NFC').trim().toLowerCase();

// A quick look at how alike two sheets are, so that not every sheet has to be compared in full with every other: the share of the smaller sheet's plain entries that the other one holds in a column of the same heading.
// Plain entries are those Excel leaves alone: words of unaccented letters, and whole numbers of up to 11 digits once zeros at the front are dropped. Null when there are too few of them to say anything.
const plain = v => /^[a-z]+(?: [a-z]+)*$/i.test(v) ? v.toLowerCase() : /^\d{1,11}$/.test(v) ? v.replace(/^0+(?=\d)/, '') : null;
const TOP = 3, FEW = 8, LOOK = 4000;
// Two sets for each sheet: its plain entries, and all entries as they stand, which settle it between sheets with the same plain ones (check 47: twelve sheets with the same colours and other codes).
function marks(t) { const words = new Set(), all = new Set(), heads = t.head.map((h, c) => String(h || c).trim().toLowerCase().replace(/[\s_]+/g, ' ')); for (const x of t.rows) for (let c = 0; c < heads.length; c++) { const e = x.cells[c]?.v, v = e === undefined || e === null ? '' : String(e).trim(); if (!v) continue; const p = plain(v); if (p !== null) words.add(heads[c] + '\u0001' + p); all.add(heads[c] + '\u0001' + v.toLowerCase()) } return { words, all } }
function likeness(a, b) { const [s, l] = a.size <= b.size ? [a, b] : [b, a]; if (s.size < FEW) return null; let n = 0, hit = 0; for (const x of s) { if (n++ >= LOOK) break; if (l.has(x)) hit++ } return hit / Math.min(n, LOOK) }

export function pairSheets(now, old, compare) {
  const seen = new Map(), run = (i, j) => { const k = i * old.length + j; let r = seen.get(k); if (!r) seen.set(k, r = compare(now[i], old[j])); return r };
  const freeA = new Set(now.keys()), freeB = new Set(old.keys()), pairs = [], least = (i, j) => Math.min(now[i].rows.length, old[j].rows.length);
  const whole = x => (x.r.how.whole + x.r.how.order) * 2 >= least(x.i, x.j), half = x => x.r.pairs.length * 2 >= least(x.i, x.j);
  const take = x => { if (freeA.has(x.i) && freeB.has(x.j)) { pairs.push(x); freeA.delete(x.i); freeB.delete(x.j) } };
  const order = (x, y) => y.r.pairs.length - x.r.pairs.length || y.r.same - x.r.same || x.i - y.i || x.j - y.j;
  const single = now.length === 1 || old.length === 1, named = [], taken = new Set();
  for (const [i, a] of now.entries()) { const k = nameKey(a), j = k ? old.findIndex((b, n) => !taken.has(n) && nameKey(b) === k) : -1; if (j >= 0) { taken.add(j); named.push([i, j]) } }
  const isNamed = (i, j) => named.some(n => n[0] === i && n[1] === j);
  if (!single) for (const [i, j] of named) { const x = { i, j, r: run(i, j), by: 'name' }; if (x.r.ok && whole(x)) take(x) }
  if (single) { const left = []; for (const i of freeA) for (const j of freeB) { const r = run(i, j); if (r.ok && r.pairs.length) left.push({ i, j, r, by: 'rows' }) } left.sort(order); if (left.length) take(left[0]) }
  else if (freeA.size && freeB.size) {
    const ma = new Map([...freeA].map(i => [i, marks(now[i])])), mb = new Map([...freeB].map(j => [j, marks(old[j])]));
    // the sheets worth a full comparison: the few most alike, and those the quick look can say nothing about
    const likely = () => [...freeA].flatMap(i => { const l = [...freeB].map(j => ({ i, j, s: likeness(ma.get(i).words, mb.get(j).words), t: likeness(ma.get(i).all, mb.get(j).all) ?? 0 })), known = l.filter(x => x.s !== null).sort((x, y) => y.s - x.s || y.t - x.t || x.j - y.j), top = known[0]; return [...known.filter((x, n) => n < TOP || top.t < 1 && x.s === top.s && x.t === top.t && x.s > 0) /* all that are exactly as alike as the first are compared, unless they hold the same entries */, ...l.filter(x => x.s === null)] })
      .map(({ i, j }) => ({ i, j, r: run(i, j), by: isNamed(i, j) ? 'name' : 'rows' })).filter(x => x.r.ok && x.r.pairs.length).sort(order);
    // again while it finds something: a sheet that is taken makes room for the next one in the list of the most alike
    for (let n = -1; n !== pairs.length && freeA.size && freeB.size;) { n = pairs.length; likely().filter(x => x.by === 'rows' && whole(x)).forEach(take) }
    for (const [i, j] of named) if (freeA.has(i) && freeB.has(j)) { const x = { i, j, r: run(i, j), by: 'name' }; if (x.r.ok && x.r.pairs.length) take(x) }
    for (let n = -1; n !== pairs.length && freeA.size && freeB.size;) { n = pairs.length; likely().filter(half).forEach(take) }
  }
  pairs.sort((x, y) => x.i - y.i);
  return { pairs: pairs.map(({ i, j, r, by }) => ({ a: now[i], b: old[j], r, by })), aloneNow: [...freeA].map(i => now[i]), aloneOld: [...freeB].map(j => old[j]), runs: seen.size };
}
