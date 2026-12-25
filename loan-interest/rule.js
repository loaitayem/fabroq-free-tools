/* (c) 2026 FABROQ LLC. Terms of use: https://loaitayem.github.io/fabroq-free-tools/terms/ */
// Finds the rule a lender used for the interest from the charges themselves, then the charges that don't follow it.
// Rows come oldest first: { day: whole days, interest: cents or null, balance: cents after the row }.
const DAY = 864e5, leap = y => y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0);
const ymd = d => { const t = new Date(d * DAY); return [t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate()] };
const yearPart = (a, b) => { let s = 0; while (a < b) { const y = ymd(a)[0], end = Math.min(b, Date.UTC(y + 1, 0, 1) / DAY); s += (end - a) / (leap(y) ? 366 : 365); a = end } return s };
const thirty = (a, b) => { const [y, m, d] = ymd(a), [Y, M, D] = ymd(b); return (Y - y) * 360 + (M - m) * 30 + Math.min(D, 30) - Math.min(d, 30) };
const months = (a, b) => { const [y, m, d] = ymd(a), [Y, M, D] = ymd(b); return Math.max(0, Math.round((Y - y) * 12 + M - m + (D - d) / 30.4)) };
const RULES = [
  { id: '365', of: (a, b) => (b - a) / 365, base: 365 }, { id: '360', of: (a, b) => (b - a) / 360, base: 360 }, { id: '365.25', of: (a, b) => (b - a) / 365.25, base: 365.25 },
  { id: 'actual', of: yearPart, base: 365 }, { id: 'month', of: (a, b) => months(a, b) / 12 }, { id: '30/360', of: (a, b) => thirty(a, b) / 360, base: 360 },
  { id: '365', of: (a, b) => (b - a) / 365, base: 365, cents: true }, { id: '360', of: (a, b) => (b - a) / 360, base: 360, cents: true }, { id: '365.25', of: (a, b) => (b - a) / 365.25, base: 365.25, cents: true },
];
const SLACK = 1.01; // a cent either way: lenders round up, down and to the nearest

