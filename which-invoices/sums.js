/* (c) 2026 FABROQ LLC. Terms of use: https://loaitayem.github.io/fabroq-free-tools/terms/ */
// Which sets of invoices add up to a payment, and how many there are.
// Every amount is a whole number of the smallest unit (cents).
const EXACT = 2 ** 53, MOST = 2e7, WORK = 5e9, LIST = 2000;
const gcd = (a, b) => { while (b) [a, b] = [b, a % b]; return a };

// amounts: whole numbers, oldest first. fee: the bank may have kept up to this much.
// yes / no: places in the list that are known to be in or out.
export function solve({ amounts, target, fee = 0, yes = [], no = [], method = '' }) {
  const fixed = new Map([...yes.map(i => [i, true]), ...no.map(i => [i, false])]);
  const total = amounts.reduce((a, b) => a + b, 0);
  let rest = target;
  for (const i of yes) rest -= amounts[i];
  const open = amounts.map((_, i) => i).filter(i => !fixed.has(i) && amounts[i] !== 0);
  // A credit note counts as taken until it is chosen, so that every step goes up.
  const credits = open.reduce((s, i) => s + Math.min(0, amounts[i]), 0);
  const a = open.map(i => Math.abs(amounts[i])), all = a.reduce((x, y) => x + y, 0), n = a.length;
  const low = rest - credits, high = low + fee;                 // the sums that count
  const g = a.reduce(gcd, 0) || 1;
  const back = chosen => {                                      // chosen: places in `open`
    const on = new Set(chosen), out = yes.slice();
    open.forEach((i, k) => { if (on.has(k) !== amounts[i] < 0) out.push(i) });
    out.sort((x, y) => x - y);
    return { in: out, sum: out.reduce((s, i) => s + amounts[i], 0) };
  };
  const result = { total, count: 0, exact: true, share: null, sets: [], complete: true, near: null, method: 'none' };
  if (high < 0 || low > all) { result.share = amounts.map(() => 0); return result }

  // Look for what was left out when that is the smaller sum.
  const flip = all - low < high, lo = flip ? all - high : low, hi = flip ? all - low : high;
  const steps = v => Math.floor(v / g), start = Math.ceil(lo / g), wide = Math.floor(fee / g);
  const from = Math.max(0, start), to = Math.min(steps(all), steps(hi));
  if (from > to) { result.share = amounts.map(() => 0); return result }
  const w = a.map(v => v / g), reach = Math.max(200, Math.min(250000, Math.ceil(steps(Math.abs(rest)) / 4)));
  const top = Math.min(steps(all), to + reach);
  const table = top + 1 <= MOST && n * (top + 1) <= WORK;
  let out;
  if (method === 'halves' || (!method && !table)) {
    if (n > 40) return { ...result, count: NaN, exact: false, complete: false, method: 'too big' };
    out = halves(w, from, to, top);
  } else {
    if (top + 1 > MOST * 4) return { ...result, count: NaN, exact: false, complete: false, method: 'too big' };
    out = counts(w, from, to, top);
  }
  const { count, inside, sets, exact, can } = out;
  result.method = out.method; result.count = count; result.exact = exact;
  if (inside) {
    result.share = amounts.map((_, i) => fixed.get(i) ? count : 0);
    open.forEach((i, k) => { const c = flip ? count - inside[k] : inside[k]; result.share[i] = amounts[i] < 0 ? count - c : c });
  }
  result.complete = !!sets;
  if (sets) result.sets = sets.map(s => back(flip ? w.map((_, k) => k).filter(k => !s.includes(k)) : s));
  // How many amounts close to this one could be made as well? A payment is compared with amounts as round as itself.
  for (const unit of [10000, 5000, 2500, 1000, 500, 100, 50, 25, 10, 5, 1]) {
    const step = unit === 1 ? g : unit % g ? 0 : unit;
    if (!step || (unit !== 1 && target % step) || (unit !== 1 && step <= g)) continue;
    const d = step / g; let of = 0, hit = 0;
    for (let k = 1; k <= 100; k++) for (const side of [-1, 1]) {
      const x = start + side * k * d;
      if (x < 0 || x + wide > top || k * d > reach) continue;
      of++; for (let y = x; y <= x + wide; y++) if (can(y)) { hit++; break }
    }
    if (of >= 40) { result.near = { step, of, hit }; break }
  }
  return result;
}

