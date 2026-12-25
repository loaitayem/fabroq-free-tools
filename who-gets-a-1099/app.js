/* (c) 2026 FABROQ LLC. Terms of use: https://loaitayem.github.io/fabroq-free-tools/terms/ */
import { read, count, usd, manages, eitherMD } from './pay.js';
const $ = id => document.getElementById(id), out = $('out');
const el = (tag, cls, ...kids) => { const n = document.createElement(tag); if (cls) n.className = cls; n.append(...kids.filter(k => k !== null && k !== undefined)); return n };
const btn = (text, f, cls) => { const b = el('button', cls || '', text); b.type = 'button'; b.onclick = f; return b };
const many = (n, one, more) => `${n.toLocaleString('en-US')} ${n === 1 ? one : more}`;
const KIND = [['work', 'Work or services'], ['rent', 'Rent for a place or a machine'], ['law', 'A lawyer'], ['med', 'Medical care'], ['agent', 'Rent, to an agent or manager'], ['goods', 'Goods, shipping or storage'], ['bill', 'A utility, phone or big company'], ['loan', 'A loan, insurance or bank'], ['tax', 'Government or a charity'], ['pay', 'Payroll or an employee'], ['own', 'My own money'], ['none', 'Not for the business']];
const WHY = { goods: 'The name looks like a shop’s. Goods, shipping and storage don’t get one.', bill: 'The name looks like a utility’s or a big company’s. Those are nearly always corporations.', loan: 'Loan payments and insurance premiums don’t go on these two forms. Fees for advice do.', tax: 'The name looks like an office’s. Governments and tax-exempt charities don’t get one.', pay: 'Employees get a W-2.', own: 'The name looks like your own account or card.', agent: 'The agent sends the owner’s form.', none: 'Private payments don’t count.', corp: 'A corporation, as you said.', corpname: 'The name says it’s a corporation.' };
const HOW = { zelle: 'Zelle', check: 'check', cash: 'cash', bank: 'transfer', wire: 'wire', card: 'card', app: 'payment app', unknown: 'not said' };
let lists = [], edits = fresh(), open = new Set(), last = null, example = false;
function fresh() { return { year: null, given: {}, join: [], apart: [], kind: {}, corp: {}, friends: {}, refund: {} } }

const SAMPLE = `Details,Posting Date,Description,Amount,Type,Balance,Check or Slip #
DEBIT,01/05/2026,"Zelle payment to Dana Whitlock JPM99a0x1",-1450.00,QUICKPAY_DEBIT,18210.44,
DEBIT,01/14/2026,"ORIG CO NAME:JOES PLUMBING   ORIG ID:9200502235 DESC DATE:260114 SEC:CCD",-1180.00,ACH_DEBIT,17030.44,
CHECK,02/03/2026,"CHECK 1043",-1600.00,CHECK_PAID,15430.44,1043
DEBIT,02/05/2026,"Zelle payment to Dana Whitlock JPM99a0x2",-1450.00,QUICKPAY_DEBIT,13980.44,
CREDIT,02/11/2026,"DEPOSIT 88123",9000.00,DEPOSIT,22980.44,
DEBIT,03/02/2026,"CHECKCARD 0302 HOME DEPOT #6543",-2310.18,DEBIT_CARD,20670.26,
DEBIT,03/19/2026,"Zelle payment to Luis Ortega 20304958473",-1300.00,QUICKPAY_DEBIT,19370.26,
DEBIT,04/22/2026,"Zelle payment to Joe's Plumbing LLC JPM99b7",-940.00,QUICKPAY_DEBIT,18430.26,
DEBIT,05/06/2026,"Zelle payment to L Ortega 20304958999",-1150.00,QUICKPAY_DEBIT,17280.26,
CHECK,06/09/2026,"CHECK 1044",-775.00,CHECK_PAID,16505.26,1044
DEBIT,07/01/2026,"ORIG CO NAME:HARRIS LAW GROUP PC   ORIG ID:18 SEC:CCD",-2600.00,ACH_DEBIT,13905.26,
DEBIT,08/12/2026,"VENMO PAYMENT 1023948576 NINA BELL",-2200.00,ACH_DEBIT,11705.26,
DEBIT,09/15/2026,"IRS USATAXPYMT 270665",-3100.00,ACH_DEBIT,8605.26,
DEBIT,10/20/2026,"Zelle payment to Sam Whitlock JPM99c3",-1850.00,QUICKPAY_DEBIT,6755.26,`;