// What each charge was counted on: the balance, and from which day to which.
// Also the entries that can't be compared, each with the reason. rows[i].undo = k takes back the charge of row k.
export function periods(rows) { const r = walk(rows); return r.list }
function walk(rows) {
  const list = [], skipped = [], gone = new Set(), start = {}; let from = -1, last = null;
  const build = (first, i) => {
    const parts = []; let bal = rows[first].balance, at = rows[first].day;
    for (let k = first + 1; k <= i; k++) { if (gone.has(k)) continue; if (rows[k].day > at) { if (bal !== null) parts.push({ bal, from: at, to: rows[k].day }); at = rows[k].day } if (rows[k].balance !== null) bal = rows[k].balance }
    return parts;
  };
  rows.forEach((r, i) => {
    if (r.interest === null || r.interest === undefined) {
      if (r.undo >= 0 && start[r.undo] >= 0) { for (let k = r.undo; k <= i; k++) gone.add(k); from = start[r.undo]; last = null }
      else if (from < 0 && r.balance !== null) from = i;
      return;
    }
    if (from < 0) skipped.push({ row: i, why: 'start' });
    else if (r.day <= rows[from].day) { if (last && last.row === from) (last.more ??= []).push(i); skipped.push({ row: i, why: 'same' }); if (last) last.row2 = i }
    else {
      const parts = build(from, i); start[i] = from;
      if (!parts.length || parts.some(x => !(x.bal > 0))) { skipped.push({ row: i, why: 'balance' }); last = null }
      else {
        const zero = []; for (let k = from + 1; k < i; k++) if (rows[k].zero && !gone.has(k) && rows[k].day > rows[from].day && rows[k].day < r.day) zero.push(k);
        last = { row: i, prev: from, interest: r.interest, parts, days: r.day - rows[from].day }; if (zero.length) last.after = zero.reverse().map(k => ({ prev: k, parts: build(k, i), days: r.day - rows[k].day }));
        list.push(last);
      }
    }
    from = i;
  });
  return { list, skipped };
}
// Balance times time for one charge. `shift` moves the day on which a payment in between begins to count.
function weight(p, rule, shift = 0) {
  if (rule.id === 'month') return p.parts.length ? p.parts[0].bal * rule.of(p.parts[0].from, p.parts[p.parts.length - 1].to) : 0;
  return p.parts.reduce((s, x, i) => { const a = x.from + (i ? shift : 0), b = x.to + (i < p.parts.length - 1 ? shift : 0); return s + (b > a ? x.bal * rule.of(a, b) : 0) }, 0);
}
// The yearly rates that give this charge, as a range.
function range(p, rule, shift) {
  const w = weight(p, rule, shift); if (!(w > 0) || !(p.interest > 0)) return null;
  if (!rule.cents) return [(p.interest - SLACK) / w, (p.interest + SLACK) / w];
  if (p.parts.length !== 1 || p.interest % p.days) return null;
  const a = p.interest / p.days, k = rule.base / p.parts[0].bal; return [(a - .5) * k, (a + .5) * k];
}
const predict = (p, rule, shift, rate) => rule.cents && p.parts.length === 1 ? Math.round(p.parts[0].bal * rate / rule.base) * p.days : weight(p, rule, shift) * rate;
// The roundest percentage inside a range.
export function neat(lo, hi) {
  for (let d = 0; d <= 6; d++) { const k = 10 ** d, v = Math.ceil(lo * 100 * k - 1e-7); if (v / k <= hi * 100 + 1e-9 && v > 0) { const mid = Math.round((lo + hi) * 50 * k); return { percent: (mid / k >= lo * 100 && mid / k <= hi * 100 ? mid : v) / k, digits: d } } }
  return { percent: +((lo + hi) * 50).toFixed(6), digits: 7 };
}
const CHANGE = 2.6; // a new rate has to explain at least three charges
function fit(ps, rule, shift, told) {
  const R = ps.map(p => range(p, rule, shift)), cand = [...new Set(R.filter(Boolean).map(r => r[0] + 1e-13))]; cand.push(...told);
  if (!cand.length) return null;
  const K = cand.length, cost = new Float64Array(K), back = []; 
  for (let i = 0; i < ps.length; i++) {
    let m = 0; for (let k = 1; k < K; k++) if (cost[k] < cost[m]) m = k;
    const best = cost[m] + CHANGE, from = new Int32Array(K);
    for (let k = 0; k < K; k++) { if (i && best < cost[k]) { cost[k] = best; from[k] = m } else from[k] = k; const r = R[i]; if (!r || cand[k] < r[0] || cand[k] > r[1]) cost[k]++ }
    back.push(from);
  }
  let k = 0; for (let j = 1; j < K; j++) if (cost[j] < cost[k]) k = j;
  const path = Array(ps.length); for (let i = ps.length - 1; i >= 0; i--) { path[i] = k; k = back[i][k] }
  const runs = []; path.forEach((c, i) => { const last = runs[runs.length - 1]; if (last && last.c === c) last.to = i; else runs.push({ c, from: i, to: i }) });
  let score = -CHANGE * (runs.length - 1);
  for (const run of runs) {
    let lo = 0, hi = Infinity; run.fits = [];
    for (let i = run.from; i <= run.to; i++) if (R[i] && cand[run.c] >= R[i][0] && cand[run.c] <= R[i][1]) { run.fits.push(i); lo = Math.max(lo, R[i][0]); hi = Math.min(hi, R[i][1]) }
    run.lo = lo; run.hi = hi; const n = neat(lo, hi); const own = told.find(x => x >= lo - 1e-12 && x <= hi + 1e-12); run.told = own !== undefined;
    run.percent = run.told ? +(own * 100).toFixed(8) : n.percent; run.digits = n.digits; score += run.fits.length - .12 * (run.told ? 0 : n.digits) + (run.told ? .5 : 0); delete run.c;
  }
  return { rule, shift, runs, score, fits: runs.reduce((s, r) => s + r.fits.length, 0) };
}

