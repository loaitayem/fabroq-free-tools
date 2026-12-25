/* (c) 2026 FABROQ LLC. Terms of use: https://loaitayem.github.io/fabroq-free-tools/terms/ */
import { check, right, repairBook, repairCsv, parts, days, words, iso, monthName } from './dates.js';
import { sample } from './sample.js';
const $ = id => document.getElementById(id), out = $('out');
const el = (tag, cls, ...kids) => { const n = document.createElement(tag); if (cls) n.className = cls; n.append(...kids); return n; };
const svg = (tag, at, ...kids) => { const n = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const k in at) n.setAttribute(k, at[k]); n.append(...kids); return n; };
const num = v => v.toLocaleString(), many = (n, a, b) => `${num(n)} ${n === 1 ? a : b}`;
const some = (list, f, max = 5) => list.slice(0, max).map(f).join(', ') + (list.length > max ? ` and ${num(list.length - max)} more` : '');
const button = (label, cls, fn) => { const b = el('button', cls, label); b.type = 'button'; b.onclick = () => fn(b); return b; };

// Two calendars, one above the other: each line takes a date from where Excel has it to where it belongs.
function fan(cells, top, bottom, note = n => `${many(n, "date is", "dates are")} missing from the top line. Excel has ${n === 1 ? "it" : "them"} as text, on no day at all.`) {
  const box = el('figure', 'fan'), step = Math.ceil(cells.length / 400), list = cells.filter((_, i) => i % step === 0), all = [...cells.map(c => c.v), ...cells.filter(c => c.was !== null).map(c => c.was)];
  const a = parts(Math.min(...all)), z = parts(Math.max(...all)), from = days(a.y, a.m, 1), to = days(z.y + (z.m === 12 ? 1 : 0), z.m % 12 + 1, 1), texts = cells.filter(c => c.was === null).length;
  let seen = 0; const draw = () => {
    const w = box.clientWidth; if (!w || w === seen) return; seen = w; const x = v => 1 + (v - from) / (to - from) * (w - 2), k = Math.max(1, parseFloat(getComputedStyle(document.documentElement).fontSize) / 16), y1 = 62 * k, y2 = y1 + 156, g = []; // k: how much larger than usual the reader's text is
    const months = (z.y - a.y) * 12 + z.m - a.m + 1, every = [1, 2, 3, 6, 12, 24, 60, 120].find(e => w / (months / e) > 44 * k) || 240;
    for (let i = 0; i <= months; i++) {
      const m = (a.m - 1 + i) % 12, y = a.y + ((a.m - 1 + i) / 12 | 0), at = x(days(y, m + 1, 1));
      for (const [p, q] of [[y1 - 14, y1], [y2, y2 + 14]]) g.push(svg('line', { x1: at, x2: at, y1: p, y2: q, class: 'tick' }));
      if (i < months && (y * 12 + m) % every === 0 && at + 34 * k < w) for (const p of [y1 - 5, y2 + 10 + 14 * k]) g.push(svg('text', { x: at + 5, y: p, class: 'mon' }, every >= 12 || (m === 0 && months > 12) ? String(y) : new Date(Date.UTC(y, m, 1)).toLocaleString('en', { month: 'short', timeZone: 'UTC' })));
    }
    g.push(svg('line', { x1: 0, x2: w, y1, y2: y1, class: 'rail' }), svg('line', { x1: 0, x2: w, y1: y2, y2, class: 'rail' }));
    for (const c of list) if (c.was !== null) g.push(svg('line', { x1: x(c.was + .5), y1, x2: x(c.v + .5), y2, class: Math.abs(c.was - c.v) > .5 ? 'move' : 'stay' }));
    for (const c of list) { g.push(svg('rect', { x: x(c.v + .5) - 2, y: y2 - 11, width: 4, height: 11, class: 'good' })); if (c.was !== null) g.push(svg('rect', { x: x(c.was + .5) - 3, y: y1, width: 6, height: 11, class: Math.abs(c.was - c.v) > .5 ? 'bad' : 'good' })); }
    g.push(svg('text', { x: 0, y: 20 * k, class: 'cap' }, top), svg('text', { x: 0, y: y2 + 10 + 46 * k, class: 'cap' }, bottom));
    box.replaceChildren(svg('svg', { width: w, height: y2 + 10 + 54 * k, role: 'img', 'aria-label': `${top}: the dates are spread out. ${bottom}: they are where they belong.` }, ...g), ...(texts ? [el('figcaption', '', note(texts))] : []));
  };
  new ResizeObserver(() => requestAnimationFrame(draw)).observe(box); return box;
}
function month(cells) { // the month that loses most
  const want = new Map(), key = v => { const p = parts(v); return p.y * 12 + p.m; }, has = new Map();
  for (const c of cells) { const k = key(c.v); if (!want.has(k)) want.set(k, [0, c.v]); want.get(k)[0]++; if (c.was !== null) has.set(key(c.was), (has.get(key(c.was)) || 0) + 1); }
  let best = null; for (const [k, [n, v]] of want) { const h = has.get(k) || 0; if (!best || n - h > best.n - best.h) best = { n, h, v }; }
  return best && best.n > best.h ? best : null;
}
function table(f, cells, csv) {
  const rows = cells.filter(c => c.was === null || Math.abs(c.was - c.v) > .5), body = el('tbody');
  for (const c of rows.slice(0, 300)) body.append(el('tr', '', el('td', '', f.cell(c.r)), el('td', c.was === null ? 'txt' : 'wrong', c.was === null ? `“${c.raw}”` : words(c.was)), el('td', '', words(c.v))));
  const t = el('table', '', el('thead', '', el('tr', '', el('th', '', csv ? 'Where' : 'Cell'), el('th', '', csv ? 'Written as' : 'Excel has'), el('th', '', 'It is'))), body);
  const old = f.T.some(i => i.text.short && i.text.y > 2029 && i.text.y < 2050);
  return el('details', '', el('summary', '', `See ${rows.length === 1 ? 'the date' : `all ${num(rows.length)} dates`}`), t, ...(rows.length > 300 ? [el('p', 'say', `The first 300 are shown.`)] : []), ...(old ? [el('p', 'say', 'Years written with two digits, up to 49, are read as 20… here, as Excel does. If these are birthdays, put the century right.')] : []));
}
const regions = { dm: 'American', md: 'British or European' };
function finding(f, csv, state, again) {
  const art = el('article', 'hit', el('h2', '', f.head || 'A column of dates', el('small', '', csv ? f.range : `${f.range} on sheet ${f.sheet}`))), say = (h, p) => art.append(el('h3', '', h), el('p', '', p)), big = (...t) => art.append(el('p', 'big', ...t));
  const answer = state.get(f), cells = right(f, answer), first = { dm: 'day', md: 'month' }, other = { dm: 'md', md: 'dm' };
  const moved = cells.filter(c => c.was !== null && Math.abs(c.was - c.v) > .5), ask = (question, opts) => { art.append(el('p', '', question)); const d = el('div', 'choose'); for (const [k, label] of opts) { const b = button(label, answer === k ? 'on' : '', () => { state.set(f, k); again(); }); b.setAttribute('aria-pressed', String(answer === k)); d.append(b); } art.append(d); };
  const lose = () => { const m = month(cells); if (m) art.append(el('p', '', `Ask Excel for ${monthName(m.v)} and it finds ${m.n === 1 ? 'nothing, though the list has one date there' : `${m.h ? num(m.h) : 'none'} of the ${num(m.n)}`}.`)); };
  if (csv && cells.length && f.order && f.kind !== 'both') {
    const o = f.order, bad = f.open.length, stuck = f.T.filter(i => i.text[other[o]] === null).length, proof = f.T.find(i => i.text[other[o]] === null);
    big(`The file is right. It writes the ${first[o]} first.`);
    art.append(el('p', '', `${proof.raw} in ${f.cell(proof.r)} proves it. Opened in Excel with ${regions[o]} settings, ${many(bad, 'date', 'dates')} would move to the wrong day and ${num(stuck)} would stay text.`));
    if (bad) art.append(fan(f.T.filter(i => i.text[o] !== null).map(i => ({ v: i.text[o], was: i.text[other[o]] })), `In Excel with ${regions[o]} settings`, "In the file", n => `${many(n, "date", "dates")} would be missing from the top line, because Excel would keep ${n === 1 ? "it" : "them"} as text.`));
    art.append(table(f, cells, true)); return art;
  }
  if (f.kind === 'swapped' || (f.kind === 'ask' && answer === 'swap')) {
    big(el('b', '', `${many(moved.length, 'date is', 'dates are')} on the wrong day`), f.T.length ? `, and ${num(f.T.length)} ${f.T.length === 1 ? 'is' : 'are'} only text.` : f.half ? `. The other ${num(cells.length - moved.length)} are right.` : '.');
    lose(); art.append(fan(cells, 'What Excel has now', 'What the file said'));
    const ex = moved[0], o = f.order || 'dm', stuck = f.T.find(i => i.text[other[o]] === null), p = parts(ex.v), z = v => String(v).padStart(2, '0');
    if (f.half) say('What happened', `Excel and the file did not agree on whether the day or the month comes first. What was ${words(ex.v)} became ${words(ex.was)}. A date after the 12th can be read only one way, so Excel got those right, and nothing looks wrong.`);
    else say('What happened', `The file wrote the ${first[o]} first and Excel read the ${first[other[o]]} first. ${o === 'dm' ? `${z(p.d)}/${z(p.m)}` : `${z(p.m)}/${z(p.d)}`}/${p.y} was ${words(ex.v)}. Excel made it ${words(ex.was)}.${stuck ? ` There is no month ${o === 'dm' ? stuck.text.a : stuck.text.b}, so Excel left ${stuck.raw} as text.` : ''}`);
    if (f.kind === 'swapped' && f.half) say('How this page can tell', `The list jumps back or forth ${num(f.a)} times. With day and month put back it ${f.b ? `does so ${f.b === 1 ? 'once' : `${num(f.b)} times`}` : 'runs in order from top to bottom'}, and only dates up to the 12th had to move.`);
    else if (f.kind === 'swapped') say('How this page can tell', `Every text date has a day after the 12th, and none of the ${num(f.D.length)} real dates does. ${f.now > 4 && !f.then ? `Put right, they all fall between ${words(Math.min(...cells.map(c => c.v)))} and ${words(Math.max(...cells.map(c => c.v)))}.` : `Row by row the list jumps back or forth ${num(f.a)} times. Put right, ${f.b ? `it does so ${f.b === 1 ? 'once' : `${num(f.b)} times`}` : 'it runs in order'}.`}`);
    if (f.kind === 'ask') ask('You said the day and month are exchanged.', [['swap', 'Exchanged'], ['keep', 'Right as they are']]);
    art.append(table(f, cells)); return art;
  }
  if (f.kind === 'text') {
    big(el('b', '', `${many(f.T.length, 'date is', 'dates are')} only text.`)); lose();
    art.append(el('p', '', `Excel cannot sort or add up by date here. ${f.T.find(i => i.text.dm === null || i.text.md === null)?.raw ?? f.T[0].raw} shows the ${first[f.order]} comes first, so the rest can be read the same way.`), table(f, cells)); return art;
  }
  if (f.kind === 'ask' && f.about === 'text') {
    const i = f.open[0]; big(`These ${num(f.T.length)} dates can be read two ways.`); art.append(el('p', '', 'No day goes past the 12th, so the file does not say whether the day or the month comes first.'));
    ask(`${i.raw} in ${f.cell(i.r)} is:`, [['dm', words(i.text.dm)], ['md', words(i.text.md)]]); if (answer) art.append(table(f, cells, csv)); return art;
  }
  if (f.kind === 'ask') {
    const i = f.low[0], q = right(f, 'swap').find(c => c.r === i.r); big(`${many(f.low.length, 'date', 'dates')} may have day and month exchanged.`);
    art.append(el('p', '', f.T.length ? `${num(f.T.length)} more ${f.T.length === 1 ? 'is' : 'are'} only text (${some(f.T, t => t.raw, 3)}). Excel leaves that behind when it reads a file the wrong way round. ${f.stray ? `But ${f.high.length ? 'some real dates are after the 12th' : 'some of the text could have been read'}, so part of the list may come from another place.` : 'A list put together from two places can look the same.'}` : f.half && f.high.length < 3 ? 'As it stands, the list jumps back and forth. With day and month exchanged it runs in order.' : f.half ? `The ${num(f.high.length)} dates after the 12th ${f.tidy ? 'run in order' : 'lie close together'}. ${f.tidy ? 'The ones up to the 12th do so only with day and month exchanged.' : `${num(f.out)} of the ${num(f.low.length)} up to the 12th fall outside that time, and none does when day and month are exchanged.`}` : `None of the ${num(f.D.length)} falls after the 12th. As they stand, the list jumps back or forth ${num(f.a)} times. With day and month exchanged it ${f.b ? `does so ${f.b === 1 ? 'once' : `${num(f.b)} times`}` : 'runs in order'}.`));
    ask(`You know the file. ${f.cell(i.r)} is really:`, [['keep', words(i.date)], ['swap', words(q.v)]]); if (answer === 'keep') art.append(el('p', '', f.T.length ? 'Then the real dates stay as they are.' : 'Then nothing here needs repair.')); return art;
  }
  if (f.kind === 'both') {
    big('This column mixes two ways of writing dates.'); art.append(el('p', '', `The day comes first in ${some(f.dm, i => `${i.raw} (${f.cell(i.r)})`, 3)}. The month comes first in ${some(f.md, i => `${i.raw} (${f.cell(i.r)})`, 3)}.`), el('p', '', f.open.length ? `${many(f.open.length, 'date', 'dates')} could be either, such as ${some(f.open, i => `${i.raw} (${f.cell(i.r)})`, 3)}. Only the place they came from can settle it, so this page changes none of them.` : 'Each of them has only one possible reading. This page still changes none of them.')); return art;
  }
  big(`${many(f.T.length, 'date is', 'dates are')} only text, beside ${many(f.D.length, 'real date', 'real dates')}.`);
  art.append(el('p', '', `The text ones write the ${first[f.order]} first and can be repaired.`), ...(f.low.length ? [el('p', '', `The column seems to come from more than one place. Look at the real dates up to the 12th yourself: ${some(f.low, i => `${f.cell(i.r)} (${words(i.date)})`, 6)}. They stay as they are.`)] : []), table(f, cells)); return art;
}
function save(bytes, name, type) { const a = el('a'); a.href = URL.createObjectURL(new Blob([bytes], { type })); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); }