let wait; const typed = () => lists.find(l => l.typed);
// An account type picked by hand stays when the text changes.
const same = (a, b) => { for (const x of b.accounts || []) { const y = (a.accounts || []).find(y => y.name === x.name && y.picked); if (y) { x.type = y.type; x.picked = true } } return b };
// The answer about two amounts stays while the list is added to, and goes with the list.
function set(text) { const t = typed(), first = t?.first && t.text.split('\n').some(l => l.trim() && text.includes(l.trim())), r = text.trim() ? { ...read(text, null, '', first), typed: true, text, name: 'What you pasted', first } : null; if (r && t) same(t, r); edits = fresh(); open.clear(); if (t) r ? lists[lists.indexOf(t)] = r : lists.splice(lists.indexOf(t), 1); else if (r) lists.unshift(r); draw() }
$('text').oninput = () => { example = false; clearTimeout(wait); wait = setTimeout(() => set($('text').value), 250) };
$('try').onclick = () => { $('text').value = SAMPLE; lists = []; example = true; set(SAMPLE); out.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' }) };
$('clear').onclick = () => { $('text').value = ''; $('file').value = ''; lists = []; edits = fresh(); open.clear(); example = false; draw() };
// The same list read again, with another sign or with the first of two sums.
function again(l, o) { const n = { flipped: l.flipped, first: l.first, ...o }; lists[lists.indexOf(l)] = { ...same(l, read(l.text, n.flipped || null, l.typed ? '' : l.name, n.first)), typed: l.typed, text: l.text, name: l.name, ...n }; edits = fresh(); draw() }
async function add(files) {
  if (example) { $('text').value = ''; lists = []; edits = fresh(); example = false }
  for (const f of files) {
    const b = new Uint8Array(await f.arrayBuffer()); let text;
    if (b[0] === 0x50 && b[1] === 0x4b || b[0] === 0xd0 && b[1] === 0xcf) { lists.push({ error: 'excel', name: f.name }); continue }
    if (b[0] === 0x25 && b[1] === 0x50) { lists.push({ error: 'pdf', name: f.name }); continue }
    if (b[0] === 0xff && b[1] === 0xfe) text = new TextDecoder('utf-16le').decode(b); else try { text = new TextDecoder('utf-8', { fatal: true }).decode(b) } catch { text = new TextDecoder('windows-1252').decode(b) }
    if (lists.some(l => l.text === text)) { lists.push({ error: 'again', name: f.name }); continue }
    lists.push({ ...read(text, null, f.name), text, name: f.name });
  }
  $('file').value = ''; draw();
}
$('file').onchange = e => add([...e.target.files]);
addEventListener('dragover', e => e.preventDefault()); addEventListener('drop', e => { e.preventDefault(); if (e.dataTransfer.files.length) add([...e.dataTransfer.files]) });
const ERR = { quote: 'has a quotation mark that never closes, so the columns can’t be told apart.', amount: 'has no column of amounts I can find.', name: 'has amounts but nothing that says who was paid.', excel: 'is an Excel file. Open it, copy the rows and paste them above.', pdf: 'is a PDF. Ask your bank’s site for CSV, or copy the rows and paste them above.', again: 'was already open. It’s counted once.' };

function keep(f) { return () => { const k = document.activeElement?.dataset?.f; f(); draw(); if (k) out.querySelector(`[data-f="${CSS.escape(k)}"]`)?.focus() } }
function picker(p) {
  const s = el('select'); s.dataset.f = 'k' + p.id; s.setAttribute('aria-label', `What was ${p.name} paid for?`);
  for (const [v, t] of KIND) { const o = el('option', '', t); o.value = v; s.append(o) } s.value = p.kind; s.onchange = keep(() => { edits.kind[p.id] = s.value }); return s;
}
function lines(p) {
  const t = el('table', '', el('tbody', '', ...p.rows.map(r => el('tr', '', el('td', '', r.when ? `${r.when.m}/${r.when.d}/${r.when.y}` : ''), el('td', '', r.who || r.what), el('td', '', HOW[r.how]), el('td', 'num', usd(r.cents)))))), d = el('details', '', el('summary', '', p.n === 1 ? 'The payment' : `The ${p.n} payments`), t);
  d.open = open.has('l' + p.id); d.ontoggle = () => d.open ? open.add('l' + p.id) : open.delete('l' + p.id); return d;
}
function tick(p, what, text) { const b = el('input'); b.type = 'checkbox'; b.checked = !!edits[what][p.id]; b.dataset.f = what + p.id; b.onchange = keep(() => { edits[what][p.id] = b.checked }); return el('label', 'note', b, ' ' + text) }
const asks = p => [p.app ? tick(p, 'friends', `${usd(p.app)} went through a payment app, so it’s left out. Tick this if you sent it as friends and family. Then it counts.`) : null, p.back ? tick(p, 'refund', `${usd(p.back)} came back from them. Tick this if it was a refund, and it’s taken off.`) : null].filter(Boolean);
function envelope(p) {
  const e = el('div', 'env'), ask = p.say === 'ask', q = el('div');
  e.append(el('div', 'mark' + (ask ? ' ask' : ''), p.form, el('br'), `box ${p.box}`), el('div', 'win', el('b', '', p.name), p.also.length ? `also ${p.also.join(', ')}` : '', el('span', 'sum', usd(p.counts))));
  const side = el('div', 'side'), l = el('label', '', 'What was it for?'); l.append(picker(p)); side.append(l);
  if (p.kind === 'work' || p.kind === 'rent') {
    q.append(el('span', 'q', 'A corporation? See line 3 of the W-9.')); const three = el('div', 'three'); three.setAttribute('role', 'radiogroup'); three.setAttribute('aria-label', `Is ${p.name} a corporation?`);
    for (const [v, t] of [['', 'Not sure'], ['no', 'No'], ['yes', 'Yes']]) { const i = el('input'); i.type = 'radio'; i.name = 'c' + p.id; i.value = v; i.checked = p.corp === v; i.dataset.f = 'c' + v + p.id; i.onchange = keep(() => { edits.corp[p.id] = v }); three.append(el('label', '', i, el('span', '', t))) } q.append(three); side.append(q);
  } else side.append(el('p', 'small', p.kind === 'law' ? 'Lawyers get one even when they’re a corporation.' : 'Medical offices get one even when they’re a corporation. Government and tax-exempt hospitals don’t.'));
  e.append(side);
  if (p.kind === 'rent' && p.guessed && manages(p.name) || p.kind === 'work' && p.guessed && /\b(management|mgmt)\b/i.test(p.name)) e.append(el('p', 'note', 'Do they own the place, or look after it for the owner? If they only look after it, pick “Rent, to an agent or manager”, and no form is due from you.'));
  if (p.kind === 'work' && p.guessed && eitherMD(p.name)) e.append(el('p', 'note', 'Is that MD a doctor or Maryland? For a doctor, pick “Medical care”.'));
  if (p.card) e.append(el('p', 'note', `Another ${usd(p.card)} went by card and is left out.`));
  e.append(...asks(p), lines(p)); return e;
}
function table(list, why) {
  return el('table', 'wide', el('tbody', '', ...list.map(p => {
    const t = el('td', '', p.name, el('small', '', why(p)), ...asks(p)); if (/^corp/.test(p.why)) t.append(btn('Not a corporation', keep(() => { edits.corp[p.id] = 'no' }), 'link'));
    return el('tr', '', t, el('td', 'num', usd(p.counts || p.total)), el('td', 'pick', picker(p)));
  })));
}
function rows(title, list, why, key) {
  if (!list.length) return null;
  const d = el('details', '', el('summary', '', `${title} (${list.length})`), table(list, why));
  d.open = open.has(key); d.ontoggle = () => d.open ? open.add(key) : open.delete(key); return d;
}
// Which account a list was paid from. A card or an app takes everything in it off the 1099s.
function account(l) {
  const what = n => `${many(n, 'payment', 'payments')}`, li = el('li', '', el('b', '', l.typed ? 'What you pasted' : l.name), `: ${what(l.rows.filter(r => r.out).length)} `);
  if (!l.typed) li.append(btn('Remove', () => { lists.splice(lists.indexOf(l), 1); edits = fresh(); draw() }, 'link'));
  for (const a of l.accounts) { const s = el('select'); s.dataset.f = 'a' + lists.indexOf(l) + a.name; for (const [v, t] of [['bank', 'Bank account or cash'], ['card', 'Credit or debit card'], ['app', 'PayPal, Venmo or Cash App']]) { const o = el('option', '', t); o.value = v; s.append(o) } s.value = a.type; s.onchange = () => { a.type = s.value; a.picked = true; draw(); $('files').querySelector(`[data-f="${CSS.escape(s.dataset.f)}"]`)?.focus() }; li.append(el('label', 'from', a.name ? `${a.name} ` : 'Paid from ', s)) }
  return li;
}
const W9 = y => `Hello,\n\nI’m getting my 1099s for ${y} ready. Could you send me a filled-in W-9? I need your legal name, what kind of business you are (line 3), your address and your tax number.\n\nIt has your tax number on it, so please don’t put it in a plain email. Hand it to me, or send it the way you’d send a bank statement.\n\nThank you`;
const safe = t => `"${(/^[=+\-@\t]/.test(t) ? "'" + t : String(t)).replace(/"/g, '""')}"`;
// Lines with a sum that isn't counted. They're always shown.
function unread(good) {
  const all = good.flatMap(l => l.skipped.map(x => ({ ...x, l }))), two = all.filter(x => x.two), bad = all.filter(x => !x.two), odd = good.flatMap(l => l.odd).filter(r => !r.when || r.when.y === last.year);
  const part = (title, text, list, key, b) => { if (!list.length) return; const li = x => el('li', '', x), box = el('div', 'same', el('p', '', el('b', '', title), ` ${text}`), el('ul', 'raw', ...list.slice(0, 8).map(li)));
    if (list.length > 8) { const d = el('details', '', el('summary', '', `${list.length - 8} more`), el('ul', 'raw', ...list.slice(8).map(li))); d.open = open.has(key); d.ontoggle = () => d.open ? open.add(key) : open.delete(key); box.append(d) } if (b) box.append(el('div', 'act', b)); out.append(box) };
  part(`${many(two.length, 'line has', 'lines have')} two amounts.`, `I don’t know which one you paid, so ${two.length === 1 ? 'it isn’t' : 'they aren’t'} counted.`, two.map(x => x.text), 'two', btn('The first is the payment, the second the balance', () => { for (const l of new Set(two.map(x => x.l))) again(l, { first: true }) }));
  part(`I couldn’t read ${many(bad.length, 'line', 'lines')}.`, `${bad.length === 1 ? 'It isn’t' : 'They aren’t'} counted. Type ${bad.length === 1 ? 'it' : 'them'} above with the amount at the end, like this: 03/01/2026 Ann Lee 2,500.00`, bad.map(x => x.text), 'bad');
  part(`${many(odd.length, 'line says', 'lines say')} “payment to”, but the sign says money came in.`, `${odd.length === 1 ? 'It isn’t' : 'They aren’t'} counted. Look ${odd.length === 1 ? 'it' : 'them'} up.`, odd.map(r => `${r.when ? `${r.when.m}/${r.when.d}/${r.when.y}  ` : ''}${[r.who, r.what].filter(Boolean).join('  ')}  ${usd(r.cents)}`), 'odd');
}
function draw() {
  out.replaceChildren(); const good = lists.filter(l => !l.error && (l.rows.length || l.gone.length || l.skipped.length)), wrong = lists.filter(l => l.error);
  const empty = lists.find(l => !l.error && !l.rows.length && !l.gone.length && !l.skipped.length); $('bad').textContent = [...wrong.map(l => `${l.name} ${ERR[l.error]}`), empty ? `${empty.name} has no payments in it.` : ''].filter(Boolean).join(' ');
  $('files').replaceChildren(...good.map(account));
  if (!good.length) return;
  if (example) out.append(el('p', 'small', 'This is an invented business. Paste your own payments and it goes away.'));
  const c = last = count(lists.map(l => l.error ? { rows: [] } : l), edits), P = c.payees, get = P.filter(p => p.say === 'send' || p.say === 'ask'), look = P.filter(p => p.look), unsure = get.filter(p => p.say === 'ask').length, gap = c.nameless.reduce((n, r) => n + r.cents, 0), lim = usd(c.limit).replace('.00', '');
  const gone = good.flatMap(l => l.gone).filter(r => !r.when || r.when.y === c.year), lost = gone.length ? `${many(gone.length, 'payment', 'payments')} marked ${[...new Set(gone.map(r => r.status.toLowerCase()))].slice(0, 3).join(' or ')} left out: ${usd(gone.reduce((n, r) => n + r.cents, 0))}.` : '';
  // A list taken for a card or an app only because of what the file is called, or whose lines don't agree with it.
  const maybe = good.find(l => l.accounts.some(a => a.guess && !a.picked)), hid = maybe && P.some(p => p.say === 'under' && p.counts + p.card + p.app >= c.limit);
  const missed = good.reduce((n, l) => n + l.skipped.length + l.odd.length, 0);
  if (!c.lines && missed) out.append(el('h2', '', 'I couldn’t count these lines.'), el('p', '', lost));
  else if (!c.lines) { out.append(el('h2', '', 'No payments going out.'), el('p', '', lost || 'Every line here looks like money coming in, or it’s from another year.')) }
  else {
    out.append(el('h2', '', !get.length ? (gap && gap + Math.max(0, ...P.filter(p => p.say === 'under').map(p => p.counts)) >= c.limit ? 'Nobody yet, but some payments have no name.' : look.length ? 'Nobody yet, but look at the names below.' : missed ? `Nobody yet, but ${missed === 1 ? 'one line isn’t' : `${missed} lines aren’t`} counted.` : wrong.length ? `Nobody yet, but ${wrong.length === 1 ? (wrong[0].typed ? 'what you pasted' : wrong[0].name) + ' isn’t' : `${wrong.length} lists aren’t`} counted.` : hid ? 'Nobody yet, but check “Paid from” above.' : 'I don’t see anyone here who gets a 1099.') : `${many(get.length, 'payee gets', 'payees get')} a 1099${unsure ? ', unless the W-9 says corporation' : ''}.`));
    const papers = good.reduce((n, l) => n + l.papers, 0), left = P.reduce((n, p) => n + p.card + (p.friends ? 0 : p.app), 0);
    out.append(el('p', '', `${many(c.lines, 'payment', 'payments')} in ${c.year}, ${usd(c.paid)}.${left ? ` ${usd(left)} of it went by card or payment app and doesn’t count.` : ''}${c.other ? ` ${many(c.other, 'payment', 'payments')} from another year left out.` : ''}${c.twice ? ` ${many(c.twice, 'payment is', 'payments are')} in two of your lists and counted once.` : ''}${papers ? ` ${many(papers, 'bill is', 'bills are')} left out: only what you paid counts.` : ''}${lost ? ' ' + lost : ''}${c.waiting.length ? ` ${many(c.waiting.length, 'payment is', 'payments are')} marked ${[...new Set(c.waiting.map(r => r.status.toLowerCase()))].slice(0, 3).join(' or ')}. I counted ${c.waiting.length === 1 ? 'it' : 'them'}, so check that ${c.waiting.length === 1 ? 'it' : 'they'} went out.` : ''}`));
    if (maybe) { const a = maybe.accounts.find(a => a.guess), is = { bank: 'bank account', card: 'card', app: 'payment app' }[a.type], it = maybe.typed ? 'this' : maybe.name;
      out.append(el('p', '', a.guess === 'name' ? `I took ${it} for a ${is} because of its name. If it’s a bank account, change “Paid from” above.` : `I took ${it} for a ${is}, but some lines look like ${a.type === 'bank' ? 'card payments' : 'bank payments'}. If that’s wrong, change “Paid from” above.`)) }
  }
  unread(good);
  if (c.refunds.length) { const n = c.refunds.length; out.append(el('div', 'same', el('p', '', el('b', '', `${many(n, 'refund fits', 'refunds fit')} nobody here.`), ` If someone you paid sent it back, take it off their amount.`), el('ul', 'raw', ...c.refunds.slice(0, 8).map(r => el('li', '', `${r.when ? `${r.when.m}/${r.when.d}/${r.when.y}  ` : ''}${[r.who, r.what].filter(Boolean).join('  ')}  ${usd(r.cents)}`)), n > 8 ? el('li', '', `and ${n - 8} more`) : null))) }
  if (c.unsaid > c.lines / 2) out.append(el('p', '', 'Most lines don’t say how you paid. If it was by card or through an app, change “Paid from” above.'));
  if (c.undated) out.append(el('p', '', `${many(c.undated, 'payment has', 'payments have')} no date I can read. I counted ${c.undated === 1 ? 'it' : 'them'} in ${c.year}.`));
  const side = good.find(l => l.mixed); if (side) { const into = side.rows.filter(r => !r.out); out.append(el('p', 'small', side.words ? 'Money going out is read from the DR and CR next to the amounts. ' : side.side ? `Money going out is read from the lines marked ${side.sign < 0 ? 'debit' : 'credit'}. ` : `Money going out is read from the lines ${side.sign < 0 ? 'with' : 'without'} a minus. `, into.length ? `The other ${many(into.length, 'line', 'lines')}, ${usd(into.reduce((n, r) => n + r.cents, 0))}, ${into.length === 1 ? 'is' : 'are'} money coming in. ` : '', btn('It’s the other way round', () => again(side, { flipped: !side.flipped }), 'link'))) }
  if (c.years[2025] && c.years[2026]) out.append(el('p', 'small', btn(`Count ${c.year === 2026 ? 2025 : 2026} instead`, () => { const y = c.year === 2026 ? 2025 : 2026; edits = fresh(); edits.year = y; draw() }, 'link'), c.year === 2026 ? ', where the line was $600.' : ', where the line is $2,000.'));
  for (const q of c.ask) out.append(el('div', 'same', el('p', '', el('b', '', 'Are these the same? '), `${q.a.name}, ${usd(q.a.counts)}, and ${q.b.name}, ${usd(q.b.counts)}. Together that’s ${usd(q.sum)}${q.a.counts < c.limit && q.b.counts < c.limit ? `, over the ${lim} line` : ', on one form'}.`), el('div', 'act', btn('Yes, the same', keep(() => edits.join.push([q.a.id, q.b.id]))), btn('No, two payees', keep(() => edits.apart.push([q.a.id, q.b.id]))))));
  if (c.more) out.append(el('p', 'small', c.more === 'next' ? 'More names look alike. Answer these and the next ones come up.' : 'There are too many names to compare each with all the others. Sort your list by name and look for doubles.'));
  get.forEach(p => out.append(envelope(p)));
  if (look.length) out.append(el('h3', '', 'Left out because of the name'), el('p', '', `Over ${lim} each, so make sure. If one of these did work for you, pick that on the right.`), table(look, p => WHY[p.why]));
  if (c.nameless.length) {
    const dl = el('datalist'); dl.id = 'people'; P.forEach(p => { const o = el('option'); o.value = p.name; dl.append(o) });
    const row = r => { const i = el('input'); i.type = 'text'; i.placeholder = r.batch ? 'Ann Lee 1,200; Bo Ray 900' : 'Who got it?'; i.setAttribute('list', 'people'); i.setAttribute('aria-label', `Who got ${usd(r.cents)}, ${r.what || HOW[r.how]}?`); i.dataset.f = 'g' + r.id; if (r.over) i.value = r.typed; i.onchange = keep(() => { const v = i.value.trim(), id = r.id; if (v) edits.given[id] = r.rest ? `${edits.given[id]}; ${v}` : v }); return el('tr', '', el('td', '', r.what || r.who || HOW[r.how], el('small', '', `${r.when ? `${r.when.m}/${r.when.d}/${r.when.y}` : ''}${r.over ? ' Those amounts don’t fit into this payment. Check them.' : r.rest ? ' What’s left of it.' : r.batch ? ' This can be several people. Type each name and amount, with a semicolon between.' : ''}`)), el('td', 'num', usd(r.cents)), el('td', 'pick', i)) };
    const named = l => el('table', 'wide', el('tbody', '', ...l.map(row))), rest = c.nameless.slice(12);
    out.append(el('h3', '', `${many(c.nameless.length, 'payment has', 'payments have')} no name: ${usd(gap)}`), el('p', '', `The bank doesn’t say who got ${c.nameless.length === 1 ? 'it' : 'these'}. Look at the check ${c.nameless.length === 1 ? 'picture' : 'pictures'} or your stubs and type the name. It’s added to what you already paid them.`), dl, named(c.nameless.slice(0, 12)));
    if (rest.length) { const d = el('details', '', el('summary', '', `${rest.length} more`), named(rest)); d.open = open.has('rest'); d.ontoggle = () => d.open ? open.add('rest') : open.delete('rest'); out.append(d) }
  }
  const under = P.filter(p => p.say === 'under'), no = P.filter(p => p.say === 'no' && !p.look); if (under.length || no.length) out.append(el('h3', '', 'No form'));
  out.append(...[rows(`Under ${lim}`, under, p => !p.counts ? `${usd(p.total)} by card or app. You leave that out.` : c.limit - p.counts <= c.limit * .25 ? `${usd(c.limit - p.counts)} short. Did anything go by cash or another account?` : `${usd(c.limit - p.counts)} short`, 'under'), rows('Not the kind that gets one', no, p => `${WHY[p.why]}`, 'no')].filter(Boolean));
  if (!get.length) return;
  const M = get.some(p => p.form === '1099-MISC'), N = get.some(p => p.form === '1099-NEC'), y = c.year + 1;
  if (c.year === 2026) out.append(el('h3', '', 'By when'), el('p', '', `${N ? 'Monday, February 1, 2027: the 1099-NEC goes to them and to the IRS. ' : ''}${M ? 'The 1099-MISC goes to them by February 1 too, and to the IRS by March 1 on paper or March 31 online. ' : ''}With ten or more forms in all, W-2s included, you have to file online. The IRS’s own site for it, IRIS, is free, but you need a code from the IRS first. That can take 45 days, so ask for it now.`));
  const say = el('pre', '', W9(c.year)), copied = btn('Copy', async () => { try { await navigator.clipboard.writeText(W9(c.year)); copied.textContent = 'Copied' } catch { getSelection().selectAllChildren(say); copied.textContent = 'Press Ctrl or ⌘ and C' } setTimeout(() => { copied.textContent = 'Copy' }, 2500) });
  const save = btn('Save this list as CSV', () => { const t = [['Payee', 'Also written', 'Form', 'Box', 'Amount', 'W-9'], ...get.map(p => [p.name, p.also.join('; '), p.form, p.box, (p.counts / 100).toFixed(2), p.say === 'ask' ? 'check line 3 first' : 'have it on file'])].map(r => r.map(safe).join(',')).join('\r\n'), a = el('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + t], { type: 'text/csv' })); a.download = `1099-list-${c.year}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000) });
  out.append(el('h3', '', 'Ask for the W-9 now'), say, el('div', 'act', copied, save));
}