// { rows, told: yearly rate in percent, a list of rates, or null } -> what the page says
export function check({ rows, told = null }) {
  const { list: ps, skipped } = walk(rows), rates = [told].flat().filter(x => x > 0).map(x => x / 100), zeros = rows.map((r, i) => r.zero ? i : -1).filter(i => i >= 0);
  if (!rows.some(r => r.interest) && zeros.length > 1) return { state: 'zero', zeros, checked: 0, skipped };
  if (ps.length < 4) return { state: 'few', checked: ps.length, skipped };
  const several = ps.some(p => p.parts.length > 1), all = [];
  for (const rule of RULES) for (const shift of several && !rule.cents && rule.id !== 'month' ? [0, -1, 1] : [0]) { const f = fit(ps, rule, shift, rates); if (f) { f.score -= (rule.cents ? .3 : 0) + (shift ? .1 : 0); all.push(f) } }
  all.sort((a, b) => b.score - a.score); const best = all[0];
  if (!best || best.fits < Math.max(3, ps.length * .6)) return { state: 'none', checked: ps.length, skipped, fits: best ? best.fits : 0, implied: ps.map(p => ({ row: p.row, percent: 100 * p.interest / weight(p, RULES[0]) })) };
  const same = (a, b) => a.rule.id === b.rule.id && !!a.rule.cents === !!b.rule.cents;
  const others = []; for (const f of all.slice(1)) if (f.fits >= best.fits && f.runs.length <= best.runs.length && !same(f, best) && !others.some(o => same(o, f))) others.push(f);
  const { rule, shift, runs } = best, charges = [], at = n => runs[n].percent / 100, hits = (v, w) => Math.abs(v - w) <= SLACK + .01;
  runs.forEach((run, n) => { for (let i = run.from; i <= run.to; i++) { const p = ps[i], want = predict(p, rule, shift, at(n)); charges.push({ row: p.row, days: p.days, interest: p.interest, want: Math.round(want), ok: run.fits.includes(i), run: n, why: null, p }) } });
  charges.forEach((c, i) => {
    if (c.ok) return; const { p } = c;
    // Two entries on one day that make up the charge together.
    if (p.more) { const all = p.interest + p.more.reduce((s, k) => s + rows[k].interest, 0); if (hits(predict(p, rule, shift, at(c.run)), all)) { Object.assign(c, { ok: true, interest: all, with: p.more }); for (const k of p.more) skipped.splice(skipped.findIndex(x => x.row === k), 1); return } }
    // A month for which nothing was charged: the next charge counts from there.
    for (const q of p.after || []) { const v = predict({ ...p, ...q }, rule, shift, at(c.run)); if (q.parts.length && q.parts.every(x => x.bal > 0) && hits(v, p.interest)) { Object.assign(c, { ok: true, want: Math.round(v), days: q.days, free: { row: q.prev, from: p.prev, worth: Math.round(predict(p, rule, shift, at(c.run)) - v) } }); return } }
    // The rate changed between two charges: part of the time at the old one, the rest at the new one.
    for (const [a, b] of [[c.run, c.run + 1], [c.run - 1, c.run]]) {
      if (a < 0 || b >= runs.length || rule.id === 'month' || !(i === runs[a].to || i === runs[b].from)) continue;
      const first = p.parts[0].from, end = p.parts[p.parts.length - 1].to, days = [];
      for (let d = first + 1; d < end; d++) { let v = 0; for (const x of p.parts) { if (x.from < d) v += weight({ parts: [{ ...x, to: Math.min(d, x.to) }] }, rule) * at(a); if (x.to > d) v += weight({ parts: [{ ...x, from: Math.max(d, x.from) }] }, rule) * at(b) } if (hits(v, p.interest)) days.push({ d, v }) }
      if (!days.length || days.length > 8) continue;
      const own = days.find(x => rows.some(r => r.day === x.d)), x = own || days[days.length >> 1];
      Object.assign(c, { ok: true, want: Math.round(x.v), run: b, split: { day: x.d, sure: !!own || days.length === 1, old: a } }); return;
    }
  });
  charges.forEach(c => { if (!c.ok) c.why = reason(c, at(c.run), rule, shift, rows) });
  // Two neighbours that miss by the same number of days, or the same money, in opposite directions.
  for (let i = 1; i < charges.length; i++) {
    const a = charges[i - 1], b = charges[i]; if (a.ok || b.ok || a.pair || b.pair) continue;
    if (a.why && b.why && a.why.kind === 'days' && b.why.kind === 'days' && a.why.days - a.days === b.days - b.why.days) { a.why = { kind: 'moved', with: b.row, days: a.why.days, other: b.why.days, of: b.days }; b.why = { kind: 'moved', with: a.row, days: b.why.days, other: a.why.days, of: a.days }; a.pair = b.pair = true }
    else if (Math.abs(a.interest - a.want + b.interest - b.want) <= 2) { a.why = { kind: 'evens', with: b.row }; b.why = { kind: 'evens', with: a.row }; a.pair = b.pair = true }
  }
  charges.forEach(c => { delete c.p; delete c.pair });
  return { state: 'rule', checked: ps.length, fits: charges.filter(c => c.ok).length, skipped, rule: rule.id, cents: !!rule.cents, shift, runs: runs.map(r => ({ from: ps[r.from].row, to: ps[r.to].row, percent: r.percent, digits: r.digits, lo: r.lo * 100, hi: r.hi * 100, told: r.told, fits: r.fits.length })), others: others.map(o => ({ rule: o.rule.id, cents: !!o.rule.cents, percent: o.runs.map(r => r.percent), digits: Math.max(...o.runs.map(r => r.digits)) })), charges };
}
// An ordinary explanation for a charge that misses, if one fits to the cent.
function reason(c, rate, rule, shift, rows) {
  const { p } = c, hit = v => Math.abs(v - p.interest) <= SLACK + .01, first = p.parts[0], last = p.parts[p.parts.length - 1];
  // The balance from before an earlier payment
  for (let k = p.prev - 1, n = 0; k >= 0 && n < 3; k--, n++) if (rows[k].balance !== null && rows[k].balance !== first.bal && hit(predict({ ...p, parts: [{ ...first, bal: rows[k].balance }, ...p.parts.slice(1)] }, rule, shift, rate))) return { kind: 'balance', of: k, used: rows[k].balance };
  if (p.parts.length > 1) for (const x of p.parts) if (hit(predict({ ...p, parts: [{ bal: x.bal, from: first.from, to: last.to }] }, rule, 0, rate))) return { kind: 'whole', used: x.bal };
  if (hit(2 * c.want)) return { kind: 'twice' };
  if (p.parts.length === 1) {
    if (rule.id === 'month') { for (let m = 0; m <= 3; m++) if (hit(first.bal * rate * m / 12)) return { kind: 'months', months: m } }
    else for (let d = 1; d <= p.days + 40; d++) if (d !== p.days && hit(predict({ ...p, days: d, parts: [{ ...first, to: first.from + d }] }, rule, shift, rate))) return { kind: 'days', days: d };
  }
  const r = p.interest / c.want * rate * 100, w = 100 * rate * SLACK / c.want, n = neat((r - w) / 100, (r + w) / 100);
  return n.digits <= 2 && p.interest >= 1000 ? { kind: 'rate', percent: n.percent } : null;
}
// Does every balance follow from the one before? `skip` counts the rows where the balance moved and no column says by how much.
export function sums(rows) {
  const b0 = r => (r.booked ?? r.interest ?? 0), num = v => v === null || v === undefined ? null : v;
  const ways = { principal: (r, b) => num(r.principal) === null ? null : b - r.principal, flow: (r, b) => num(r.flow) === null ? null : b + r.flow };
  const fees = Math.max(0, ...rows.map(r => r.fees ? r.fees.length : 0));
  for (let m = 0; m < 1 << Math.min(fees, 3); m++) ways['payment' + m] = (r, b) => num(r.payment) === null ? null : b + b0(r) - r.payment + (r.fees || []).reduce((s, f, k) => s + (m >> k & 1 ? f || 0 : 0), 0);
  let best = null;
  for (const [id, f] of Object.entries(ways)) {
    const bad = [], skip = []; let n = 0, ok = 0;
    for (let i = 1; i < rows.length; i++) { if (rows[i].balance === null || rows[i - 1].balance === null) continue; const v = f(rows[i], rows[i - 1].balance); if (v === null || Number.isNaN(v)) { if (Math.abs(rows[i].balance - rows[i - 1].balance) > 1) skip.push(i); continue } n++; Math.abs(v - rows[i].balance) <= 1 ? ok++ : bad.push({ row: i, want: v }) }
    if (n && ok >= n * .7 && (!best || ok > best.ok)) best = { id, n, ok, bad, skip };
  }
  return best;
}
