/* (c) 2026 FABROQ LLC. Terms of use: https://loaitayem.github.io/fabroq-free-tools/terms/ */
// When no set of whole invoices adds up: the same discount on every invoice in a set, or one invoice paid in part.
import { solve } from './sums.js';
export const OFF = [10, 15, 20, 25, 30, 40, 50, 100];             // tenths of a percent
export const PARTS = [[1, 2]];                                    // thirds and quarters fit by accident too easily
const MOST = 2e7, WORK = 3e9, SHOW = 6;

// Ways to reach each sum up to `top`. A credit note counts as taken until it is chosen, so every step goes up.
function ways(amounts, top) {
  const low = amounts.reduce((s, v) => s + Math.min(0, v), 0), size = Math.max(0, top - low), c = new Float64Array(size + 1); c[0] = 1;
  let filled = 0;
  for (const x of amounts) { const v = Math.abs(x); if (!v) continue; filled = Math.min(size, filled + v); for (let s = filled; s >= v; s--) c[s] += c[s - v] }
  let most = 0; for (let s = 0; s <= size; s++) if (c[s] > most) most = c[s];
  const at = x => x - low >= 0 && x - low <= size ? c[x - low] : 0;
  // The same with one invoice (not a credit note) taken out of the list.
  const without = (v, x) => { let s = x - low; if (s < 0 || s > size) return 0; let sum = 0, sign = 1; for (; s >= 0; s -= v, sign = -sign) sum += sign * c[s]; return sum };
  return { at, without, most };
}
// The price after the discount, with half a cent rounded up or down.
const less = (v, m, down) => { const a = Math.abs(v) * (1000 - m), r = a % 1000, w = (a - r) / 1000; return Math.sign(v) * (r > 500 || (r === 500 && !down) ? w + 1 : w) };
// Sums whose price after the discount is x.
function before(x, m) { const k = 1000 - m, out = []; for (let s = Math.max(1, Math.ceil((1000 * x - 500) / k)); k * s <= 1000 * x + 500; s++) out.push(s); return out }
const pieces = v => PARTS.flatMap(([a, b]) => { const r = v * a % b, w = (v * a - r) / b; return (r ? [w, w + 1] : [w]).filter(p => p > 0 && p < v).map(p => ({ share: [a, b], pay: p })) });

export function others({ amounts, target }) {
  const n = amounts.length, unit = [10000, 5000, 2500, 1000, 500, 100, 50, 25, 10, 5, 1].find(u => target % u === 0 && 100 * u <= target / 4) || 1;
  const close = []; for (let k = 1; k <= 100; k++) for (const side of [-1, 1]) if (k * unit <= target / 4 || k <= 20) { const x = target + side * k * unit; if (x > 0) close.push(x) }
  const far = Math.max(target, ...close), top = Math.ceil(far / .9) + 2, span = top - amounts.reduce((s, v) => s + Math.min(0, v), 0);
  if (span > MOST || n * span * 12 > WORK || !n) return null;
  const whole = ways(amounts, top), result = { step: unit };

  // A discount: taken off each invoice, or off the sum.
  const hit = new Set(), off = { count: 0, sets: [] }, seen = new Map();
  const take = (m, list, t, count) => {
    if (!count) return;
    if (off.sets === null || count > 200) { off.sets = null; off.count += count; return }
    for (const s of solve({ amounts: list, target: t }).sets) {
      const key = m + ':' + s.in.join(); if (!s.in.length || seen.has(key)) continue;
      seen.set(key, 1); off.sets.push({ off: m, in: s.in, sum: s.in.reduce((a, i) => a + amounts[i], 0) });
    }
  };
  for (const m of OFF) {
    const up = amounts.map(v => less(v, m, false)), down = amounts.map(v => less(v, m, true)), lists = up.every((v, i) => v === down[i]) ? [up] : [up, down];
    for (const l of lists) { const w = ways(l, far); take(m, l, target, w.at(target)); for (const x of close) if (!hit.has(x) && w.at(x)) hit.add(x) }
    for (const s of before(target, m)) take(m, amounts, s, whole.at(s));
    for (const x of close) if (!hit.has(x) && before(x, m).some(s => whole.at(s))) hit.add(x);
  }
  if (off.sets) { off.count = off.sets.length; off.sets.sort((a, b) => a.in.length - b.in.length); if (off.count > SHOW) off.sets = null }
  result.off = { ...off, near: { step: unit, of: close.length, hit: hit.size } };

  // One invoice in part, any others in full.
  if (whole.most < 2 ** 50) {
    const part = { count: 0, sets: [] }, can = new Set(), found = [], memo = new Map();
    amounts.forEach((v, i) => {
      if (v <= 1) return;
      if (!memo.has(v)) { memo.set(v, 1); for (const p of pieces(v)) for (const x of close) if (!can.has(x) && whole.without(v, x - p.pay) > 0) can.add(x) }
      for (const p of pieces(v)) { const c = whole.without(v, target - p.pay); if (c > 0) { part.count += c; found.push({ ...p, part: i }) } }
    });
    if (part.count > SHOW) part.sets = null;
    else for (const f of found) for (const s of solve({ amounts, target: target - f.pay, no: [f.part] }).sets) part.sets.push({ ...f, in: s.in });
    if (part.sets) { const l = part.sets; if (found.some(f => target === f.pay) ) for (const f of found) if (target === f.pay && !l.some(s => s.part === f.part && !s.in.length)) l.push({ ...f, in: [] }); l.sort((a, b) => a.in.length - b.in.length); part.count = l.length }
    result.part = { ...part, near: { step: unit, of: close.length, hit: can.size } };
  }
  return result;
}
