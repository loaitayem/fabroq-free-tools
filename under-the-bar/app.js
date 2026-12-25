/* (c) 2026 FABROQ LLC. Terms of use: https://loaitayem.github.io/fabroq-free-tools/terms/ */
import * as pdfjs from './pdf/pdf.min.mjs';
import { readPage, olderWords, olderPictures, flatten, picturePdf } from './bars.js';
const url = p => new URL(p, import.meta.url).href;
pdfjs.GlobalWorkerOptions.workerSrc = url('pdf/pdf.worker.min.mjs');
const $ = id => document.getElementById(id), out = $('out'), SVG = 'http://www.w3.org/2000/svg';
const el = (tag, text, cls, ...kids) => { const e = document.createElement(tag); if (text) e.textContent = text; if (cls) e.className = cls; e.append(...kids); return e; };
const svg = (tag, at, text) => { const e = document.createElementNS(SVG, tag); for (const k in at) e.setAttribute(k, at[k]); if (text) e.textContent = text; return e; };
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const open = (data, strict) => pdfjs.getDocument({ data, stopAtErrors: !!strict, cMapUrl: url('pdf/cmaps/'), wasmUrl: url('pdf/decoders/'), useWasm: false }).promise;
const many = (n, one, more) => n === 1 ? `1 ${one}` : `${n.toLocaleString('en-US')} ${more || one + 's'}`;
const pagesOf = l => { const s = l.map(String); return (s.length === 1 ? 'page ' : 'pages ') + (s.length > 6 ? s.slice(0, 5).join(', ') + ` and ${s.length - 5} more` : s.length > 1 ? s.slice(0, -1).join(', ') + ' and ' + s.at(-1) : s[0]); };
const rest = () => new Promise(r => setTimeout(r));
const SHOWN = 12; let turn = 0, links = [];

function lift(p) { // the page as it looks, with a slip of paper in place of every bar that holds something
  const s = svg('svg', { viewBox: `0 0 ${p.W} ${p.H}`, role: 'img', 'aria-label': `Page ${p.n} with the bars lifted` }); s.append(svg('image', { href: p.look, width: p.W, height: p.H }));
  for (const f of p.bars) {
    const [x, y, X, Y] = f.box, w = X - x, h = Y - y, c = `rgb(${f.on.map(Math.round)})`; s.append(svg('rect', { x, y, width: w, height: h, fill: '#fff' }));
    if (f.crop) s.append(svg('image', { href: f.crop, x, y, width: w, height: h }));
    else { const [a, b] = f.line, n = Math.hypot(b[0] - a[0], b[1] - a[1]), turnBy = Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI; s.append(svg('text', { transform: `translate(${a[0]} ${a[1]}) rotate(${turnBy})`, 'font-size': f.size, textLength: Math.max(1, n - 2), lengthAdjust: 'spacingAndGlyphs' }, f.text)); }
    s.append(svg('rect', { x, y, width: w, height: h, fill: c, class: w < h ? 'ink side' : 'ink' }));
  }
  return s;
}
const crop = (from, b) => { const c = canvas(Math.max(1, Math.round(b[2] - b[0])), Math.max(1, Math.round(b[3] - b[1]))); c.getContext('2d').drawImage(from, b[0], b[1], c.width, c.height, 0, 0, c.width, c.height); return c.toDataURL('image/png'); };

