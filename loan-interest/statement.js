/* (c) 2026 FABROQ LLC. Terms of use: https://loaitayem.github.io/fabroq-free-tools/terms/ */
// From a pasted table to loan rows: which column is the interest, the balance, the payment; oldest first; which lines were left out.
import { table, money, decimalOf, grouped, dates, dateParts, plain, coin, TOTAL, show } from './read.js';
export { table, show, money };
const H = {
  balance: [/\b(principal|loan|closing|ending|remaining|outstanding|current|unpaid)\b.*\bbalance\b|\bbalance\b.*\b(after|principal)\b|\bprin(\.|cipal)? bal/i, /\bbal(ance|\.)?\b|outstanding|remaining|saldo|restschuld|solde/i],
  interest: [/^\W*interest( (paid|charged|amount|portion|payment|applied|accrued))?\W*$|\b(to|applied to|towards) interest\b|^zinsen?$|^int[ée]r[êe]ts?$/i, /\binterest\b|\bint\.?\b|zins/i],
  principal: [/^\W*principal( (paid|amount|portion|payment|applied))?\W*$|\b(to|applied to|towards) principal\b|^tilgung$/i, /\bprincipal\b|\bprin\.?\b|\bcapital\b/i],
  payment: [/\bpayment( amount)?\b|\b(total|amount) paid\b|\bpaid\b/i, /\b(amount|total|credit|repayment|payment)\b|\brate$/i],
  fee: [/\b(late|other)? ?(fee|charge)s?\b/i, /\bfees?\b|\bescrow\b/i],
  debit: [/^\W*(debits?|charges?|withdrawals?|money out|dr)\W*(\(.*\))?$/i], credit: [/^\W*(credits?|deposits?|money in|cr)\W*(\(.*\))?$/i],
};
const FEE = /\b(fees?|late charges?|escrow|insurance|taxes)\b/i, OWING = /\b(unpaid|outstanding|owed|carried|capitali[sz]ed)\b.*\binterest\b/i, GROUP = /\b(loan|group|account|acct|award|sequence|seq|note|disbursement)\b/i, RATE = /\brate\b|zinssatz|\btaux\b/i;
// whole cents, however many decimals the list shows
const cents = (text, style) => { const m = money(text, style); return m ? Math.round(Number(`${m.whole}.${m.part || 0}`) * 100) * (m.minus ? -1 : 1) : null };
const percent = text => { const m = /^\s*(\d{1,2}(?:[.,]\d{1,6})?)\s*%?\s*$/.exec(text); const v = m ? +m[1].replace(',', '.') : 0; return v > .4 && v < 60 ? v : null };
const NOT = { interest: /rate|year|ytd|to date|\bpaid to\b|thru|through|balance|unpaid|owed/i, principal: /balance/i, payment: /\bdate\b|number|\bno\b|due|method|type|interest|principal|balance/i, balance: /date|interest|escrow/i, fee: /balance|rate/i, debit: /balance/i, credit: /balance/i };
const INTEREST = /\binterest\b|\bint\b\.?|finance charge|zins|int[ée]r[êe]t/i, NOTINTEREST = /rate (change|notice|adjust)|change (of|in|to) (the )?interest|interest rate|principal and interest|\bp ?& ?i\b|payment/i;
const rank = (kind, name) => { if (!name || NOT[kind] && NOT[kind].test(name)) return 0; const i = H[kind].findIndex(x => x.test(name)); return i < 0 ? 0 : 3 - i };

