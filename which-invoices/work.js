/* (c) 2026 FABROQ LLC. Terms of use: https://loaitayem.github.io/fabroq-free-tools/terms/ */
import { solve, inOrder, skipped } from './sums.js';
import { others } from './other.js';
// The same question for the orderly sets: how many amounts close by can be made that way?
function orderly(q, near) {
  const { sets, sums } = inOrder(q); if (!sets.length) return null;
  const least = Math.min(...sets.map(s => s.skipped.length)), pick = sets.filter(s => s.skipped.length === least), fee = q.fee || 0;
  let of = 0, hit = 0; const step = near ? near.step : 1;
  const made = [...sums].filter(x => x[1] <= least).map(x => x[0]).sort((a, b) => a - b);
  const any = (lo, hi) => { let a = 0, b = made.length; while (a < b) { const m = a + b >> 1; made[m] < lo ? a = m + 1 : b = m } return a < made.length && made[a] <= hi };
  for (let k = 1; k <= 100; k++) for (const side of [-1, 1]) { const x = q.target + side * k * step; if (x <= 0 || k * step > q.target / 4) continue; of++; if (any(x, x + fee)) hit++ }
  return { least, sets: pick.slice(0, 40), many: pick.length, of, hit, step };
}
onmessage = ({ data }) => {
  const { n, q } = data; let r;
  try { r = solve(q) } catch (e) { r = { count: NaN, exact: false, share: null, sets: [], complete: false, near: null, method: 'too big', total: q.amounts.reduce((a, b) => a + b, 0) } }
  r.sets = r.sets.map(s => ({ ...s, skipped: skipped(s.in, q.amounts).filter(i => !(q.no || []).includes(i)) })).sort((a, b) => a.skipped.length - b.skipped.length || a.in.length - b.in.length);
  r.orderly = r.count === 0 ? null : orderly(q, r.near);
  postMessage({ n, r });
  if (r.count === 0 && !(q.yes || []).length && !(q.no || []).length) { let more = null; try { more = others(q) } catch {} postMessage({ n, more }) }
};
