/* (c) 2026 FABROQ LLC. Terms of use: https://loaitayem.github.io/fabroq-free-tools/terms/ */
import { checkTotals } from './totals.js';
import { sample } from './sample.js';
const $ = id => document.getElementById(id), out = $('out');
const el = (tag, cls, ...kids) => { const n = document.createElement(tag); if (cls) n.className = cls; n.append(...kids); return n; };
let percent = false;
const number = v => typeof v === 'number' && percent ? v.toLocaleString(undefined, { style: 'percent', maximumFractionDigits: 2 }) : typeof v !== 'number' ? String(v) : v.toLocaleString(undefined, { minimumFractionDigits: Number.isInteger(Math.round(v * 1e6) / 1e6) ? 0 : 2, maximumFractionDigits: Math.abs(v) < 1 ? 4 : 2 });
const num = number;
const some = (list, f = x => x.cell, max = 6) => list.slice(0, max).map(f).join(', ') + (list.length > max ? ` and ${list.length - max} more` : '');
const one = (n, a, b) => `${['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'][n] ?? num(n)} ${n === 1 ? a : b}`;

function tape(f, split) {
  const ol = el('ol', 'tape'), row = (cls, a, b) => ol.append(el('li', cls, el('span', '', a), el('span', '', b)));
  const word = f.fn === 'AVERAGE' ? 'average' : 'total', figures = [f.shown, f.would, ...f.strip.map(s => s.v)].filter(v => typeof v === 'number');
  const cents = figures.some(v => !Number.isInteger(Math.round(v * 1e6) / 1e6)), num = v => cents && !percent && Math.abs(v) >= 1 ? v.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : number(v);
  for (const s of f.strip) {
    if (s.k === 'fold') row('fold', `${number(s.n)} more, counted`, '');
    else row({ out: 'out', twice: 'twice', word: 'word', error: 'out' }[s.k] || '', s.label || s.cell, s.k === 'in' || s.k === 'twice' || typeof s.v === 'number' ? num(s.v) : String(s.v).trim());
  }
  const current = f.shown ?? f.now;
  if (current != null) row('line', f.part || f.shown === null ? `${f.part?.split('(')[0] || f.fn} gives` : `Your ${word}`, num(current));
  if (f.would !== null && f.would !== undefined) row('all', f.kinds[0] === 'typed' ? 'The rows add up to' : f.kinds.includes('twice') ? 'Each amount once' : f.kinds.join() === 'old' ? 'The rows give' : split ? 'With the change below' : f.part ? 'After the change to this part' : 'With everything', num(f.would));
  return ol;
}
function copy(text) {
  const b = el('button', '', 'Copy'); b.type = 'button';
  b.onclick = async () => { try { await navigator.clipboard.writeText(text); b.textContent = 'Copied'; } catch { b.textContent = 'Select it and copy'; } setTimeout(() => { b.textContent = 'Copy'; }, 1800); };
  return b;
}
function why(f, split) {
  const d = el('div', 'why'), say = (h, ...ps) => { d.append(el('h3', '', h)); for (const p of ps) d.append(el('p', '', ...(Array.isArray(p) ? p : [p]))); };
  const word = f.fn === 'AVERAGE' ? 'average' : 'total', off = f.shown !== null && f.would !== null && f.would !== undefined ? f.would - f.shown : null;
  const gap = off === null ? '' : percent ? num(Math.abs(off)) : Math.abs(off).toLocaleString(undefined, [f.shown, f.would].some(v => !Number.isInteger(Math.round(v * 1e6) / 1e6)) ? { minimumFractionDigits: 2, maximumFractionDigits: 2 } : { maximumFractionDigits: 2 });
  if (split && f.beside.length) d.append(el('p', '', `The suggested formula still has ${split.repeated ? 'an overlap' : 'a gap'}. Check both ranges before using it.`));
  if ((!split || f.kinds.join() === 'old') && off !== null && Math.abs(off) >= 0.005) d.append(el('p', 'big', f.part ? `The ${f.part.split('(')[0]} part of this formula is ` : `This ${word} is `, el('b', '', `${gap} too ${off > 0 ? 'low' : 'high'}`), f.asText.length || f.beside.length ? f.asText.length + f.beside.length === 1 ? ' if that amount belongs in it.' : ' if those amounts belong in it.' : '.'));
  if (f.asText.length) say(`${one(f.asText.length, 'amount is', 'amounts are')} stored as text`,
    `${f.fn} skips text, even when it looks like a number: ${some(f.asText, x => `${x.cell} “${x.text.trim()}”`)}.`,
    `To fix it, set the cell to General, type ${f.asText.length === 1 ? f.asText[0].value : 'the plain number'} and press Enter.`);
  if (f.unclear.length) say(`${one(f.unclear.length, 'amount', 'amounts')} could be read two ways`, `${some(f.unclear, x => `${x.cell} “${x.text.trim()}” is ${num(x.either[0])} or ${x.either[1]}`, 4)}. ${f.fn} skips it because it is text. It is not in the figures here.`);
  if (f.beside.length) {
    const kids = [`The formula covers ${f.range}. ${one(f.beside.length, 'amount sits', 'amounts sit')} right next to that: ${some(f.beside, x => x.label ? `${x.label} (${x.cell})` : x.cell)}.`];
    const t = f.beside.filter(x => x.text !== null);
    if (t.length) kids.push(` ${some(t, x => x.cell)} ${t.length === 1 ? 'is also text. Type it again as a plain number' : 'are also text. Type them again as plain numbers'}, or ${f.fn} still skips ${t.length === 1 ? 'it' : 'them'}.`);
    say(f.across ? 'The range leaves out a column' : 'The range leaves out a row', kids.join(''), ...(f.fixed ? [[f.beside.length === 1 ? 'If it belongs, use ' : 'If they belong, use ', el('code', '', f.fixed), ' ', copy(f.fixed)]] : []));
  }
  if (f.twice.length) say('Something is counted twice', `${some(f.twice, x => `${x.cell} (${num(x.value)})`)} already ${f.twice.length === 1 ? 'adds' : 'add'} up rows that are inside this total.`);
  if (f.kinds.includes('old')) say('The saved result is out of date', `The formula now gives ${num(f.now)}. In Excel, press F9, and check that Formulas, Calculation Options is on Automatic.`);
  if (f.kinds.includes('error')) say('An error stops it', `Repair ${some(f.errors, x => `${x.cell} (${x.text})`)} first. One error blanks the whole ${word}.`);
  if (f.typed) say('This total is a plain number', `There is no formula in ${f.cell}, so it stays the same when a row changes.`, ['A formula that follows the rows: ', el('code', '', f.fixed), ' ', copy(f.fixed)]);
  if (f.part) say('These figures cover only part of the formula', ['We checked ', el('code', '', f.part), '. After any change, check the final amount in Excel.'], [el('code', '', f.formula.length > 300 ? f.formula.slice(0, 300) + '…' : f.formula)]);
  if (f.also.length) {
    const ul = el('ul'); for (const a of f.also.slice(0, 200)) ul.append(el('li', '', `${a.cell}: ${a.shown !== null ? `says ${num(a.shown)}, ` : ''}with everything ${a.would === null ? 'unknown' : num(a.would)}`, ...(a.fixed ? [' ', el('code', '', a.fixed)] : [])));
    d.append(el('details', '', el('summary', '', `${one(f.also.length, 'more total skips', 'more totals skip')} the same ${f.across ? 'column' : 'row'}${f.beside.length === 1 ? '' : 's'}`), ul));
  }
  return d;
}
function show(r, name, isSample) {
  out.replaceChildren();
  const add = (...n) => out.append(...n);
  if (!r.ok) { add(el('p', 'sum', `${name} could not be read.`), el('p', 'say', r.why)); return; }
  const splitCells = new Map(r.boundaries.map(b => [b.sheet + '!' + b.cell, b]));
  const flagged = new Set(splitCells.keys());
  for (const f of r.findings) for (const item of [f, ...f.also]) flagged.add(f.sheet + '!' + item.cell);
  const n = flagged.size, unread = r.conditional.length + r.skipped.length + r.noResult;
  const addresses = list => list.slice(0, 8).join(', ') + (list.length > 8 ? ` and ${list.length - 8} more` : '');
  if (isSample) add(el('p', 'sum', 'Here is an invented file.'), el('p', 'say', 'The committee thinks its summer fair costs 1,115.60. Open your own file to see yours.'));
  else if (n) add(el('p', 'sum', `The check flagged ${one(n, 'cell', 'cells').toLowerCase()} in ${name}.`));
  else if (unread) add(el('p', 'sum', `The check for ${name} is incomplete.`));
  else if (r.totals) add(el('p', 'sum', `The checks found no missing amounts or short ranges in ${name}.`));
  else add(el('p', 'sum', `This page found no totals it could check in ${name}.`));
  if (r.totals) add(el('p', 'say', `We checked the entries for ${one(r.totals, 'total', 'totals').toLowerCase()}.`));
  if (r.skipped.length) add(el('p', 'say', `We couldn’t verify ${addresses(r.skipped)}. Check ${r.skipped.length === 1 ? 'that cell' : 'those cells'} in Excel.`));
  if (r.conditional.length) add(el('p', 'say', `This page skips SUMIF and SUMIFS. Check ${addresses(r.conditional)} in Excel.`));
  if (r.noResult) add(el('p', 'say', `${one(r.noResult, 'total has', 'totals have')} no saved result to compare. Recalculate in Excel, save the file and try again.`));
  for (const b of r.boundaries.slice(0, 50)) {
    const amount = `${num(b.value)} in ${b.ref}${b.label ? ' (' + b.label + ')' : ''}`;
    add(el('article', 'hit', el('h2', 'where', b.repeated ? 'The ranges overlap' : 'There is a gap between the ranges', el('small', '', `Cell ${b.cell} on sheet ${b.sheet}`)),
      el('div', 'why', el('p', '', b.repeated ? b.overlap ? `SUM counts the numbers in ${b.overlap} twice, including the ${amount}.` : `SUM counts the ${amount} twice.` : `SUM leaves out the ${amount}.`),
        el('p', '', el('code', '', `=${b.formula}`)),
        el('p', '', b.repeated ? 'If each amount belongs in the total only once, remove the overlap.' : 'If this amount belongs in the total, extend one range to include it. Otherwise, leave the gap.'))));
  }
  if (r.boundaries.length > 50) add(el('p', 'say', `Only the first 50 of ${num(r.boundaries.length)} gaps and overlaps are shown.`));
  for (const f of r.findings.slice(0, 100)) {
    percent = !!f.percent;
    const split = splitCells.get(f.sheet + '!' + f.cell);
    const art = el('article', 'hit', el('h2', 'where', f.label || 'A total', el('small', '', `${f.head ? `${f.head}. ` : ''}Cell ${f.cell} on sheet ${f.sheet}`)), tape(f, split), why(f, split)); add(art);
  }
  percent = false;
  if (r.findings.length > 100) add(el('p', 'say', `${num(r.findings.length - 100)} smaller ones are not shown.`));
  const q = [];
  for (const f of r.notes.slice(0, 50)) {
    const w = `${f.sheet}, ${f.cell}${f.label ? ` (${f.label})` : ''}: `;
    if (f.unseen.length) q.push(`${w}includes ${num(f.unseenSum)} from ${f.unseen.length === 1 ? 'a hidden row' : `${f.unseen.length} cells in hidden rows`}, ${some(f.unseen)}.`);
    if (f.words.length) q.push(`${w}skips words in ${some(f.words, x => `${x.cell} “${x.text.trim().slice(0, 40)}”`, 4)}.`);
  }
  if (q.length && !isSample) { const ul = el('ul'); for (const t of q) ul.append(el('li', '', t)); add(el('details', 'quiet', el('summary', '', `${one(q.length, 'smaller thing', 'smaller things')} to know`), ul)); }
}
let turn = 0;
async function open(file) {
  if (!file) return;
  const mine = ++turn, name = file.name;
  out.replaceChildren(el('p', 'sum', `Reading ${name}…`));
  let r;
  try {
    if (file.size > 60e6) r = { ok: false, why: 'It is over 60 MB, which is more than this page opens.' };
    else { const b = new Uint8Array(await file.arrayBuffer()); await new Promise(f => setTimeout(f, 30)); r = checkTotals(b); }
  } catch { r = { ok: false, why: 'The file is damaged, or too big for this page. Open it in Excel, save a fresh copy and try that.' }; }
  if (mine !== turn) return;
  show(r, name); out.focus({ preventScroll: true }); out.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
}
const f = $('f'), drop = document.querySelector('.drop');
f.onchange = () => { open(f.files[0]); f.value = ''; };
addEventListener('dragover', e => { e.preventDefault(); drop.classList.add('over'); });
addEventListener('dragleave', e => { if (!e.relatedTarget) drop.classList.remove('over'); });
addEventListener('drop', e => { e.preventDefault(); drop.classList.remove('over'); open(e.dataTransfer.files[0]); });
show(checkTotals(Uint8Array.from(atob(sample), c => c.charCodeAt(0))), 'Summer fair.xlsx', true);