async function read(file) {
  const me = ++turn; for (const l of links) URL.revokeObjectURL(l); links = [];
  const note = el('p', `Reading ${file.name}`, 'sum'), step = el('p', '', 'say'); out.replaceChildren(note, step);
  const stop = (big, small) => { if (me === turn) { out.replaceChildren(el('p', big, 'sum'), el('p', small, 'say')); out.focus(); } };
  let bytes, doc;
  try { bytes = new Uint8Array(await file.arrayBuffer()); } catch { return stop('This file could not be read.', 'It may have been moved. Please open it again.'); }
  if (!String.fromCharCode(...bytes.subarray(0, 1024)).includes('%PDF')) return stop('This is not a PDF.', 'This page reads only PDFs. If you have a Word file, choose Save As and then PDF in Word, and open that one here.');
  try { doc = await open(bytes.slice()); } catch (e) { return e?.name === 'PasswordException' ? stop('This PDF opens only with a password.', 'Save a copy without the password, and open the copy here.') : stop('This PDF is damaged.', 'It could not be opened, so nothing in it was checked.'); }
  let strict = null; try { strict = await open(bytes.slice(), true); } catch { /* every page is then read the forgiving way, and said to be in doubt */ }
  const pages = [], failed = [], partly = []; let blocks = 0, shown = 0; const onPages = [];
  for (let n = 1; n <= doc.numPages; n++) {
    if (me !== turn) { strict?.loadingTask.destroy(); return doc.loadingTask.destroy(); }
    step.textContent = doc.numPages > 1 ? `Page ${n} of ${doc.numPages}` : ''; if (n % 4 === 1) await rest();
    try {
      const page = await doc.getPage(n), r = await readPage(pdfjs, page, canvas); let same = false; // a strict reader stops at the first thing it cannot read; the forgiving one skips it in silence
      try { const q = await strict.getPage(n), [a, b] = await Promise.all([q.getOperatorList(), page.getOperatorList()]); same = a.fnArray.length === b.fnArray.length; q.cleanup(); } catch { /* in doubt */ }
      if (r.lost || !same) partly.push(n); const sure = r.pictures.filter(p => p.sure);
      const words = r.finds.filter(f => f.why === 'bar'), p = { n, W: r.W, H: r.H, bars: words, pics: sure.length, quiet: r.finds.filter(f => f.why !== 'bar'), panels: r.pictures.filter(p => !p.sure).map(p => crop(p.from || r.alone.canvas, p.box)), marks: r.marks.map(m => m.text ? m : { ...m, crop: crop(r.full.canvas, m.box) }) };
      for (const q of sure) if (!words.some(f => f.box[0] < q.box[2] && f.box[2] > q.box[0] && f.box[1] < q.box[3] && f.box[3] > q.box[1])) p.bars.push({ box: q.box, on: [q.on, q.on, q.on], crop: crop(q.from || r.alone.canvas, q.box), drawn: !!q.drawn });
      p.bars.sort((a, b) => a.box[1] - b.box[1] || a.box[0] - b.box[0]);
      if (r.blocks.length) { blocks += r.blocks.length; onPages.push(n); }
      if (p.bars.length && shown < SHOWN) { shown++; p.look = r.full.canvas.toDataURL('image/jpeg', 0.85); }
      pages.push(p); page.cleanup();
    } catch (e) { console.warn(e); failed.push(n); }
  }
  step.textContent = 'Looking for earlier versions'; let older = []; try { older = await olderWords(open, bytes, doc); } catch { /* none could be opened */ }
  let past = { found: [], unsure: false }; try { past = await olderPictures(pdfjs, open, bytes, doc, canvas, older.pairs); } catch (e) { console.warn(e); past.unsure = true; }
  for (const f of past.found) f.crop = crop(f.from, f.box);
  strict?.loadingTask.destroy(); if (me !== turn) return;
  show({ file, doc, pages, failed, partly, blocks, onPages, older, past });
}