// One slot per sum: in how many ways can it be made?
function counts(w, from, to, top) {
  const n = w.length, c = new Float64Array(top + 1); c[0] = 1;
  let filled = 0;
  for (const v of w) {
    filled = Math.min(top, filled + v);
    for (let s = filled; s >= v; s--) c[s] += c[s - v];
  }
  let count = 0, most = 0;
  for (let s = from; s <= to; s++) count += c[s];
  for (let s = 0; s <= top; s++) if (c[s] > most) most = c[s];
  const exact = most < EXACT && count < EXACT, seen = new Uint8Array(top + 1);
  for (let s = 0; s <= top; s++) seen[s] = c[s] > 0 ? 1 : 0;
  let inside = null, sets = null;
  if (exact) {
    // Take one invoice out again: ways without it at s = ways(s) - ways without it at s - v.
    inside = new Float64Array(n);
    const memo = new Map();
    if (to - from < 64) w.forEach((v, k) => {
      if (!memo.has(v)) {
        let sum = 0;
        for (let t = from; t <= to; t++) { let without = 0; for (let s = t % v; s <= t; s += v) without = c[s] - without; sum += c[t] - without }
        memo.set(v, sum);
      }
      inside[k] = memo.get(v);
    });
    else {
      const d = new Float64Array(to + 1);
      w.forEach((v, k) => {
        if (!memo.has(v)) {
          let sum = 0;
          for (let s = 0; s <= to; s++) d[s] = c[s] - (s >= v ? d[s - v] : 0);
          for (let t = from; t <= to; t++) sum += c[t] - d[t];
          memo.set(v, sum);
        }
        inside[k] = memo.get(v);
      });
    }
    if (count <= LIST) {
      let open = [];
      for (let s = from; s <= to; s++) if (c[s]) open.push({ left: s, set: [] });
      for (let k = n - 1; k >= 0; k--) {
        const v = w[k], next = [];
        for (let s = v; s <= to; s++) c[s] -= c[s - v];
        for (const o of open) {
          if (c[o.left]) next.push({ left: o.left, set: o.set });
          if (o.left >= v && c[o.left - v]) next.push({ left: o.left - v, set: [k, ...o.set] });
        }
        open = next;
      }
      sets = open.map(o => o.set);
    }
  }
  return { method: 'table', count, exact, inside, sets, can: s => seen[s] === 1 };
}