function show(r, name, isSample) {
  if (!r.ok) { out.replaceChildren(el('p', 'sum', `${name} could not be read.`), el('p', 'say', r.why)); return; }
  const state = new Map(), csv = r.kind === 'csv', stem = name.replace(/\.[^.]*$/, ''), ext = csv ? '.csv' : /\.xlsm$/i.test(name) ? '.xlsm' : '.xlsx';
  const draw = () => {
    const n = r.found.length, fixes = r.found.map(f => ({ f, cells: right(f, state.get(f)) })).filter(x => x.cells.some(c => c.was === null || c.was !== c.v)), kids = [];
    if (isSample) kids.push(el('p', 'sum', 'Here is an example, with invented payments.'), el('p', 'say', 'A youth club saved its payments for April. Excel with American settings opened them.'));
    else if (!n) kids.push(el('p', 'sum', r.dates ? `${name}: no exchanged dates found.` : `${name} has no dates this page can read.`), el('p', 'say', r.dates ? `${many(r.dates, 'date was', 'dates were')} checked. ${csv ? 'None of them shows that Excel would read it wrongly. If Excel has already opened and saved this list, check that file too.' : 'If every date is wrong in the same way and none is text, the file holds no trace of it. Compare one date with the place it came from.'}` : 'Dates written year first, or with the month as a word, are not listed. Excel does not exchange those.'));
    else kids.push(el('p', 'sum', `${name}: ${csv && r.found.every(f => f.order) ? `${many(n, 'date column', 'date columns')} could go wrong in Excel.` : `${many(n, 'column needs', 'columns need')} a look.`}`));
    if (fixes.length) {
      const note = el('span', 'note', r.signed ? 'The file is digitally signed. The copy will not be.' : csv ? 'Every date becomes year-month-day, like 2026-04-03. That cannot be read two ways.' : isSample ? 'Your own file will get the same button.' : 'Your own file stays as it is.');
      const go = button(isSample ? 'Save this example, repaired' : csv ? 'Save a safe copy' : 'Save a repaired copy', 'main', async b => {
        b.disabled = true;
        try { save(csv ? repairCsv(r.src, fixes) : await repairBook(r.src, fixes), `${stem}${csv ? ' safe dates' : ' repaired dates'}${ext}`, csv ? 'text/csv' : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'); note.textContent = 'Saved. Compare a few dates with the place they came from.'; }
        catch { note.textContent = 'This file is built in a way the page cannot rewrite safely. Use “Copy the right dates” instead.'; }
        b.disabled = false;
      });
      const bar = el('div', 'bar', go);
      if (fixes.length === 1) bar.append(button('Copy the right dates', '', async b => { const c = fixes[0].cells, lines = []; for (let i = 0; i < c.length; i++) { if (i) lines.push(...Array(c[i].r - c[i - 1].r - 1).fill('')); lines.push(iso(c[i].v)); } try { await navigator.clipboard.writeText(lines.join('\n')); b.textContent = `Copied. Paste at ${fixes[0].f.cell(c[0].r)}`; } catch { b.textContent = 'The browser did not allow it'; } setTimeout(() => { b.textContent = 'Copy the right dates'; }, 3000); }));
      bar.append(note); kids.push(bar);
    }
    for (const f of r.found.slice(0, 60)) kids.push(finding(f, csv, state, draw));
    if (n > 60) kids.push(el('p', 'say', `${num(n - 60)} more columns are not shown.`));
    out.replaceChildren(...kids);
  };
  draw();
}
let turn = 0;
async function open(file) {
  if (!file) return;
  const mine = ++turn, name = file.name; let r;
  out.replaceChildren(el('p', 'sum', `Reading ${name}…`));
  try {
    if (file.size > 60e6) r = { ok: false, why: 'It is over 60 MB, which is more than this page opens.' };
    else { const b = new Uint8Array(await file.arrayBuffer()); await new Promise(f => setTimeout(f, 30)); r = check(b); }
  } catch { r = { ok: false, why: 'The file is damaged, or too big for this page. Open it in Excel, save a fresh copy and try that.' }; }
  if (mine !== turn) return;
  show(r, name); out.focus({ preventScroll: true }); out.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
}
const f = $('f'), drop = document.querySelector('.drop');
f.onchange = () => { open(f.files[0]); f.value = ''; };
addEventListener('dragover', e => { e.preventDefault(); drop.classList.add('over'); });
addEventListener('dragleave', e => { if (!e.relatedTarget) drop.classList.remove('over'); });
addEventListener('drop', e => { e.preventDefault(); drop.classList.remove('over'); open(e.dataTransfer.files[0]); });
show(check(Uint8Array.from(atob(sample), c => c.charCodeAt(0))), 'April payments.xlsx', true);