function show({ file, doc, pages, failed, partly, blocks, onPages, older, past }) {
  const bad = pages.filter(p => p.bars.length), n = bad.reduce((s, p) => s + p.bars.length, 0), quiet = pages.filter(p => p.quiet.length), q = quiet.reduce((s, p) => s + p.quiet.length, 0), panels = pages.filter(p => p.panels.length), before = older.length + past.found.length, marks = pages.flatMap(p => p.marks.map(m => ({ ...m, n: p.n }))), undone = marks.length, all = [el('p', `${file.name}, ${many(doc.numPages, 'page')}`, 'name')];
  const marked = () => { const list = el('ul'); for (const m of marks.slice(0, 40)) { const i = m.crop && el('img'); if (i) { i.src = m.crop; i.alt = 'What is still shown in the marked place'; i.style.maxWidth = '100%'; } list.append(el('li', '', '', el('span', `Page ${m.n}`), i || el('q', m.text))); } return [el('p', `Somebody chose ${undone === 1 ? 'this' : 'these'} for blacking out, and the last step, usually a button called Apply, was not taken. ${undone === 1 ? 'It is' : 'They are'} still there for everybody to read${undone > 40 ? `; the first 40 of ${undone} are shown` : ''}:`, 'say'), el('div', '', 'marks', list), el('p', 'Open the file in the program where it was marked, press Apply, save it, and open the saved file here again.', 'say')]; };
  if (n) {
    const every = bad.flatMap(p => p.bars), has = { typed: every.some(f => f.ink === 'typed'), read: every.some(f => f.ink === 'read'), field: every.some(f => f.ink === 'field'), pic: every.some(f => f.crop && !f.drawn), drawn: every.some(f => f.drawn) };
    all.push(el('h2', n === 1 ? 'One bar still has something under it.' : `${n} bars still have something under them.`, 'sum'));
    if (has.typed) all.push(el('p', 'The words are covered, and they are still in the file. Anybody can select them and copy them out.', 'say'));
    if (has.read) all.push(el('p', 'The bars are part of the scan, and that is fine. But the scanner also wrote the words down as text behind the picture, and that text was not cleaned.', 'say'));
    if (has.pic) all.push(el('p', 'The bar was laid on top of a picture. Under it the picture is untouched, and anybody can take it out of the file.', 'say'));
    if (has.field) all.push(el('p', 'This is a form. The box looks black, and the answer somebody typed into it is still stored behind it.', 'say'));
    if (has.drawn) all.push(el('p', 'Under a bar there are letters or lines that were drawn, not typed. Anybody with a drawing program can move the bar away.', 'say'));
    let told = false; for (const p of bad) {
      if (!p.look && !told) { told = true; all.push(el('p', `The first ${SHOWN} pages are drawn above. For the others, this is what lies under the bars:`, 'say')); }
      const list = el('ol'); for (const f of p.bars) { const li = el('li', f.crop ? '' : f.text); if (f.crop) { const i = el('img'); i.src = f.crop; i.alt = 'What the picture shows under the bar'; li.append(i); } list.append(li); }
      const side = el('div', '', 'side', el('h2', `Page ${p.n}`), list), row = el('div', '', 'page');
      if (p.look) { const view = el('div', '', 'view', lift(p)), b = el('button', 'Put the bars back', 'plain'); b.type = 'button'; b.onclick = () => { b.textContent = view.classList.toggle('up') ? 'Put the bars back' : 'Lift the bars'; }; side.append(b); row.append(view); setTimeout(() => view.classList.add('up'), 700); }
      row.append(side); all.push(row);
    }
    all.push(copyBox(file, doc, partly));
  } else if (failed.length || partly.length) all.push(el('h2', 'Part of this file could not be read.', 'sum'), el('p', `So this page cannot tell you that the bars are clean. ${q || before ? 'What it did find is below.' : 'In the rest of the file it found nothing hidden.'}`, 'say'));
  else if (undone && !q && !before) all.push(el('h2', undone === 1 ? 'One place was marked, and never blacked out.' : `${undone} places were marked, and never blacked out.`, 'sum'), ...marked());
  else if (q || before) all.push(el('h2', q ? 'This file holds words that the page does not show.' : 'An earlier version is still inside this file.', 'sum'), el('p', (blocks ? `Under the ${blocks === 1 ? 'dark block' : many(blocks, 'dark block')} on ${pagesOf(onPages)} no words were found. ` : 'There are no black bars on its pages. ') + 'Read what is below before you send it.', 'say'));
  else if (blocks) all.push(el('h2', panels.length ? 'No words were found under the bars.' : 'Nothing was found under the bars.', 'sum'), el('p', `${many(blocks, 'dark block')} on ${pagesOf(onPages)}, and no words${panels.length ? '' : ', no picture'} and no drawing were found under ${blocks === 1 ? 'it' : 'any of them'}. ${panels.length ? 'But a picture goes on under a panel, and you can see that part below. ' : ''}Now read what is still in plain sight, once, slowly.`, 'say'));
  else all.push(el('h2', 'No covered words in this file.', 'sum'), el('p', 'There are no black bars on its pages either. If you expected some, they were lost on the way: open the file you are really going to send.', 'say'));
  if (undone && (n || q || before || failed.length || partly.length)) all.push(el('div', '', 'more', el('h2', undone === 1 ? 'One place was marked, and never blacked out' : `${undone} places were marked, and never blacked out`), ...marked()));
  if (failed.length) all.push(el('div', '', 'more', el('h2', `Not checked: ${pagesOf(failed)}`), el('p', 'This could not be drawn here, so nothing is said about it.')));
  if (partly.length) all.push(el('div', '', 'more', el('h2', `Only partly read: ${pagesOf(partly)}`), el('p', 'A picture or another part there is damaged or of a kind this page does not know. It is not shown here, and something may be hidden in it.')));
  if (older.length) { const list = el('ul'); let k = 0; for (const o of older) for (const t of o.lost) if (k++ < 40) list.append(el('li', '', '', el('span', o.gone ? `Old page ${o.page}` : `Page ${o.page}`), el('q', t.length > 240 ? t.slice(0, 240) + '…' : t))); all.push(el('div', '', 'more', el('h2', 'What the earlier version said'), el('p', `The file was changed and saved again, and the version before that was kept. These words were in it then and are on no page now${k > 40 ? `; the first 40 of ${k} are shown` : ''}:`), list)); }
  if (past.found.length) { const list = el('ul'); for (const f of past.found.slice(0, 12)) { const i = el('img'); i.src = f.crop; i.alt = 'What the earlier picture showed here'; i.style.maxWidth = '100%'; list.append(el('li', '', '', el('span', `Page ${f.page}`), i)); } all.push(el('div', '', 'more', el('h2', 'The picture from before the bars'), el('p', `The page was replaced by a blacked-out picture, and the old picture was kept in the file. It still shows this${past.found.length > 12 ? `; the first 12 places of ${past.found.length}` : ''}:`), list)); }
  if (past.unsure) all.push(el('div', '', 'more', el('h2', 'An earlier version holds other pictures.'), el('p', 'This file was saved over an older one, and the pictures in the two could not be compared. If you blacked out a scan, send the clean copy instead.')));
  if (q) {
    const list = el('ul'); let k = 0; for (const p of quiet) for (const f of p.quiet) if (k++ < 60) list.append(el('li', '', '', el('span', `Page ${p.n}`), el('q', f.text), f.why === 'outside' ? ' (off the edge)' : f.why === 'field' ? ' (an answer in a form)' : ''));
    const d = el('details', '', '', el('summary', `Show ${q === 1 ? 'it' : q > 60 ? 'the first 60' : 'all ' + q}`), list); d.open = q <= 6;
    all.push(el('div', '', 'more', el('h2', `${n ? 'Also: ' : ''}${q === 1 ? 'one piece' : q + ' pieces'} of text you cannot see`.replace(/^./, c => c.toUpperCase())), el('p', 'White words on white paper, words under a white patch, an answer in a form that is not shown, or words off the edge of the page. Sometimes it is only a printer’s mark. It is in the file all the same.'), d));
  }
  if (panels.length) { const box = el('ul'); for (const p of panels.slice(0, 8)) for (const c of p.panels.slice(0, 4)) { const i = el('img'); i.src = c; i.alt = 'The part of the picture that is covered'; i.style.maxWidth = '100%'; box.append(el('li', '', '', el('span', `Page ${p.n}`), i)); } all.push(el('div', '', 'more', el('h2', 'A picture goes on under a plain panel.'), el('p', 'This is usual in a designed page. Look whether the covered part matters:'), box)); }
  if (!n && (before || past.unsure || q)) all.push(copyBox(file, doc, partly));
  out.replaceChildren(...all); out.focus({ preventScroll: true }); out.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' });
}

