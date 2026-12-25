/* (c) 2026 FABROQ LLC. Terms of use: https://loaitayem.github.io/fabroq-free-tools/terms/ */
// Reads what a bank or an accounting program exports, and works out who was paid, how, and what counts towards a 1099.
// Rules: IRS Instructions for Forms 1099-MISC and 1099-NEC (Rev. December 2026) and for Form 1099-K (Rev. December 2026).

export const LIMIT = { 2025: 60000, 2026: 200000 };                  // in cents, "at least"
export const usd = c => (c < 0 ? '\u2212' : '') + '$' + (Math.abs(c) / 100).toFixed(2).replace(/\B(?=(\d{3})+\.)/g, ',');

// ---------- reading ----------
export function cents(text) {
  let t = String(text ?? '').replace(/[\u00a0\u202f\u2009]/g, ' ').replace(/[\u2212\u2013\u2014]/g, '-').trim(); if (!/\d/.test(t)) return null;
  const word = /^(.*[\d)])\s*(dr|cr)\.?$/i.exec(t); if (word) { const v = cents(word[1]); return v === null ? null : /dr/i.test(word[2]) ? -Math.abs(v) : Math.abs(v) }
  let minus = false; t = t.replace(/\bUSD\b|\$/gi, '').trim();
  if (/^\(.*\)$/.test(t)) { minus = true; t = t.slice(1, -1).trim() }
  if (/^-|-$/.test(t)) { minus = !minus; t = t.replace(/^-\s*|\s*-$/g, '') } else t = t.replace(/^\+\s*/, '');
  if (!/^(\d{1,3}(,\d{3})+|\d+)?(\.\d{0,4})?$/.test(t) || !/\d/.test(t)) return null;
  const v = Math.round(Number(t.replace(/,/g, '')) * 100); return minus && v ? -v : v;
}
const MONTH = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ');
export function day(text) {
  const t = String(text ?? '').trim().replace(/[T ]\d{1,2}:\d{2}.*$/, ''); let m, y, a, d;
  if (m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(t)) [, y, a, d] = m.map(Number);
  else if (m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})$/.exec(t)) [, a, d, y] = m.map(Number);
  else if (m = /^(?:[a-z]{3,9},? )?([a-z]{3,9})\.? (\d{1,2}),? (\d{4})$/i.exec(t)) { a = MONTH.indexOf(m[1].slice(0, 3).toLowerCase()) + 1; d = +m[2]; y = +m[3] }
  else if (m = /^(\d{1,2})[- ]([a-z]{3,9})\.?[- ](\d{4}|\d{2})$/i.exec(t)) { a = MONTH.indexOf(m[2].slice(0, 3).toLowerCase()) + 1; d = +m[1]; y = +m[3] }
  else return null;
  if (y < 100) y += 2000; return a >= 1 && a <= 12 && d >= 1 && d <= 31 ? { y, m: a, d } : null;
}
// Runs of spaces go first, and no cell is longer than a bank would write: some of the searches below get slow on long ones.
const clean = c => c.replace(/\s+/g, ' ').trim().slice(0, 400);
export function grid(text, mark) {
  const out = []; let row = [], cell = '', q = false, quoted = false; const s = String(text).replace(/^\ufeff/, '').replace(/\r\n?/g, '\n') + '\n';
  const stop = new RegExp(`["\\n${mark}]`, 'g'), end = () => { if (quoted) (row.q ||= []).push(row.length); row.push(clean(cell)); cell = ''; quoted = false };
  for (let i = 0, j; i < s.length; i = j + 1) {                      // from one quote, separator or line end to the next
    if (q) j = s.indexOf('"', i); else { stop.lastIndex = i; j = stop.exec(s).index }
    if (j < 0) return null;                                          // a quote that never closes: not this separator, or not a table
    cell += s.slice(i, j); const c = s[j];
    if (q) { if (s[j + 1] === '"') { cell += '"'; j++ } else q = false }
    else if (c === '"') { if (cell.trim()) cell += c; else { q = quoted = true; cell = '' } }
    else { end(); if (c === '\n') { if (row.some(Boolean)) out.push(row); row = [] } }
  }
  return out;
}
// "2,500.00" without quotes is cut in two by its own comma: "2" and "500.00". Is cell k the front of such a sum, and k + 1 its tail?
const halves = (r, k, front, tail) => k >= 0 && k + 1 < r.length && !r.q?.includes(k) && !r.q?.includes(k + 1) && front.test(r[k]) && tail.test(r[k + 1]);
const BARE = /^[-+($ ]*\d{1,3}$/, HEADS = /(^|[\s$(-])\d{1,3}(\.\d{3})*$/, REST = /^\d{3}(\.\d{1,2})?\)?$/, REST2 = /^(\d{3}(\.\d{1,2})?|\d{2})\)?$/;
const HEAD = {
  date: /^(transaction |trans\.? |posting |posted |post |payment |effective |value )?date\b|^datetime$|^posted$/i,
  from: /^from$/i,
  account: /^(account|account name|bank account|paid from|from account)$/i,
  out: /^(debits?|withdrawals?|money out|paid out|payments? out|charges?|debit amount|amount debit|payments?)( amount)?( \(.*\))?$/i,
  back: /^(credits?|deposits?|money in|paid in|credit amount|amount credit|additions)( amount)?( \(.*\))?$/i,
  amount: /^(net |total |transaction |payment |paid )?(amount|total|paid)\b/i,
  who: /^(payee|vendor|supplier|contractor|paid to|pay to|to|recipient|name|display name|vendor name|payee name|merchant|merchant name|counterparty)$/i,
  what: /description|details|memo|narrative|transaction$|^payment for|note|reference/i,
  how: /method|^type$|transaction type|payment type|paid (by|with|from)|^account type$|^how/i,
  status: /^((transaction|payment|transfer) )?(status|state)$/i,
  check: /^(check|chk|cheque|serial)\b|^(num|no\.?|number|ref no\.?)$|check (or slip )?(#|no|num)/i,
};
// What a bank writes next to a payment that never went through, and next to one that hasn't yet.
const VOID = /^(?!partial).*\b(fail(ed|ure)?|cancell?ed|void(ed)?|declined|rejected|returned|reversed|denied|expired|blocked|refused|error|unsuccessful|bounced|nsf|insufficient|stop(ped)?|unpaid|not (sent|processed|paid|completed?|cleared)|refunded)\b/i;
// Any other word than these is named on the page: the payment is counted, but somebody should look.
const PAID = /^(payment |transfer |transaction )?(paid|complete[d]?|cleared|posted|sent|success(ful)?|succeeded|settled|processed|approved|accepted|delivered|deposited|received|done|closed|reconciled|matched|categorized|reviewed|printed|paid in full)$/i;
const doubt = t => /[a-z]{3}/i.test(t) && !PAID.test(t.trim());
// Something that reads like a sum of money inside a line of text
const MONEY = /(?<![\w.\/-]|\d,)-?\(?-?\$ ?-?\d[\d,]*(?:\.\d{1,2})?\)?(?![\d\/%]|[.,]\d)|(?<![\w.\/]|\d,)\(?-?(?:\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?|\d+\.\d{2}|\d{1,3}(?:\.\d{3})*,\d{2})\)?(?![\d\/%]|[.,]\d)/g;
const sums = t => String(t).match(MONEY) || [];
const some = (list, f) => list.length ? list.filter(f).length / list.length : 0;
// One pasted or opened list -> its lines of money going out (and coming back).
// Lines with a sum it can't place are never dropped quietly: they come back in `skipped`, and in `odd` when only the sign is strange.
// first: in copied lines with two sums at the end, the first is the payment and the second the balance.
export function read(text, flip = null, title = '', first = false) {
  let best = null;
  // "1,200.00": a comma that only parts the thousands doesn't part the columns.
  // A line of text that ends in such a sum, with a space or a dollar sign before it, was typed by hand, also with commas in it.
  const top = text.trimStart().split('\n')[0], typing = !(/,/.test(top) && !/\d/.test(top)) && text.split('\n').some(l => !/^\s*"?[\d\/.-]+"?,(?! )/.test(l) && /([^",\s][ \t]+-?\(?\$?|,[ \t]+-?\(?\$?|\$)\d{1,3}(,\d{3})+(\.\d{1,2})?\)?\s*$/.test(l));
  const commas = !typing && /,/.test(text.replace(/(\d),(?=\d{3}(?!\d))/g, '$1').replace(/(\.\d{3}),(?=\d\d(?!\d))/g, '$1').replace(/[a-z]{3,9}\.? \d{1,2}, ?\d{4}/gi, ''));
  for (const mark of ['\t', ',', ';', '|']) {
    if (mark === ',' && !commas) continue;
    const g = grid(text, mark); if (!g) continue; const n = {}; g.forEach(r => { if (r.length > 1) n[r.length] = (n[r.length] || 0) + 1 });
    const size = Object.keys(n).reduce((a, b) => n[b] > (n[a] || 0) ? b : a, 0), score = (n[size] || 0) * Math.min(+size, 6); if (!best || score > best.score) best = { g, score, size: +size };
  }
  if (!best) return { error: 'quote' };
  let g = best.g, head = -1;
  const typed = best.size < 2; if (typed) g = loose(text, first);
  for (let i = 0; i < Math.min(25, g.length); i++) { const r = g[i], hit = k => r.some(c => HEAD[k].test(c)); if (r.filter(Boolean).length > 1 && !r.some(c => cents(c) !== null && /\d/.test(c) || day(c)) && (hit('amount') || hit('out') || hit('date')) && (hit('who') || hit('what') || hit('date'))) { head = i; break } }
  const names = head >= 0 ? g[head] : [], body = g.slice(head + 1), wide = Math.max(0, ...body.map(r => r.length)), cols = [...Array(wide).keys()];
  // Without a header, a line whose sum was cut can't help to say which column holds the money.
  const torn = r => !typed && head < 0 && r.some((c, k) => halves(r, k, HEADS, REST2)), sound = body.filter(r => !torn(r)), full = k => (sound.length ? sound : body).map(r => r[k]).filter(Boolean);
  const named = (key, not = []) => cols.filter(k => !not.includes(k) && HEAD[key].test(names[k] || ''));
  const dated = cols.filter(k => some(full(k), x => day(x)) > .6), moneyed = cols.filter(k => !dated.includes(k) && some(full(k), x => cents(x) !== null) > .6);
  const at = { date: named('date').find(k => dated.includes(k)) ?? dated[0] ?? -1 };
  at.out = named('out').find(k => moneyed.includes(k)) ?? -1; at.back = named('back').find(k => moneyed.includes(k)) ?? -1;
  // "Amount billed" next to "Amount": what was asked for isn't what was paid, also when the paid column is hard to read.
  // What was paid comes before a plain amount, and a plain amount before what was billed.
  const paid = named('amount'), rank = k => /\bpaid\b|\bpayments?\b(?! due)/i.test(names[k]) ? 0 : /bill|\bdue\b|owed|invoice|open|original/i.test(names[k]) ? 2 : 1, filled = paid.filter(k => full(k).some(x => /\d/.test(x))).sort((a, b) => rank(a) - rank(b) || a - b), plainly = filled.filter(k => rank(k) < 2);
  at.amount = (plainly.length ? plainly : paid).find(k => moneyed.includes(k)) ?? (plainly.length < paid.length ? plainly[0] : -1) ?? -1;
  if (at.out < 0 && at.amount < 0) at.amount = moneyed.filter(k => !/balance|check|number|^no|id$/i.test(names[k] || '')).sort((a, b) => some(full(b), x => /\.\d\d\D*$/.test(x)) - some(full(a), x => /\.\d\d\D*$/.test(x)))[0] ?? -1;
  // The header names the column, but most of it is written oddly: better to read what's readable and show the rest.
  if (at.out < 0 && at.amount < 0) at.amount = named('amount').find(k => full(k).some(x => cents(x) !== null)) ?? -1;
  // "Payment" next to a separate amount column is usually a word about the line, or the part that went out.
  if (at.out >= 0 && at.back < 0 && at.amount >= 0) at.out = -1;
  at.status = named('status')[0] ?? -1; const used = [at.date, at.out, at.back, at.amount, at.status, ...dated];
  at.who = named('who', used).find(k => some(full(k), x => /[a-z]{2}/i.test(x)) > .5) ?? -1;
  at.what = named('what', [...used, at.who]).sort((a, b) => /description/i.test(names[b]) - /description/i.test(names[a]) || full(b).length - full(a).length)[0] ?? -1;
  if (at.who < 0 && at.what < 0) at.what = cols.filter(k => !used.includes(k)).sort((a, b) => words(full(b)) - words(full(a)))[0] ?? -1;
  at.account = named('account', [...used, at.who, at.what])[0] ?? -1; at.from = named('from')[0] ?? -1;
  at.how = named('how', [...used, at.who, at.what, at.account]); at.check = named('check', [...used, at.who, at.what])[0] ?? -1;
  if (typed && at.amount < 0 && body.some(r => r.two)) { at.amount = 2; at.what = 1 }
  if (at.out < 0 && at.amount < 0) return { error: 'amount', lines: body.length };
  if (at.who < 0 && at.what < 0) return { error: 'name', lines: body.length };
  // Amounts without a minus, and a column that says Debit or Credit: the word gives the direction.
  let side = -1;
  if (at.out < 0 && !full(at.amount).some(x => cents(x) < 0)) side = cols.find(k => !used.includes(k) && !/method|paid|how|payment type/i.test(names[k] || '') && some(full(k), x => IN.test(x) || OUT.test(x)) > .8 && full(k).some(x => DIR.test(x))) ?? -1;
  // QuickBooks lists the bill and its payment. Only the payment is money.
  const kind = cols.find(k => /transaction type|^type$/i.test(names[k] || '')) ?? -1, paper = r => kind >= 0 && /^(bill|vendor credit|purchase order|estimate|invoice|credit memo)$/i.test(r[kind] || ''), papers = body.some(r => kind >= 0 && /payment|expense|check/i.test(r[kind] || '')) ? body.filter(paper).length : 0;
  let minus = false;                                                 // a minus in a line I can't count still says which way the money goes
  const rows = [], skipped = [], size = head >= 0 ? names.length : typed ? 3 : best.size;
  // "2,500.00 DR" next to plain sums. With only CR written out, the plain ones are what was spent.
  const word = (x, w) => new RegExp('[\\d)]\\s*' + w + '\\.?$', 'i').test(x), amounts = at.amount >= 0 ? full(at.amount) : [], dr = amounts.some(x => word(x, 'dr')), cr = amounts.some(x => word(x, 'cr'));
  const lost = r => {                                                 // has this line a sum that nobody counted?
    const a = at.out >= 0 ? [r[at.out], r[at.back]] : [r[at.amount]]; if (a.some(x => /\d/.test(x || '') && cents(x) === null)) return true;
    return !a.some(Boolean) && r.some((x, k) => !dated.includes(k) && !(moneyed.includes(k) || /balance|\bbal\b/i.test(names[k] || '')) && (sums(x).length || typed && day((x || '').split(' ')[0]) && /\d{3}/.test(x.replace(/^\S+/, ''))));
  };
  // One cell more than the header has, and only on the lines that look cut: the comma inside the sum made it.
  const cut2 = r => [at.amount, at.out].some(k => halves(r, k, BARE, REST)), longer = body.filter(r => r.length > names.length), extra = head >= 0 && longer.every(cut2);
  // A fee or a tax larger than the payment itself isn't one, and a total isn't half as much again.
  const bare = c => Number(c.replace(/[^\d.]/g, '')), huge = (r, k) => /total|fee|tax/i.test(names[k + 1] || '') && bare(r[k + 1]) > bare(r[k]) * 1.5;
  for (const r of body) {
    if (papers && paper(r)) continue;
    const cell = k => k >= 0 ? r[k] || '' : '', label = [cell(at.who), cell(at.what)].join(' ');
    let v = null;
    if (at.out >= 0) { const o = cents(cell(at.out)), b = cents(cell(at.back)); v = o ? -Math.abs(o) : b ? Math.abs(b) : null } else v = cents(cell(at.amount));
    if (v && side >= 0) v = IN.test(cell(side)) ? Math.abs(v) : -Math.abs(v);
    if (v > 0 && cr && !dr && at.out < 0 && !word(cell(at.amount), 'cr')) v = -v;
    const when = day(cell(at.date)), total = (/^\W*(grand |sub)?-?totals?\b|^(beginning|ending|opening|closing) balance/i.test(label.trim() || r.find(Boolean) || '') || /^total( for)? /i.test(r.find(Boolean) || '')) && !when, text = r.filter(Boolean).join('  ').slice(0, 200);
    if (total) continue;
    // More cells than columns: a comma inside a sum or a name has pushed everything along.
    // Under one, a lone number in the money column with the rest of a sum after it is the same thing. Never joined: the number can be an invoice or hours.
    // Without a header nothing tells "check 104, 500.00" from "104,500.00", so such a line is shown and not counted.
    const severed = !typed && (head < 0 ? torn(r) : [at.amount, at.out].some(k => halves(r, k, BARE, REST) && (extra && r.length > names.length || (/\./.test(r[k + 1]) ? huge(r, k) || !/bal|total|fee|tax/i.test(names[k + 1] || '') || !r.slice(k + 2).some(Boolean) && r.length < names.length : !/bal|total|credit|debit|check|num|\bno\b|ref|fee|tax|#/i.test(names[k + 1] || ''))))), pushed = severed || r.slice(size).some(Boolean) && r.length > size, unread = at.out >= 0 && /\d/.test(cell(at.out)) && cents(cell(at.out)) === null;
    if (!v || pushed || unread) { if (pushed || unread || lost(r)) minus ||= r.some(c => /^[-(] ?\$?\d/.test(c) && !day(c)), skipped.push({ text: severed ? r.join(',').slice(0, 200) : text, two: !!r.two }); continue }
    rows.push({ when, v, who: cell(at.who), what: cell(at.what), how: at.how.map(cell).join(' | '), check: cell(at.check), account: cell(at.account), plus: /^\s*\+/.test(cell(at.amount)), from: cell(at.from), status: cell(at.status) });
  }
  // Which sign is money going out?
  let sign = -1, plain = false; const split = at.out >= 0, up = rows.filter(r => r.v > 0), down = rows.filter(r => r.v < 0);
  if (!split && side < 0 && !dr && !cr && !rows.some(r => r.plus)) {
    if (!down.length && !minus) { sign = 1; plain = true } else if (up.length) {
      const OUTW = /\b(check|withdrawal|purchase|bill ?pay|payment to|zelle (payment |transfer )?to|sent|debit|pos|fee|rent)\b/i, INW = /\b(autopay|payment\W+thank you|payment received|deposit|payment from|zelle (payment |transfer )?from|received|credit|refund|interest paid|return)\b/i, t = r => `${r.who} ${r.what} ${r.how}`;
      const s = l => l.reduce((n, r) => n + OUTW.test(t(r)) - INW.test(t(r)), 0); if (s(up) / up.length > s(down) / down.length + .05) sign = 1;
    }
  }
  if (flip && !split) sign = -sign;
  for (const r of rows) { r.out = Math.sign(r.v) === sign; r.cents = Math.abs(r.v) }
  if (at.from >= 0) for (const r of rows) if (!r.out && r.from) r.who = r.from;
  const gone = rows.filter(r => r.out && VOID.test(r.status)), kept = rows.filter(r => !VOID.test(r.status));
  // It says "payment to", and its sign says the money came in.
  const odd = kept.filter(r => !r.out && SENT.test(`${r.who} ${r.what}`) && !BACK.test(`${r.who} ${r.what} ${r.how}`) && !certain(name(r) || 'x') && guess(name(r) || 'x') !== 'own');
  return { rows: kept, gone, skipped, odd, words: dr || cr, sign, side: side >= 0, papers, mixed: !split && up.length > 0 && down.length > 0, plain, names, at, dates: at.date >= 0, accounts: accounts(kept, names, g.slice(0, Math.max(head, 0)), title) };
}
const SENT = /\b(zelle|payment|transfer|wire|sent|paid|pay|ach)\b[^,]{0,20}\bto:? +[a-z]/i, BACK = /\b(from|reversal|reversed|return(ed)?|refund(ed)?|credit|cancell?ed|deposit|thank you)\b/i;
const IN = /^(credit|cr|deposit|in|incoming|received|money in)$/i, OUT = /^(debit|dr|withdrawal|check|out|outgoing|sent|money out)$/i, DIR = /^(debit|credit|dr|cr|withdrawal|deposit|in|out|incoming|outgoing|money (in|out))$/i;
// Which account the money came from: a bank, a card or a payment app. A file is one account; a list from the books can hold several.
const CARDS = /\b(credit card|card|visa|master ?card|amex|american express|discover|ink (business|cash|unlimited|preferred)|ink|sapphire|spark|quicksilver|venture|platinum|cc)\b/i;
function accounts(rows, names, above, title) {
  const type = t => /\b(pay ?pal|venmo|cash ?app|square|stripe)\b/i.test(t) ? 'app' : CARDS.test(t) && !/checking|debit card/i.test(t) ? 'card' : 'bank', by = new Map();
  for (const r of rows) if (r.out && r.account) by.set(r.account, (by.get(r.account) || 0) + 1);
  if (by.size && by.size <= 12) return [...by].map(([name, n]) => ({ name, n, type: type(name) }));
  const h = names.join('|'), top = above.flat().join(' '), words = rows.map(r => `${r.who} ${r.what}`);
  const app = /funding source/i.test(h) && /destination/i.test(h) || /from email address|to email address|\basset type\b/i.test(h) || /\(@\w+\)/.test(top);
  const card = /card ?(no|num|member|holder)|last (4|four)/i.test(h) || /post(ed)? date|trans\.? date/i.test(h) && /category/i.test(h) && !/balance|check/i.test(h) || words.some(t => /\b(autopay )?payment\W+thank you/i.test(t));
  const t = title.replace(/[_.-]+/g, ' '), named = type(t), sure = /\b(credit card|visa|master ?card|amex|american express|venmo|pay ?pal|cash ?app)\b/i.test(t);
  // Money sent by ACH, Zelle, wire or check left a bank account, whatever the file is called. But one fee line doesn't turn a card into a bank:
  // most lines have to say so, and when the file and its lines disagree it's a guess, and the page says it.
  const out = rows.filter(r => r.out), n = out.length, bankish = out.filter(sentByBank).length, plastic = card || named !== 'bank';
  if (!app && plastic && bankish) return [{ name: '', n, type: bankish > n / 2 ? 'bank' : card ? 'card' : named, guess: 'lines' }];
  return [{ name: '', n, type: app ? 'app' : card ? 'card' : named, guess: !app && !card && named !== 'bank' && !sure && 'name' }];
}
const sentByBank = r => BANKISH.test(`${r.who} ${r.what}`) && !/\bfees?\b/i.test(`${r.who} ${r.what}`);
const BANKISH = /\bzelle\b|\bach\b|orig co name|\bdes:|\bwire (type|transfer|out|to)\b|\b(ppd|ccd)\b|\b(online|bill) ?(payment|transfer|pay)\b.* to [a-z]|^\W*(check|chk)( paid)? ?#? ?\d{2,}/i;
const words = l => some(l, x => /[a-z]{3}/i.test(x)) + l.reduce((n, x) => n + x.length, 0) / (l.length || 1) / 100;
// Typed or copied from a PDF: "01/14/2026 Zelle to Jose Ramirez 1,200.00"
function loose(text, first) {
  return String(text).split(/\r?\n/).map(l => l.replace(/\s+/g, ' ').trim()).filter(Boolean).map(l => {
    const not = ['', l.slice(0, 400), '']; if (l.length > 1000) return not;
    const m = /^(.*?)(?: ?, |(?<!\d),| )(\(?-?\s*\$?\s*-?[\d,]*\d(?:\.\d{1,2})?\)?-?(?:\s?(?:dr|cr)\b\.?)?)\s*$/i.exec(l); if (!m) return not;
    let [, rest, sum] = m; const d = /^(\d{1,2}[-/]\d{1,2}[-/]\d{2,4}|\d{4}-\d{2}-\d{2}|\d{1,2}[- ][A-Za-z]{3,9}\.?[- ](?:\d{4}|\d{2})|[A-Za-z]{3,9}\.? \d{1,2},? \d{4})(?:\s*,\s*|\s+)(.*)$/.exec(rest), when = d && day(d[1]) ? d[1] : ''; if (when) rest = d[2];
    // Another sum before the last number: an amount and a balance, or an amount and a check number. Not for me to pick.
    const more = sums(rest); if (more.length) {
      const before = rest.slice(0, rest.lastIndexOf(more[more.length - 1])).trim(), two = more.length === 1 && rest.endsWith(more[0]) && sums(sum).length === 1 && !!before;
      if (two && first) return [when, before, more[0]]; not.two = two; return not;
    }
    return [when, rest, sum];
  });
}

// ---------- who, and how it was paid ----------
const APP = /\b(pay ?pal|venmo|cash ?app|stripe(?! +(?!transfer|payments?|payouts?|inc|billing|fees?|orig|des|id)[a-z])|square ?up|square inc|apple cash|google pay|upwork|fiverr|melio card)\b|\b(sq|pp|sp|tst) ?\*/i;
const CARD = /\b(credit card|debit card|check ?card|pos|purchase(?! of)|(visa|discover)(?! (paint|floor|electric|plumb|roof|clean|landscap|construct|design|tile|tree|home))|mastercard|master card|amex|american express|card(?! (design|print|stock|making)))\b|\bcard ?\d{4}\b/i;
const CHECK = { test: t => /^ ?(e ?)?(check|chk|cheque)s?( paid| withdrawal| cleared)? ?(number|no|num)? ?\d* ?$/i.test(String(t || '').replace(/\W+/g, ' ')) };
export function method(r) {
  const m = r.how || '', t = `${r.what} ${r.who}`, all = `${m} ${t}`;
  if (/\bzelle\b/i.test(all)) return 'zelle';
  if (APP.test(all)) return 'app';
  if (/bill payment \(check\)|\bcheck\b(?! ?card)/i.test(m) && !/checking/i.test(m)) return 'check';
  if (/\bcash\b(?! ?app| back)/i.test(m) || /\batm\b|cash withdrawal|^withdrawal\W*$/i.test(t)) return 'cash';
  if (/\bach\b|e-?payment|eft|direct deposit|bank transfer|bill ?pay/i.test(m) && !CARD.test(m.replace(/debit/i, ''))) return 'bank';
  if (/card|visa|master|amex|american express|discover|\bpos\b/i.test(m)) return 'card';
  if (/\bwire\b/i.test(all)) return 'wire';
  if (CHECK.test(r.what || r.who) || r.check && /^\d{2,8}$/.test(r.check) && !/[a-z]{3}/i.test((r.what || '').replace(/check|paid|number|image/gi, '')) && !r.who) return 'check';
  if (/\bcheck (#|no\.? ?)?\d+/i.test(t) && !/check ?card/i.test(t)) return 'check';
  if (/\b(orig co name|des:|ach|bill ?pay|online payment|online ach|ppd|ccd|web id|on-?line|transfer|eft)\b|des:|orig co name/i.test(t)) return 'bank';
  if (CARD.test(t.replace(/\bbusiness cards?\b(?! (payment|purchase|\d))/gi, ' '))) return 'card';
  return 'unknown';
}
// The account decides what the line itself leaves open.
const paidBy = (r, type) => { const m = method(r); return type === 'app' ? 'app' : type === 'card' && !/^(app|check|zelle|wire)$/.test(m) && !(m === 'bank' && sentByBank(r)) ? 'card' : m };
// One payment out of the bank that can hold several people.
export const BATCH = /\bbill\.?com\b|\bmelio\b(?! ?card)|\b(intuit|quickbooks|gusto|square|adp) contractors?\b|\bcontractors? (pmts?|payments?|payouts?|pay)\b|\bach (debit |credit )?batch\b|^batch\b|\b(vendor|supplier) (pmts?|payments?|batch)\b|\bmass pay\b|\b(tipalti|trolley|deel)\b/i;
// A Zelle goes to one person, whatever its note says.
const several = t => BATCH.test(t) && !/\bzelle\b/i.test(t);
// "Ann Lee 1,200; Bo Ray 900" typed next to such a payment
export function split(text, sum) {
  const out = []; let open = null, left = sum;
  for (const p of String(text).split(';')) {
    const m = /^\s*(.+?)[\s:=]+\$?([\d,]+(?:\.\d{1,2})?)\s*$/.exec(p), c = m && cents(m[2]); if (!p.trim()) continue;
    if (c && /[a-z]{2}/i.test(m[1])) { out.push({ name: m[1].trim(), cents: c }); left -= c } else if (open) return null; else out.push(open = { name: p.trim(), cents: 0 });
  }
  // One name may come without an amount: it gets what's left.
  if (open) { open.cents = left; left = 0 } return out.length && left >= 0 && out.every(p => p.cents > 0) ? out : null;
}
const ID = /^(?=.*\d)[a-z0-9#*_().:/-]{3,}$/i;
// The name inside a bank's line. Empty when the bank doesn't say.
export function name(r) {
  if (r.who && several(r.who)) return '';
  if (r.who && !/^(zelle|venmo|paypal|check|ach|wire|withdrawal)\b/i.test(r.who)) return tidy(r.who);
  let t = String(r.what || r.who).replace(/\s+/g, ' ').trim(), m;
  if (CHECK.test(t) || several(t)) return '';
  if (m = /orig co name:\s*(.+?)\s*(?:orig id|desc date|co entry|sec:|$)/i.exec(t)) return tidy(m[1]);
  if (m = /\b(?:bnf|beneficiary|a\/c|ben):\s*(?:\/?\d+\s+)?(.+?)\s*(?:\b(?:id|bnf bk|ref|org|trn|imad|ssn|bk|obi|date)\b:?|$)/i.exec(t)) return tidy(m[1]);
  if (m = /^(.+?)\s+des:/i.exec(t)) return APP.test(m[1]) && !/\*/.test(m[1]) ? '' : tidy(m[1]);
  if (m = /\b(?:zelle|venmo|wire|payment|transfer|ach|pay|sent|cash app|paypal)\b.*?\bto:?\s+(.+)$/i.exec(t)) return cut(m[1]);
  if (m = /\b(?:zelle|venmo|wire|payment|transfer|cash app|paypal|received)\b.*?\bfrom:?\s+(.+)$/i.exec(t)) return cut(m[1]);
  if (m = /^(?:zelle|venmo|cash app|paypal)\W*(?:(?:instant|payment|pmt|transfer|xfer|inst|money|sent|debit|recurring|web|out|id:?)\W+)*(.*)$/i.exec(t)) return cut(m[1]);
  if (m = /^check (?:#|no\.? ?)?\d+\s+(?:to )?(.+)$/i.exec(t)) return cut(m[1]);
  if (/\batm\b|cash withdrawal|^withdrawal\W*$/i.test(t)) return '';
  t = t.replace(/^(?:(?:pos|recurring|checkcard|check card|debit card|card|visa|purchase|debit|ach|online|electronic|external|web|bill ?pay(?:ment)?|payment|pmt|withdrawal|authorized on|\d{1,2}\/\d{1,2}(?:\/\d{2,4})?|\d{4,})\b[\s:#*-]*)+/i, '').replace(/^(?:sq|pp|sp|tst|paypal) ?\*\s*/i, '');
  return cut(t);
}
function cut(t) {
  t = t.replace(/\s+(?:on \d{1,2}\/\d{1,2}.*|conf(?:irmation)?\b\W.*|ref\b\W.*|reference\b.*|trace\b.*|for (?:["\u201c].*|invoice.*|inv\b.*)|on-?line\b.*|web id.*|ppd\b.*|ccd\b.*|;.*)$/i, '').replace(/["\u201c\u201d;]/g, ' ').trim();
  const w = t.split(/\s+/); while (w.length > 1 && /^[#x*]*\d{4,}$/i.test(w[0])) w.shift(); while (w.length && (ID.test(w[w.length - 1]) || /^[#*\d/().-]+$/.test(w[w.length - 1]))) w.pop();
  return tidy(w.join(' '));
}
const tidy = t => { t = t.replace(/\s+/g, ' ').replace(/^[\s\W]+|[\s,;:*#-]+$/g, '').trim(); return /[a-z]{2}/i.test(t) && !/^(payment|transfer|payee|unknown|n\/a|none|check|deposit|withdrawal)$/i.test(t) ? nice(t) : '' };
const KEEP = /^(llc|llp|lp|pllc|pc|usa|us|hvac|ii|iii|irs|att|ups|usps|cpa|dba|[b-df-hj-np-tv-z]{2,3})$/i;
const nice = t => /[a-z]/.test(t) ? t : t.toLowerCase().replace(/[a-z][a-z'\u2019]*/g, w => KEEP.test(w) && w !== 'st' && w !== 'dr' && w !== 'mr' ? w.toUpperCase() : w[0].toUpperCase() + w.slice(1));

const ENTITY = { __proto__: null, llc: 'llc', 'l l c': 'llc', inc: 'inc', incorporated: 'inc', corp: 'inc', corporation: 'inc', co: '', company: '', ltd: 'ltd', lp: 'lp', llp: 'llp', pllc: 'pllc', pc: 'pc', the: '', and: '' };
const keys = new Map();
export const key = n => { let k = keys.get(n); if (!k) { if (keys.size > 20000) keys.clear(); keys.set(n, k = spell(n)) } return k };
function spell(n) {
  const w = n.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f'\u2019.]/g, '').replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim().split(' ');
  const kind = w.map(x => ENTITY[x]).find(Boolean) || '', core = w.filter(x => !(x in ENTITY)); return { core: core.length ? core : w, kind, id: (core.length ? core : w).join(' ') };
}
function far(a, b, max) {                                          // edit distance, given up past max
  if (Math.abs(a.length - b.length) > max) return max + 1; let p = [...Array(b.length + 1).keys()];
  for (let i = 1; i <= a.length; i++) { const c = [i]; for (let j = 1; j <= b.length; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] !== b[j - 1])); p = c }
  return p[b.length];
}
const PLAIN = new Set('plumbing electric electrical roofing landscaping lawn care cleaning services service construction painting design group solutions consulting properties management home repair repairs tile flooring photography media handyman contracting contractors tree hvac heating air and sons brothers bros studio'.split(' '));
// Two spellings of one word: Jon and John, Kowalski and Kowalsky. Not Tom and Tim, not Dan and Jan.
const twin = (a, b) => a === b || Math.min(a.length, b.length) >= 3 && (a.startsWith(b) || b.startsWith(a)) || a[0] === b[0] && (a.length !== b.length ? Math.min(a.length, b.length) >= 3 && far(a, b, 1) <= 1 : a.length >= 6 && far(a, b, 2) <= 2);
const initial = (A, B) => { if (A.length !== 2) return false; const i = (p, q) => p[0].length === 1 && q[0].startsWith(p[0]) && p[1] === q[1] && p[1].length > 2; return i(A, B) || i(B, A) || i([A[1], A[0]], B) || i([B[1], B[0]], A) };
// Could two names be one payee? Only a question for the person, never an answer.
export function alike(a, b) {
  const x = key(a), y = key(b); if (x.id === y.id) return true;
  if (x.core.length === y.core.length && x.core.length > 1) { const s = z => z.slice().sort(), all = (p, q) => p.every((w, i) => twin(w, q[i])); return all(x.core, y.core) || all(s(x.core), s(y.core)) || x.core.join('') === y.core.join('') || initial(x.core, y.core) }
  const A = x.core, B = y.core, [s, l] = A.length <= B.length ? [A, B] : [B, A], j1 = A.join(''), j2 = B.join('');
  if (j1 === j2) return true;
  if (Math.min(j1.length, j2.length) >= 7 && far(j1, j2, 2) <= (Math.min(j1.length, j2.length) >= 10 ? 2 : 1)) return true;
  if (Math.min(j1.length, j2.length) >= 8 && (j1.startsWith(j2) || j2.startsWith(j1))) return true;
  const same = s.filter(w => l.includes(w)), own = same.filter(w => !PLAIN.has(w) && w.length > 2);
  if (same.length === s.length && own.length && s.join('').length >= 5) return true;                      // "Ramirez Tile" in "Jose Ramirez Tile"
  return false;
}

// ---------- what they are ----------
// Big companies, banks and offices. Only when the whole name is theirs does the person go unasked: Fidelity Electric is an electrician.
const SURE = [
  ['own', /\b(transfer (to|from) (savings|checking|chk|sav)|to (savings|checking)|owner'?s? draw|vanguard|schwab|fidelity|robinhood|credit card payment|card ?member serv\w*|autopay payment|payment\W+thank you)\b|^(chase|citi|citibank|amex|american express|capital one|discover|barclays|barclaycard|synchrony)( business| credit| ink| card| crd)*( (card|crd|autopay|e-?pay\w*|e-?payment|payment|pmt)\b|$)|^(sav|chk)\b/i],
  ['tax', /\b(irs|usataxpymt|eftps|internal revenue|us treasury|dept\.? of|department of|state of|franchise tax|comptroller|city of|county of|dmv|usps|us postal|secretary of state)\b/i],
  ['pay', /\b(gusto|(adp|quickbooks|intuit|square) payroll|adp|paychex|rippling|justworks|onpay)\b|^payroll\b/i],
  ['loan', /\b(geico|state farm|allstate|progressive (ins|insurance|cas|casualty)|the hartford|travelers (ins|insurance|ind|indemnity|cas|casualty)|liberty mutual|next insurance|service charge|monthly (maintenance |service )?fee|bank fee|overdraft|wire fee|interest charge|ally (bank|financial|auto|fin))\b/i],
  ['bill', /\b(verizon|t-?mobile|at ?& ?t|comcast|xfinity|cox comm(unications?)?|duke energy|con ?ed(ison)?|pg ?& ?e|fpl|waste management|republic services|google|microsoft|amazon|aws|intuit|quickbooks|shopify|godaddy|dropbox|facebook|facebk|openai|anthropic|netflix|fedex|dhl|airbnb|adobe|apple\.com|meta platforms|(american|delta|southwest|united|alaska) air(lines?)?)\b/i],
  ['goods', /\b(home depot|lowe'?s|menards|ace hardware|harbor freight|costco|sam'?s club|walmart|office depot|best buy|ebay|etsy|grainger|uline|sherwin.williams|floor (and|&) decor|exxon\w*|chevron|wawa|7-?eleven|circle k|starbucks|mcdonald'?s|publix|kroger|whole foods|trader joe'?s|walgreens|cvs)\b/i],
];
const KINDS = [
  ['law', /\b(law|lawyers?|attorneys?|legal|esq|counsel)\b/i],
  ['med', /\b(medical|clinic|physicians?|dental|dentist|dds|chiropract\w*|health ?care|urgent care|labcorp|quest diagnostics|medical labs?)\b/i],
  ['agent', /\b(realty|property (management|mgmt|managers?)|prop mgmt)\b/i],
  ['rent', /\b(rent|rentals?|landlord|real estate|properties|apartments|leasing|lease)\b/i],
];
// Words that often mean a bill or a shop, but also sit in people's names and in trades: Target Trenching, Clear Water Excavation, David Chase.
const TRADE = /\b(plumb\w*|electric(al|ians?)?|roof\w*|landscap\w*|lawn|clean\w*|construct\w*|excavat\w*|trench\w*|drain\w*|paint\w*|design\w*|contract(ing|ors?)|handyman|repairs?|remodel\w*|install\w*|carpent\w*|conditioning|air and|air &|ducts?|paving|asphalt|windows?|siding|catering|concrete|masonry|weld\w*|tile|floor\w*|fenc\w*|hvac|heating|cooling|consult\w*|bookkeep\w*|photo\w*|tree|wash\w*|haul\w*|grading|pumps?|septic|gutters?|drywall|insulat\w*|inspect\w*|maintenance|janitorial|marketing|services?)\b/i;
const MAYBE = [
  ['tax', /\b(treasury|county|postal|sba)\b/i], ['pay', /\b(payroll|wages|salary)\b/i], ['own', /\b(savings|brokerage)\b/i],
  ['loan', /\b(loans?|mortgage|lending|financial|finance|credit union|insurance|nationwide|lease ?pay)\b|^(ally|progressive|travelers)$/i],
  ['bill', /\b(power|energy|edison|water|sewer|gas co\w*|utilit\w*|internet|airlines?|hotel)\b|^(apple|meta|zoom|uber|lyft|spectrum|ups|att|delta|hilton|marriott|slack)\b(?! [a-z]+$)|^(apple|meta|zoom|uber|lyft|spectrum|ups|att|delta|hilton|marriott|slack)$/i],
  ['goods', /\b(supply|supplies|wholesale|lumber|hardware|parts|materials|storage|freight|restaurant|grill|cafe|coffee|pharmacy)\b|^(target|shell|bp|staples|ferguson|sherwin)\b(?! [a-z]+$)|^(target|shell|bp|staples|ferguson|sherwin|ferguson enterprises|shell oil)$/i],
];
const first = (list, n) => (list.find(([, x]) => x.test(n)) || [''])[0];
// What may stand next to a company's own name without making it somebody else's: "Verizon Wireless", "Home Depot #6543".
const TAIL = /\b(web services|air ?lines?|lines|marketplace|mktp\w*|mktplace|wireless|ads|adwords|cloud|payments?|pmts?|pymt|e-?pay|e-?payment|autopay|bill|online|com|inc|corp|corporation|co|company|store|stores|supercenter|insurance|ins|premium|crd|card|credit|fees?|tax|payroll|usa|us|the|and|of|to|from|bank|investments?|brokerage|energy|parcel service)\b|[^a-z]+/gi;
// A doctor's MD, not Maryland's: "Alan Grant M.D." or "Alan Grant MD PC". A plain MD can be either, so the page asks.
const doctor = n => /^[a-z.'-]+( [a-z.'-]+){1,3},? (m\.d\.?|md p\.?[ac]\.?)( p\.?[ac]\.?)?$/i.test(n) && !TRADE.test(n) && !/\b(inc|llc|corp|co|ltd|company|group|supply|store|shop)\b/i.test(n);
export const eitherMD = n => / md$/i.test(n) && !TRADE.test(n);
export const certain = n => n.split(' / ').every(x => { const own = SURE.find(([, r]) => r.test(x)); return !!own && !SURE.reduce((t, [, r]) => t.replace(new RegExp(r.source, 'gi'), ' '), x).replace(TAIL, '') });
export const guess = (n, notes = '') => (certain(n) || !TRADE.test(n)) && first(SURE, n) || (doctor(n) ? 'med' : '') || first(KINDS, n) || !TRADE.test(n) && first(MAYBE, n) || (/\b(rent|rental|lease|leasing)\b/i.test(notes) ? 'rent' : 'work');
// Who gets rent can own the place or only look after it.
export const manages = n => /\b(properties|real estate|apartments|management|mgmt|realty|leasing)\b/i.test(n);
export const corp = n => /^(inc|pc)$/.test(key(n).kind) ? 'name' : '';

// ---------- counting ----------
// lists: results of read(); edits: { year, given: {lineId: name}, join: [[idA, idB]], apart: [...], kind: {id: ..}, corp: {id: ..}, friends: {id: true} }
const REFUND = /\b(refund(ed|s)?|rtr?n|revers(al|ed)|return(ed)?|reimburse(d|ment)|chargeback|overpa(id|yment))\b/i;
const AHEAD = /^(?:(?:ach|rtr?n|credit|debit|wire|zelle|payment|deposit|partial|refund(?:ed|s)?|return(?:ed)?|reversal|reversed|reimburse(?:d|ment)|from|of|for|to)\b[\s:#-]*)+/i, AFTER = /[\s:,-]+(?:(?:credit|partial|payment|refund(?:ed|s)?|return(?:ed)?|reversal|reversed|reimburse(?:d|ment)|overpayment)\b\s*)+$/i;
export function count(lists, e = {}) {
  const seen = new Map(), lines = []; let twice = 0;
  lists.forEach((l, s) => l.rows.forEach((r, i) => {
    const type = ((l.accounts || []).find(a => a.name === r.account) || (l.accounts || [])[0] || {}).type, n = name(r), how = paidBy(r, type), k = [r.when ? `${r.when.y}-${r.when.m}-${r.when.d}` : '', r.cents, key(n || r.what || r.who).id, r.check].join('|'), id = `${s}:${i}`;
    if (lists.length > 1 && r.when && r.out) { const had = seen.get(k); if (had && had.s !== s && had.n > 0) { had.n--; twice++; return } if (!had) seen.set(k, { s, n: 1 }); else if (had.s === s) had.n++ }
    const batch = several(`${r.who} ${r.what}`), typed = batch && e.given?.[id], parts = typed ? split(typed, r.cents) : null;
    if (parts) { let left = r.cents; parts.forEach((p, j) => { left -= p.cents; lines.push({ ...r, id: `${id}:${j}`, name: p.name, cents: p.cents, how }) }); if (left) lines.push({ ...r, id, name: '', cents: left, how, batch: true, rest: true }); return }
    lines.push({ ...r, id, name: n, how, batch, over: !!typed && !parts, typed, account: type });
  }));
  const years = {}; lines.forEach(r => { if (r.when && r.out) years[r.when.y] = (years[r.when.y] || 0) + 1 });
  const year = e.year || (years[2026] ? 2026 : years[2025] ? 2025 : 2026), limit = LIMIT[year] || LIMIT[2026], of = r => !r.when || r.when.y === year;
  const groups = new Map(), nameless = [], joins = new Map(); const root = id => { while (joins.has(id)) id = joins.get(id); return id };
  for (const [a, b] of e.join || []) if (root(a) !== root(b)) joins.set(root(b), root(a));
  const byCore = new Map();
  // Money going out first: what came back is then matched to the people who were paid.
  const back = [], place = k => { const kinds = byCore.get(k.id); let id = k.id; if (/^(inc|pc)$/.test(k.kind)) id += ' ~' + k.kind; else if (k.kind && kinds?.indexOf(k.kind) > 0) id += ' ~' + k.kind; return groups.get(root(id)) };
  for (const r of lines) {
    if (!of(r)) continue; if (!r.out) { if (!/^(card|app)$/.test(r.how)) back.push(r); continue } const n = r.rest || r.batch ? '' : e.given?.[r.id] || r.name;
    if (!n) { if (r.out && r.how !== 'card' && r.account !== 'app') nameless.push(r); continue }
    const k = key(n); let id = k.id;
    // "Smith Inc" and "Smith LLC" are two firms until someone says otherwise.
    // A plain name and the same name with Inc can be two payees too, and only one of them is let off.
    const kinds = byCore.get(k.id) || byCore.set(k.id, []).get(k.id); if (/^(inc|pc)$/.test(k.kind)) id += ' ~' + k.kind; else if (k.kind) { if (!kinds.includes(k.kind)) kinds.push(k.kind); if (kinds.indexOf(k.kind) > 0) id += ' ~' + k.kind }
    id = root(id); if (!groups.has(id)) groups.set(id, { id, names: new Map(), rows: [], back: 0 });
    const g = groups.get(id);
    g.names.set(n, (g.names.get(n) || 0) + 1); g.rows.push({ ...r, name: n });
  }
  // "ACH CREDIT REFUND REDWOOD LLC" is Redwood's. A refund that fits nobody is named on the page.
  const refunds = [];
  for (const r of back) {
    const n = e.given?.[r.id] || r.name, less = n.replace(AHEAD, '').replace(AFTER, ''), g = [n, n.replace(AFTER, ''), n.replace(REFUND, ' ').replace(/^\s*(?:for|from|of|to)\b/i, '').trim(), less].filter(x => /[a-z]{2}/i.test(x)).map(x => place(key(x))).find(Boolean);
    if (g) g.back += r.cents; else if (REFUND.test(`${r.who} ${r.what} ${r.how}`) && !OUTSIDE.has(guess(less || 'x'))) refunds.push(r);
  }
  const payees = [...groups.values()].filter(g => g.rows.length).map(g => {
    const names = [...g.names].sort((a, b) => b[1] - a[1] || b[0].length - a[0].length).map(x => x[0]), friends = !!e.friends?.[g.id];
    const sum = f => g.rows.filter(f).reduce((n, r) => n + r.cents, 0), app = sum(r => r.how === 'app'), card = sum(r => r.how === 'card'), total = sum(() => true), gross = total - card - (friends ? 0 : app), off = e.refund?.[g.id] ? Math.min(g.back, gross) : 0, counts = gross - off;
    const full = names.join(' / '), k = e.kind?.[g.id] || guess(full, g.rows.map(r => r.what).join(' ')), c = e.corp?.[g.id] ?? names.map(corp).find(Boolean) ?? '', v = verdict(k, c, counts, limit);
    // Left out by its name alone, and big enough to matter: shown openly.
    const look = v.say === 'no' && counts >= limit && (v.why === 'corpname' ? names.some(n => /\b(corp|p\.? ?c)\.?$/i.test(n)) : !e.kind?.[g.id] && v.why !== 'corp' && !certain(full));
    return { id: g.id, name: names[0], also: names.slice(1), rows: g.rows, n: g.rows.length, total, app, card, counts, friends, off, look, back: g.back, kind: k, guessed: !e.kind?.[g.id], corp: c, unknown: sum(r => r.how === 'unknown'), ...v };
  }).sort((a, b) => b.counts - a.counts || b.total - a.total);
  // Ask about two names only when the answer changes a form.
  const apart = new Set((e.apart || []).map(p => p.slice().sort().join('|'))), ask = [], live = payees.filter(p => !OUTSIDE.has(p.kind) && p.counts > 0); let more = '', tried = 0;
  // The biggest come first, so the rest of a row can be skipped once two together stay under the line.
  scan: for (let i = 0; i < live.length; i++) for (let j = i + 1; j < live.length; j++) { const a = live[i], b = live[j]; if (a.counts + b.counts < limit) break; if (++tried > 250000) { more = 'long'; break scan } if (apart.size && apart.has([a.id, b.id].sort().join('|'))) continue; if ([a.name, ...a.also].some(x => [b.name, ...b.also].some(y => alike(x, y)))) { if (ask.length >= 30) { more = 'next'; break scan } ask.push({ a, b, sum: a.counts + b.counts }) } }
  const known = lines.filter(r => r.out && of(r));
  return { year, years, limit, payees, refunds, more, waiting: known.filter(r => doubt(r.status || '')), ask: ask.sort((x, y) => y.sum - x.sum), nameless: nameless.sort((a, b) => b.cents - a.cents), twice, lines: known.length, paid: known.reduce((n, r) => n + r.cents, 0), other: lines.filter(r => r.out && r.when && r.when.y !== year).length, undated: known.filter(r => !r.when).length, unsaid: known.filter(r => r.how === 'unknown').length };
}
export const OUTSIDE = new Set(['goods', 'bill', 'tax', 'pay', 'loan', 'own', 'agent', 'none']);
// say: send (gets one), ask (gets one unless the W-9 says corporation), no, under
export function verdict(kind, corp, counts, limit) {
  if (OUTSIDE.has(kind)) return { say: 'no', why: kind };
  if (counts < limit) return { say: 'under', why: 'under' };
  const form = kind === 'rent' ? { form: '1099-MISC', box: '1' } : kind === 'med' ? { form: '1099-MISC', box: '6' } : { form: '1099-NEC', box: '1a' };
  if (kind === 'law' || kind === 'med') return { say: 'send', why: kind, ...form };
  if (corp === 'yes' || corp === 'name') return { say: 'no', why: corp === 'yes' ? 'corp' : 'corpname' };
  return corp === 'no' ? { say: 'send', why: kind, ...form } : { say: 'ask', why: kind, ...form };
}