// Guesses the columns: first by their names, then by the arithmetic between them.
export function columns(t) {
  const n = t.wide, style = decimalOf(t.rows.flat()) || grouped(t.rows.flat()) || '.', num = Array.from({ length: n }, (_, k) => t.rows.map(r => cents(r[k], style)));
  const ks = [...Array(n).keys()].filter(k => !t.dated.includes(k) && num[k].filter(v => v !== null).length >= Math.max(1, t.rows.length * .08)), at = { date: t.at.date, balance: -1, interest: -1, principal: -1, payment: -1, fee: -1, debit: -1, credit: -1, text: -1 }, used = new Set();
  if (t.head) for (const kind of ['balance', 'interest', 'principal', 'fee', 'debit', 'credit', 'payment']) { let best = -1, b = 0; for (const k of ks) { if (used.has(k)) continue; const s = rank(kind, plain(t.head[k])); if (s > b) { b = s; best = k } } if (best >= 0) { at[kind] = best; used.add(best) } }
  if (at.date >= 0 && t.dated.length > 1 && t.head) { const post = t.dated.find(k => /effective/i.test(t.head[k])) ?? t.dated.find(k => /\b(paid|payment|received|posted|posting|transaction)\b/i.test(t.head[k])) ?? t.dated.find(k => !/due/i.test(t.head[k])); if (post !== undefined) at.date = post }
  if (at.balance < 0 || at.interest < 0) {
    const abs = num.map(c => c.map(v => v === null ? null : Math.abs(v))), step = (b, p) => { let ok = 0, all = 0; for (let i = 1; i < t.rows.length; i++) { const x = abs[b][i], y = abs[b][i - 1], v = abs[p][i], w = abs[p][i - 1]; if (x === null || y === null) continue; all++; if (v && Math.abs(y - x - v) <= 1 || w && Math.abs(x - y - w) <= 1) ok++ } return all ? ok / all : 0 };
    let top = .6; if (at.balance < 0) for (const b of ks) for (const p of ks) if (b !== p) { const s = step(b, p); if (s > top) { top = s; at.balance = b; if (at.principal < 0) at.principal = p } }
    if (at.balance >= 0 && at.principal >= 0 && at.interest < 0) { let b = .6; for (const pay of ks) for (const i of ks) if (new Set([pay, i, at.balance, at.principal]).size === 4) { const s = t.rows.filter((_, r) => abs[pay][r] && abs[i][r] !== null && Math.abs(abs[pay][r] - abs[i][r] - (abs[at.principal][r] || 0)) <= 1).length / t.rows.length; if (s > b) { b = s; at.payment = pay; at.interest = i } } }
  }
  const words = [...Array(n).keys()].filter(k => !t.dated.includes(k) && num[k].filter(v => v !== null).length < t.rows.length * .3 && t.rows.some(r => INTEREST.test(r[k])));
  if (at.interest < 0 && words.length) { at.text = words[0]; if (at.payment < 0 && at.debit < 0 && at.credit < 0) at.payment = ks.find(k => k !== at.balance && k !== at.fee) ?? -1 }
  const taken = [at.balance, at.interest, at.principal, at.payment, at.debit, at.credit];
  at.fees = t.head ? ks.filter(k => !taken.includes(k) && FEE.test(t.head[k]) && !/balance|rate|date/i.test(t.head[k])) : [];
  at.unpaid = t.head ? ks.find(k => !taken.includes(k) && OWING.test(t.head[k])) ?? -1 : -1;
  at.rate = t.head ? [...Array(n).keys()].find(k => !taken.includes(k) && !t.dated.includes(k) && RATE.test(plain(t.head[k])) && t.rows.filter(r => percent(r[k]) !== null).length > t.rows.length * .5) ?? -1 : -1;
  at.group = group(t, at, taken);
  return { ...at, money: ks, style };
}
// Several loans in one list: a column that says which loan a row belongs to.
function group(t, at, taken) {
  for (let k = 0; k < t.wide; k++) {
    if (taken.includes(k) || t.dated.includes(k) || at.fees.includes(k) || k === at.rate || k === at.unpaid) continue;
    const by = new Map(); t.rows.forEach(r => { if (r[k]) by.set(r[k], [...by.get(r[k]) || [], r]) }); const full = [...by.values()].reduce((s, l) => s + l.length, 0);
    if (by.size < 2 || by.size > 20 || full < t.rows.length * .9) continue;
    const head = t.head ? plain(t.head[k]) : '', named = GROUP.test(head) && !/balance|type|amount|date|payment|description/i.test(head);
    const charged = l => at.interest >= 0 && l.filter(r => cents(r[at.interest], at.style ?? '.')).length >= 2, days = l => new Set(l.map(r => r[at.date])), lists = [...by.values()];
    if (named && lists.filter(l => l.length > 1).length > 1) return k;
    if (at.date >= 0 && lists.every(charged)) { const first = days(lists[0]); if (lists.slice(1).every(l => [...days(l)].filter(d => first.has(d)).length >= l.length * .7)) return k }
  }
  return -1;
}
export const groups = (t, at) => at.group < 0 ? [] : [...new Set(t.rows.filter(r => dateParts(r[at.date] || '')).map(r => r[at.group]).filter(Boolean))];