function copyBox(file, doc, partly) {
  const b = el('button', 'Make a clean copy'), say = el('p', ''), me = turn; b.type = 'button'; say.setAttribute('role', 'status');
  b.onclick = async () => {
    b.disabled = true; const pages = [];
    try {
      for (let n = 1; n <= doc.numPages; n++) {
        say.textContent = `Page ${n} of ${doc.numPages}`; if (n % 2) await rest(); if (me !== turn) return;
        const page = await doc.getPage(n), v = page.getViewport({ scale: 1 }), r = await readPage(pdfjs, page, canvas, Math.max(1400, v.width * 200 / 72)), flat = flatten(r);
        const jpeg = new Uint8Array(await (await new Promise((ok, no) => flat.toBlob(x => x ? ok(x) : no(new Error('no picture')), 'image/jpeg', 0.88))).arrayBuffer()); pages.push({ w: v.width, h: v.height, W: r.W, H: r.H, jpeg }); page.cleanup();
      }
      const blob = picturePdf(pages), made = await open(new Uint8Array(await blob.arrayBuffer())); let left = 0; say.textContent = 'Checking the copy';
      for (let n = 1; n <= made.numPages; n++) { const r = await readPage(pdfjs, await made.getPage(n), canvas, 900); left += r.letters + r.pictures.length; }
      if (left || made.numPages !== doc.numPages) throw new Error('the copy is not clean');
      const link = URL.createObjectURL(blob); links.push(link); const a = el('a', `Save ${file.name.replace(/\.pdf$/i, '')}-clean.pdf`); a.href = link; a.download = file.name.replace(/\.pdf$/i, '') + '-clean.pdf';
      say.replaceChildren('The copy was opened and checked: it holds pictures of the pages and not one letter of text. ', a); a.click(); b.textContent = 'Make it again'; b.disabled = false;
    } catch (e) { console.warn(e); say.textContent = 'The copy could not be made. Nothing was saved, and your file is as it was.'; b.disabled = false; }
  };
  return el('div', '', 'copy', el('h2', 'Save a copy with nothing underneath'), el('p', 'Every page becomes one picture, with its bars down. Where a name showed faintly through a bar, it is taken out. Nobody can copy text out of the copy, and nobody can search in it either.'), el('p', 'Do you still have the Word file? Then you can also replace the names there with XXXX, save it as a PDF again, and open that one here.'), ...(partly.length ? [el('p', `One thing first: a part of ${pagesOf(partly)} could not be read here, so it will be missing from the copy.`, 'miss')] : []), b, say);
}

$('f').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) read(f); };
$('try').onclick = async () => { try { const b = await (await fetch(url('sample.pdf'))).blob(); read(new File([b], 'letter-to-the-housing-office.pdf')); } catch { out.replaceChildren(el('p', 'The letter could not be loaded.', 'say')); } };
addEventListener('dragover', e => { e.preventDefault(); document.querySelector('.drop').classList.add('over'); });
addEventListener('dragleave', e => { if (!e.relatedTarget) document.querySelector('.drop').classList.remove('over'); });
addEventListener('drop', e => { e.preventDefault(); document.querySelector('.drop').classList.remove('over'); const f = e.dataTransfer?.files[0]; if (f) read(f); });