// Large payments with up to 40 invoices: all sums of each half, sorted, walked against each other.
function halves(w, from, to, top) {
  const n = w.length, h = n >> 1, left = sums(w.slice(0, h)), right = sums(w.slice(h));
  const inside = new Float64Array(n); let count = 0; const sets = [];
  // walk: for every left sum, the stretch of right sums that fits
  const walk = (lo, hi, see) => {
    let p = right.sum.length, q = right.sum.length;            // first right >= lo - x, first right > hi - x
    for (let i = 0; i < left.sum.length; i++) {
      const x = left.sum[i];
      while (p > 0 && right.sum[p - 1] >= lo - x) p--;
      while (q > 0 && right.sum[q - 1] > hi - x) q--;
      if (q > p && see(i, p, q) === false) return;
    }
  };
  const diff = new Float64Array(right.sum.length + 1);
  walk(from, to, (i, p, q) => {
    const m = q - p; count += m; diff[p] += m && 1; diff[q] -= 1;
    for (let bits = left.mask[i], k = 0; bits; bits >>= 1, k++) if (bits & 1) inside[k] += m;
    for (let j = p; j < q && sets.length <= LIST; j++) {
      const s = []; for (let k = 0; k < h; k++) if (left.mask[i] >> k & 1) s.push(k);
      for (let k = h; k < n; k++) if (right.mask[j] >> (k - h) & 1) s.push(k);
      sets.push(s);
    }
  });
  for (let j = 0, times = 0; j < right.sum.length; j++) {
    times += diff[j]; if (!times) continue;
    for (let bits = right.mask[j], k = h; bits; bits >>= 1, k++) if (bits & 1) inside[k] += times;
  }
  const known = new Map(), can = s => {
    if (!known.has(s)) { let yes = false; walk(s, s, () => { yes = true; return false }); known.set(s, yes) }
    return known.get(s);
  };
  // `can` is asked up to 2,200 times; mark the stretch around the payment once instead.
  const wide = Math.min(20000, top - to), a = Math.max(0, from - wide), z = Math.min(top, to + wide), mark = new Uint8Array(z - a + 1);
  let work = 0;
  walk(a, z, (i, p, q) => { for (let j = p; j < q; j++) mark[left.sum[i] + right.sum[j] - a] = 1; return (work += q - p) < 3e8 });
  return { method: 'halves', count, exact: true, inside, sets: count <= LIST ? sets : null, can: s => s >= a && s <= z ? mark[s - a] === 1 : work < 3e8 && can(s) };
}
function sums(w) {
  let sum = new Float64Array([0]), mask = new Int32Array([0]);
  w.forEach((v, k) => {
    const m = sum.length, s2 = new Float64Array(2 * m), m2 = new Int32Array(2 * m);
    for (let i = 0, j = 0, o = 0; o < 2 * m; o++) {
      if (j >= m || (i < m && sum[i] <= sum[j] + v)) { s2[o] = sum[i]; m2[o] = mask[i++] }
      else { s2[o] = sum[j] + v; m2[o] = mask[j++] | 1 << k }
    }
    sum = s2; mask = m2;
  });
  return { sum, mask };
}

// Older invoices that a set leaves unpaid although a newer one is in it.
export function skipped(set, amounts) {
  const on = new Set(set), last = set.length ? set[set.length - 1] : -1, out = [];
  for (let i = 0; i < last; i++) if (!on.has(i) && amounts[i] !== 0) out.push(i);
  return out;
}

// People mostly pay from the oldest on. All sets that leave out at most two older invoices, whatever the count is.
export function inOrder({ amounts, target, fee = 0, yes = [], no = [] }) {
  const n = amounts.length, out = [], banned = new Set(no);
  const sumsNear = new Map();                                    // each sum, with the fewest left out that make it
  let before = 0;
  const reach = Math.max(1, Math.floor(target / 4));
  const add = (k, left, sum) => {
    const all = yes.every(i => i <= k && !left.includes(i));
    if (all && Math.abs(sum - target) <= reach) sumsNear.set(sum, Math.min(left.length, sumsNear.get(sum) ?? 9));
    if (all && sum >= target && sum <= target + fee && out.length < 5000) {
      const off = new Set(left), set = [];
      for (let i = 0; i <= k; i++) if (!off.has(i) && !banned.has(i) && amounts[i] !== 0) set.push(i);
      out.push({ in: set, sum, skipped: left.slice() });
    }
  };
  const live = [];
  for (let k = 0; k < n; k++) {
    if (banned.has(k) || amounts[k] === 0) continue;
    before += amounts[k];
    add(k, [], before);
    if (n <= 400) for (let x = 0; x < live.length; x++) {
      const one = before - amounts[live[x]]; add(k, [live[x]], one);
      for (let y = x + 1; y < live.length; y++) add(k, [live[x], live[y]], one - amounts[live[y]]);
    }
    live.push(k);
  }
  return { sets: out, sums: sumsNear };
}