export function statement(t, at, dayFirst, only) {
  const style = at.style, which = only ?? groups(t, at)[0], val = (r, k) => k < 0 || k === undefined ? null : cents(r[k], style), left = [];
  const lines = t.rows.map((r, line) => ({ r, line })).filter(x => at.group < 0 || x.r[at.group] === which || !x.r[at.group]);
  const when = at.date >= 0 ? dates(lines.map(x => x.r[at.date]), dayFirst) : { at: lines.map(() => null) }; let rows = [];
  // The sign most entries carry is the ordinary one; the others run the other way.
  const way = l => { const v = l.filter(Boolean); return v.filter(x => x < 0).length > v.length / 2 ? -1 : 1 }, turn = k => way(lines.map(x => val(x.r, k))), sP = turn(at.principal), sM = turn(at.payment), sU = turn(at.unpaid);
  const own = r => { const said = at.interest < 0 && at.text >= 0 ? r[at.text] : ''; return INTEREST.test(said) && !NOTINTEREST.test(said) };
  const raw = r => { if (at.interest >= 0) return val(r, at.interest); if (!own(r)) return null; const d = val(r, at.debit), c = val(r, at.credit); return d ? d : c ? -c : val(r, at.payment) ?? d ?? c };
  const sI = way(lines.map(x => raw(x.r)));
  lines.forEach(({ r, line }, i) => {
    const words = r.filter(Boolean).join(' '); if (when.at[i] === null) { left.push({ line, words, why: 'date' }); return }
    if (TOTAL.test(words) || r.some(c => /^(grand |sub)?-?totals?:?$/i.test(c))) { left.push({ line, words, why: 'total' }); return }
    const v = raw(r), balance = val(r, at.balance), mine = own(r); if (balance === null && !v) { left.push({ line, words, why: 'balance' }); return }
    const d = val(r, at.debit), c = val(r, at.credit), p = val(r, at.principal), m = mine ? null : val(r, at.payment), signed = v === null ? null : v * sI;
    rows.push({ line, time: when.at[i], day: Math.round(when.at[i] / 864e5), date: r[at.date], words, interest: signed > 0 ? signed : null, booked: signed || 0, credit: signed < 0 ? -signed : 0, zero: signed === 0, principal: p === null ? null : p * sP, payment: m === null ? null : m * sM, fees: at.fees.map(k => val(r, k)), flow: d === null && c === null ? null : Math.abs(d || 0) - Math.abs(c || 0), unpaid: val(r, at.unpaid) === null ? null : val(r, at.unpaid) * sU, rate: at.rate >= 0 ? percent(r[at.rate]) : null, balance });
  });
  const owed = rows.filter(r => r.balance < 0).length > rows.filter(r => r.balance > 0).length; if (owed) rows.forEach(r => { if (r.balance !== null) r.balance = -r.balance });
  let down = 0, up = 0; for (let i = 1; i < rows.length; i++) rows[i].day < rows[i - 1].day ? down++ : rows[i].day > rows[i - 1].day && up++;
  const turned = down > up; if (turned) rows.reverse();
  const jumps = turned ? up : down; if (jumps) rows = rows.map((r, i) => [r, i]).sort((a, b) => a[0].day - b[0].day || a[1] - b[1]).map(x => x[0]);
  // Interest left unpaid is carried to the next payment. What arose in a month is what was paid plus what was left, less what was brought.
  let carried = false; if (at.unpaid >= 0) { let before = 0; rows.forEach(r => { if (r.unpaid === null) return; const arose = r.booked + r.unpaid - before; if (r.interest !== null && arose > 0 && arose !== r.interest) { r.paid = r.interest; r.interest = arose; carried = true } before = r.unpaid }) }
  // A payment taken back: the same interest the other way, and the balance as it was.
  rows.forEach((r, i) => { if (!r.credit) return; for (let k = i - 1; k > 0; k--) if (rows[k].interest === r.credit && !rows.some(x => x.undo === k) && rows[k - 1].balance === r.balance) { r.undo = k; break } });
  const kinds = new Set(t.rows.flat().map(coin).filter(Boolean)), sign = kinds.size === 1 ? (t.rows.flat().join(' ').match(/[$€£₹¥]/) || [''])[0] : '';
  return { rows, left, style, places: 2, sign, unsure: !!when.unsure, dayFirst: when.dayFirst, turned, carried, group: which, rates: [...new Set(rows.map(r => r.rate).filter(Boolean))] };
}
