/* (c) 2026 FABROQ LLC. Terms of use: https://loaitayem.github.io/fabroq-free-tools/terms/ */
// Reads a CSV, pasted cells or a workbook into tables, and writes the repaired copies.
import { unzip, rels, styles, readSheet, rezip, parse, kid, kids, link, words as textOf, retag, tagOf, splice, at, colNo, colName, key } from './book.js';
import { accents, saved, MON } from './excel.js'; import { codes, bars, amounts, money, dated, summed, unsummed, label, phones, noMark } from './damage.js';

const clean = s => String(s ?? '').replace(/\s+/g, ' ').trim();
// a cell Excel changed, as 7.20579E+11, 8.46235e+11 or 4-Mar, with or without spaces around it: data, never a heading. The same test wherever a row is judged
const changed = v => { const t = String(v ?? '').trim(); return /^[\d.]+E\+\d+$/i.test(t) || /^\d{1,2}-[A-Z][a-z]{2}$|^[A-Z][a-z]{2}-\d\d$/.test(t) };
function table(name, grid, more) { // grid: sparse rows [{ r, cells: [] }], the heading is the first full line of words
  const width = grid.reduce((a, x) => Math.max(a, x.cells.length), 0), full = x => x.cells.filter(c => c && c.v.trim()).length, usual = [...grid.slice(0, 200).map(full)].sort((a, b) => a - b)[Math.min(grid.length, 200) >> 1] || 1;
  // a heading may be a year, as in Name, 2025, 2026, when the cells under it aren't years themselves
  // and only in a row that already reads as headings: a word over numbers, as ZIP over 02115. Blue over Yellow is a row of data.
  const word = d => d && /\p{L}/u.test(d.v) && !/^#[A-Z/0!]+[?!]?$/.test(d.v.trim()), over = (i, j) => grid.slice(i + 1, i + 300).filter(y => y.cells[j]?.v.trim() && !/^(n\/?a|none|null|nil|tbd|unknown|-+|—|\?+)$/i.test(y.cells[j].v.trim())).slice(0, 29), heady = (x, i) => x.cells.filter(word).length >= 2 && x.cells.some((d, j) => word(d) && over(i, j).length && over(i, j).filter(y => !/\p{L}/u.test(y.cells[j].v)).length * 2 >= over(i, j).length);
  const year = (x, i, c, j) => /^(19|20)\d\d$/.test(c.v.trim()) && heady(x, i) && !grid.slice(i + 1, i + 30).some(y => /^(19|20)\d\d$/.test(y.cells[j]?.v.trim() || ''));
  let top = grid.slice(0, 15).findIndex(x => full(x) >= Math.max(1, usual * .5)), own = grid.slice(0, 15).findIndex(x => more.lists?.some(l => l.r === x.r)), k = own >= 0 ? own : grid.slice(0, 15).findIndex((x, i) => i === top && x.cells.every((c, j) => !c || !c.v.trim() || year(x, i, c, j) || (/\p{L}/u.test(c.v) || /[^\x00-\x7f]/.test(c.v) && !/\p{Nd}/u.test(c.v)) && !c.skip && !changed(c.v)) && grid.slice(i + 1, i + 30).some(y => y.cells.some(c => c && /\p{Nd}/u.test(c.v))));
  // City, State, ZIP, 2028 over a 2027: the year is unclear, but the words still read as headings, so the row is the heading rather than none at all.
  // A cell Excel changed, as 7.20579E+11 or 4-Mar, is data, never a heading
  if (k < 0 && top >= 0 && grid[top].cells.every(c => !c || !c.v.trim() || /^(19|20)\d\d$/.test(c.v.trim()) || word(c) && !c.skip && !changed(c.v)) && heady(grid[top], top)) k = top;
  // The first row may be data that reads like headings, as USD 41 and Bay 3 over USD 12 and Bay 5. When a cell of it holds a digit and is built like most cells under it (letters and digits in the same order),
  // the page asks once whether that row holds headings or data. more.first is the answer: 'data' reads the table without a heading row, 'head' keeps the row as headings
  const built = v => v.trim().replace(/\p{L}+/gu, 'a').replace(/\p{Nd}+/gu, '9'), ask1 = !more.first && k === 0 && own < 0 && grid[0].cells.some((c, j) => c && /\p{Nd}/u.test(c.v) && !/^(19|20)\d\d$/.test(c.v.trim()) && (l => l.length > 0 && l.filter(y => built(y.cells[j].v) === built(c.v)).length * 2 >= l.length)(over(0, j)));
  if (more.first === 'data' && own < 0) k = -1;
  // while that question is open, no column is named after the first row: every heading reads as empty, so the page names columns and cells by their references
  // a heading that is a formula's result, as 2025 from =2024+1, names no column: the column is called by its letter (repair 21)
  const head = Array.from({ length: width }, (_, c) => k < 0 || ask1 || grid[k].cells[c]?.formula ? '' : clean(grid[k].cells[c]?.v)), rows = grid.slice(k + 1);
  return { name, head, headRow: k < 0 ? -1 : grid[k].r, headCells: k < 0 ? [] : grid[k].cells, above: grid.slice(0, Math.max(0, k)), rows, byRow: new Map(rows.map(x => [x.r, x.cells])), ...more, ask1 };
}
// the same table read again with the person's answer about its first row. The cells are the same objects, so nothing else about them changes
export function retable(tab, first) { const { name, head, headRow, headCells, above, rows, byRow, ask1, ...more } = tab, grid = [...above, ...(headRow >= 0 ? [{ r: headRow, cells: headCells }] : []), ...rows]; return table(name, grid, { ...more, first, asked: true }) }

// ---- CSV and pasted cells
const SEPS = [',', ';', '\t', '|'], SEPNAME = { ',': 'commas', ';': 'semicolons', '\t': 'tabs', '|': 'vertical bars' };
// thirteenth release: a list with one column whose numbers hold commas nobody put in quotation marks (Amount, 231.29, 1,234.50). Read as columns, 1,234.50 is two cells. The page asks. ONE stands for "no separator": a mark no text holds
export const ONE = '\x01';
// cutUp: every comma of the line stands right between two digits
const cutUp = c => c.length > 1 && c.every((x, i) => (!i || /^\p{Nd}/u.test(x)) && (i === c.length - 1 || /\p{Nd}$/u.test(x)));
function oneColumn(t) {
  if (t.includes('"') || t.includes(ONE)) return null;
  const l = t.split(/\r\n|\r|\n/).filter(x => x.trim()), cut = l.filter(x => x.includes(',')); if (!cut.length || cut.length === l.length || !cut.every(x => cutUp(x.split(',')))) return null;
  const rows = [...new Set([l[0], ...cut.slice(0, 2), ...(l[0].includes(',') ? [l.find(x => !x.includes(','))] : [])])].sort((a, b) => l.indexOf(a) - l.indexOf(b)); return { ask: [{ sep: ONE, name: 'one', rows: rows.map(x => [x]) }, { sep: ',', name: SEPNAME[','], rows: rows.map(x => x.split(',')) }], eg: cut[0].trim() };
}
// how many cells each filled line has when the text is split at d. A quoted field is kept whole; a quote that never closes is an ordinary character
function counts(t, d) {
  const out = [], m = Math.min(t.length, 4e6); let n = 1, any = false, start = true;
  for (let i = 0; i < m; i++) {
    const ch = t[i];
    if (ch === '"' && start) { let j = i + 1; for (;;) { j = t.indexOf('"', j); if (j < 0 || t[j + 1] !== '"') break; j += 2 } if (j > 0) { i = j; any = true; start = false; continue } }
    if (ch === '\n' || ch === '\r') { if (any) out.push(n); n = 1; any = false; start = true; if (ch === '\r' && t[i + 1] === '\n') i++; continue }
    if (ch === d) { n++; start = any = true; continue }
    if (ch.trim()) any = true; start = false;
  }
  if (any) out.push(n); return out;
}
// The separator is never picked by how often it occurs. It accepts only: the one the file names (sep=), the person's answer, tabs for a .tsv name,
// the one separator that gives every line the same number of columns (lines of one cell at the top are titles), the one that splits every line, or the one that occurs at all. Everything else is asked.
function pick(t) {
  const by = SEPS.map(d => { const n = t.includes(d) ? counts(t, d) : []; let k = 0; while (k < n.length && n[k] === 1) k++; const rest = n.slice(k); return { d, some: n.some(v => v > 1), all: rest.length > 0 && rest.every(v => v > 1), full: n.length > 0 && n[0] > 1 && n.every(v => v === n[0]), ok: rest.length > 0 && rest[0] > 1 && rest.every(v => v === rest[0]) } }).filter(x => x.some);
  if (!by.length) return { sep: ',' };
  // strictness, never frequency: first the separators that give every filled line the same number of columns, then those that do
  // so after title lines. Any tie inside a tier is asked, tabs too (repair 21): commas and tabs that both give every line the same columns are two readings of the file
  const full = by.filter(x => x.full), ok = by.filter(x => x.ok), all = by.filter(x => x.all);
  if (full.length) return full.length === 1 ? { sep: full[0].d } : { ask: full.map(x => x.d) };
  if (ok.length) return ok.length === 1 ? { sep: ok[0].d } : { ask: ok.map(x => x.d) };
  if (all.length === 1) return { sep: all[0].d };
  return by.length === 1 ? { sep: by[0].d } : { ask: (all.length ? all : by).map(x => x.d) };
}
export function readCsv(t, name = '', cut = false, sep0 = null) {
  if (t.charCodeAt(0) === 0xfeff) t = t.slice(1);
  if (t.includes('\0')) return { ok: false, why: 'The page couldn’t read this file as an Excel workbook or CSV.' };
  const named = /^sep=(.)(?:\r\n|\n|\r)/i.exec(t), got = named ? { sep: named[1] } : sep0 ? { sep: sep0 } : /\.(tsv|tab)$/i.test(name) ? { sep: '\t' } : pick(t), one = !named && !sep0 && got.sep === ',' ? oneColumn(t) : null;
  if (one) return { ok: true, kind: 'csv', cut, ...one, tables: [], src: { text: t, sep: null } };
  // more than one separator fits: nothing is found, counted or saved until the person has chosen. Each choice comes with the first three rows read that way
  if (got.ask) return { ok: true, kind: 'csv', cut, ask: got.ask.map(d => { const g = readCsv(t.length > 20000 ? t.slice(0, t.lastIndexOf('\n', 20000) + 1 || 20000) : t, '', false, d).tables?.[0]; return { sep: d, name: SEPNAME[d], rows: g ? [...g.above, ...(g.headRow >= 0 ? [{ cells: g.headCells }] : []), ...g.rows].slice(0, 3).map(x => Array.from(x.cells, c => c?.v ?? '')) : [] } }), tables: [], src: { text: t, sep: null } };
  const sep = got.sep, grid = [], joins = [], lit = []; let i = named ? named[0].length : 0, r = named ? 1 : 0, row = [], open = 0, stray = 0, strayV = '', strays = [], split = null, rest = false, flatTo = -1, flatAt = -1; const n = t.length;
  const stop = i => t[i] === sep || t[i] === '\n' || t[i] === '\r', line = k => t.slice(0, k).split(/\r\n|\r|\n/).length, chosen = k => cut === true || cut instanceof Set && cut.has(line(k));
  // the end of a line, and where the quote that opens at k closes
  const end = k => { const e = t.slice(k).search(/[\r\n]/); return e < 0 ? n : k + e }, shut = k => { let q = k + 1; for (;;) { q = t.indexOf('"', q); if (q < 0 || t[q + 1] !== '"') return q; q += 2 } };
  // how many cells one line holds on its own: a quote closed on the line makes one cell, a quote left open is a plain character.
  // A mark closes a cell only where the cell ends, at a separator or the end of the line. The mark that opens a later cell, as in ",MA,2214,"one, two"", never closes the first one
  // The mark that closed the note, read as rows, starts its line. It opens a cell there when the line then has a cell under every heading, as in "", green",MA,2171"; otherwise it is a plain character: ",MA,2423,",first" holds four cells, the first of them a lone quote mark
  const cellsIn = (s, plain = -1) => { let k = 0, c = 0; for (;;) { c++; if (s[k] === '"' && k !== plain) { let q = k + 1; for (;;) { q = s.indexOf('"', q); if (q < 0 || s[q + 1] !== '"') break; q += 2 } if (q >= 0 && (q + 1 === s.length || s[q + 1] === sep)) k = q + 1 } const e = s.indexOf(sep, k); if (e < 0) return c; k = e + 1 } };
  // A quoted cell may hold a line break, and a quote that closes is the file's own word for that: the cell stays whole, as Excel and every CSV reader keep it.
  // Text right after the closing mark, which no CSV allows, makes the lines rows again. A closing mark right after a number may be an inch mark, and one at the start of a line may open that line's own cell: when each line holds a cell under every heading on its own,
  // the person may choose to read them as rows (cut), note by note, and only then are they rows. Each note is known by the line it starts on: no two notes start on one line, and the line stays the same when the text is read in another alphabet, where a count of characters would not.
  // Inside a note read as rows, each line is read on its own, as rows() counts them: a quote mark that doesn't close its cell on its own line is a plain character, so it can't swallow the rows below.
  const plainAt = j => { const W = grid[0]?.cells.length || 0, a = Math.max(t.lastIndexOf('\n', j - 1), t.lastIndexOf('\r', j - 1)) + 1, s = t.slice(a, end(j)); return cellsIn(s) !== W && cellsIn(s, j - a) === W ? j : -1 };
  const rows = (from, j) => { const W = grid[0]?.cells.length || 0, a = Math.max(t.lastIndexOf('\n', from - 1), t.lastIndexOf('\r', from - 1)) + 1, e = t.slice(j).search(/[\r\n]/), part = t.slice(a, e < 0 ? n : j + e).split(/\r\n|\r|\n/), at = plainAt(j), b = Math.max(t.lastIndexOf('\n', j - 1), t.lastIndexOf('\r', j - 1)) + 1; return W > 1 && part.length > 1 && part.every((x, k) => cellsIn(x, k === part.length - 1 && at >= 0 ? at - b : -1) === W) };
  while (i < n) {
    let from = i, v;
    if (t[i] === '"' && i !== flatAt && !(i < flatTo && !(shut(i) >= 0 && shut(i) < end(i) && (shut(i) + 1 >= n || stop(shut(i) + 1))))) { let j = i + 1; for (;;) { j = t.indexOf('"', j); if (j < 0) { j = n; open = t.slice(0, i).split(/\r\n|\r|\n/).length; if (/[\r\n]\s*\S/.test(t.slice(i))) rest = true; break } if (t[j + 1] === '"') { j += 2; continue } break } v = t.slice(i + 1, j).replace(/""/g, '"'); const at = j; i = Math.min(n, j + 1); while (i < n && !stop(i)) i++; const after = /\S/.test(t.slice(j + 1, i)), broke = /[\r\n]/.test(t.slice(from, j)), inch = /[\d\r\n]/.test(t[j - 1]), rowsToo = broke && !after && inch && rows(from, j), apart = broke && (after || rowsToo && chosen(from)); if (apart) { i = from; while (i < n && !stop(i)) i++; v = t.slice(from, i); if (!split) split = [line(from), line(at), !after]; if (!after) { flatTo = end(at); flatAt = plainAt(at); joins.push([line(from), line(at), true, /\d/.test(t[j - 1]), from, true, flatAt >= 0]) } } else if (after) { const w = t.slice(from, i).trimEnd(); v = /^"[^]*"$/.test(w) ? w.slice(1, -1).replace(/""/g, '"') : w; strays.push([line(from), v]); if (!stray) { stray = line(from); strayV = v } } else if (broke && inch) joins.push([line(from), line(at), rowsToo, /\d/.test(t[j - 1]), from, false, plainAt(at) >= 0]) }
    // the last element says whether the quote mark on the note's last line stays in the text when the lines are read as rows (true) or opens the first cell on that line (false)
    // text after the closing quote means a quote inside the cell, as in "5" pipe". Nothing is dropped, and the line is named.
    // When that closing quote is on a later line, the quote that opened the cell was never closed: the cell ends with its own line
    else { while (i < n && !stop(i)) i++; v = t.slice(from, i); const q = v.search(/^\s+"/) < 0 || from < flatTo ? -1 : v.indexOf('"'); if (q >= 0 && !open && t.indexOf('"', from + q + 1) < 0) open = t.slice(0, from).split(/\r\n|\r|\n/).length; else if ((v.match(/"/g) || []).length % 2) { strays.push([line(from), v.trim()]); if (!stray) { stray = line(from); strayV = v.trim() } } } // an odd quote inside a cell that doesn't start with one: an inch mark, or a quote that was meant to wrap the cell. A pair, as in 16" by 32", reads the same in Excel and here
    // a cell of a note read as rows that holds a quote mark is written again with its marks doubled, so a CSV reader keeps the rows too
    if (v) { const raw = v; if (sep === ';' && /^-?\d,\d+E[+-]\d+$/.test(v.trim())) v = v.replace(',', '.'); const flat = from < flatTo && v.includes('"'), q = !flat && t[from] === '"' && !/\S/.test(t.slice(from, i).match(/"([^"]*)$/)?.[1] ?? 'x') ? 1 : 0, x = raw === v ? { v, a: from, z: i, q } : { v, raw, a: from, z: i, q }; if (flat) lit.push(x); row[row.length] = x } else row.length++;
    // a file that ends on a separator ends with an empty cell, and its row is kept
    if (t[i] === sep) { i++; if (i >= n) { row.length++; grid.push({ r, cells: row }); row = [] } } else { if (t[i] === '\r' && t[i + 1] === '\n') i++; i++; if (row.some(x => x)) grid.push({ r, cells: row }); r++; row = [] }
  }
  const joined = joins.find(x => !x[5])?.slice(0, 4) ?? null; // the first note kept whole: its lines, whether rows are offered, whether it closes after a number
  if (sep === ONE) for (const g of grid) for (const x of g.cells) if (x?.v.includes(',') && !lit.includes(x)) lit.push(x);
  return grid.length ? { ok: true, kind: 'csv', cut, open, stray, strayV, strays, split, joined, joins, rest, tables: [table(name, grid, { sep })], src: { text: t, sep, lit } } : { ok: false, why: 'The page found no filled cells in this file.' };
}
// A file that isn't UTF-8 doesn't say which alphabet it uses. One byte is one letter in windows-1252, so nothing is lost while the person decides.
const WEST = Array.from({ length: 256 }, (_, i) => i < 128 ? String.fromCharCode(i) : new TextDecoder('windows-1252').decode(new Uint8Array([i]))), byteOf = new Map(WEST.map((c, i) => [c, i]));
const toBytes = s => { const b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) { const k = byteOf.get(s[i]); if (k === undefined) return null; b[i] = k } return b };
export const ALPHABETS = ['windows-1250', 'windows-1251', 'windows-1253', 'windows-1254', 'shift_jis', 'gb18030', 'euc-kr'];
export function previews(src) { // a few words that each alphabet reads differently
  const seen = new Set(), words = [], long = 40;
  for (const [t] of src.text.matchAll(new RegExp(`[^ \\t\\r\\n",;${src.sep === '|' ? '|' : ''}]+`, 'g'))) {
    const k = t.search(/[^\x00-\x7f]/); if (k < 0) continue; const from = k > 12 ? k : 0, w = t.slice(from, from + long); let fresh = false;
    for (const c of w) if (c > '\x7f' && !seen.has(c)) { seen.add(c); fresh = true } if (fresh) words.push([w, from + long < t.length]); if (seen.size > 127) break;
  }
  const read = (k, [w, cut]) => { try { const s = new TextDecoder(k, { fatal: true }).decode(toBytes(w), { stream: cut }); return /[\x80-\x9f\ufffd\ue000-\uf8ff]/.test(s) ? null : s } catch { return null } };
  const all = [['', words.map(x => x[0])], ...ALPHABETS.map(k => [k, words.map(w => read(k, w))]).filter(x => x[1].filter(s => s === null).length * 10 <= words.length)], eg = [], say = (x, more = []) => [...eg, ...more].map(i => x[1][i] ?? '?').join(', '), kinds = (...i) => new Set(all.map(x => say(x, i))).size;
  const rich = words.map((w, i) => [i, w[0].replace(/[\x00-\x7f]/g, '').length]).sort((a, b) => b[1] - a[1]).map(x => x[0]);
  while (eg.length < 5 && rich.length) { const best = rich.reduce((a, i) => { const n = kinds(i); return n > a[1] ? [i, n] : a }, [-1, eg.length ? kinds() : 0]); if (best[0] < 0) break; eg.push(best[0]) }
  const now = say(all[0]), had = new Set([now]), list = []; for (const x of all.slice(1)) { const s = say(x); if (!had.has(s)) { had.add(s); list.push([x[0], s]) } }
  return { now, list };
}
export function decode(b) {
  const kind = b[0] === 0xff && b[1] === 0xfe ? 'utf-16le' : b[0] === 0xfe && b[1] === 0xff ? 'utf-16be' : 'utf-8';
  try { return new TextDecoder(kind, { fatal: true }).decode(b) } catch { return null }
}
export function saveCsv(src, changes) { // changes: Map "r,c" -> { cell, to }. Every other character stays as it was, except the quote marks of a note read as rows
  const list = [...changes.values()].map(({ cell, to }) => [cell.a, cell.z, /["\r\n]/.test(to) || to.includes(src.sep === ONE ? ',' : src.sep) || src.text[cell.a] === '"' ? `"${to.replace(/"/g, '""')}"` : to]), mine = new Set(list.map(x => x[0]));
  for (const x of src.lit || []) if (!mine.has(x.a)) list.push([x.a, x.z, `"${x.v.replace(/"/g, '""')}"`]); list.sort((a, b) => a[0] - b[0]); let o = 0; const s = [];
  for (const [a, b, v] of list) { s.push(src.text.slice(o, a), v); o = b }
  s.push(src.text.slice(o)); const all = s.join(''), same = src.guess && toBytes(all); if (same) return same; // an alphabet nobody confirmed: the bytes stay as they were
  return new TextEncoder().encode((/[^\x00-\x7f]/.test(all) ? '\ufeff' : '') + all);
}

// ---- a workbook
// The day a date number stands for, as Excel shows it (repair 36): the time of day never moves it to the next day, and Excel counts a February 29, 1900 that never was (day 60), so days 1 to 59 lie one later.
// Only a whole day from 1 to 2958465 can be a size that Excel turned into a date. A cell with a time in it, day 0, day 60 and a number Excel shows as ##### are left out of the search.
// A number below 0 shows as ##### in both date systems, also where adding the 1462 days of the 1904 system would make it a day (repair 37).
const day = (v, shift) => { const n = v + shift, w = Math.floor(n), d = new Date(Date.UTC(1899, 11, 30) + (w < 60 ? w + 1 : w) * 864e5), at = w === 60 ? [29, 1, 1900] : w === 0 ? [0, 0, 1900] : [d.getUTCDate(), d.getUTCMonth(), d.getUTCFullYear()]; return { at, skip: v < 0 || w !== n || w < 1 || w === 60 || w > 2958465 } };
// a number format that shows the day, the month and the year: Excel's own m/d/yyyy (14), d-mmm-yy (15), m/d/yyyy h:mm (22), or a format of the workbook with all three
const fullDate = fmt => !!fmt && fmt.day && (fmt.code === undefined ? [14, 15, 22].includes(+fmt.id) : (s => /y/i.test(s) && /m/i.test(s))(fmt.code.replace(/"[^"]*"|\\.|\[[^\]]*\]|_./g, '').split(';')[0]));
function shown(x, fmt, code, shift) { // what the cell shows, as far as this page needs it
  const id = +(fmt?.id || 0), c = (code || '').toLowerCase().replace(/\\|"|\[[^\]]*\]|;@?$/g, '');
  if (x.k === 's') return { v: x.v };
  if (x.k === 'e') return { v: String(x.v) };
  if (x.k === 'b') return { v: +x.v ? 'TRUE' : 'FALSE', skip: true };
  if (x.k === 'd' || typeof x.v !== 'number' || !isFinite(x.v)) return { v: String(x.v), skip: true };
  if (id === 16 || c === 'd-mmm') { const { at: [d, m], skip } = day(x.v, shift); return { v: MON[m] && x.v >= 0 ? `${d}-${MON[m]}` : String(x.v), ...(skip ? { skip } : {}) } }
  if (id === 17 || c === 'mmm-yy') { const { at: [, m, y], skip } = day(x.v, shift); return { v: MON[m] && x.v >= 0 ? `${MON[m]}-${String(y).slice(2)}` : String(x.v), ...(skip ? { skip } : {}) } }
  if (id === 11 || c === '0.00e+00') return { v: x.v.toExponential(2).replace(/e([+-])(\d)$/, 'e$10$2').toUpperCase() };
  if (!Number.isInteger(x.v)) return { v: String(x.v), skip: !!code || id > 2 && id !== 49 };
  const digits = BigInt(x.v).toString(), v = digits.replace('-', '').length > 15 ? (+x.v.toPrecision(15) === x.v ? (s => { const [m, e] = s.split('e'), d = m.replace('.', ''); return d.padEnd(+e + (d[0] === '-' ? 2 : 1), '0') })(x.v.toExponential(14)) : digits) : digits;
  if (/^0{2,}$/.test(c)) return { v: v.padStart(c.length, '0'), skip: true }; // Excel already shows the zeros
  return { v, whole: id === 0 && !code && v.length > 11 && x.v > 0, skip: !(id === 0 && !code || id === 1 || id === 49 || c === '0' || c === 'general') };
}
const REFUSED = 'The page couldn’t read every part of this workbook, so it stopped. Nothing was changed. If Excel opens the file, save it again as .xlsx there and open that copy here.';
// A workbook is read by the one XML reader in book.js. It accepts only parts that reader understands completely; anything else ends here, with the whole file refused and nothing changed.
export function readBook(b) {
  if ([0xd0, 0xcf, 0x11, 0xe0].every((x, i) => b[i] === x)) return { ok: false, why: 'This may be an older Excel file or a password-protected workbook. If you can open it in Excel, save a separate .xlsx copy without a password. Open that copy here.' };
  const zip = unzip(b); if (!zip) return { ok: false, why: 'The page couldn’t read this file as an Excel workbook or CSV.' };
  try { return book(zip) } catch (e) { if (/^xml: /.test(e?.message || '')) return { ok: false, why: REFUSED, detail: e.message }; throw e }
}
function book(zip) {
  const no = { ok: false, why: 'The page couldn’t read this file as an Excel workbook. If it came from Numbers or LibreOffice, export it as .xlsx. If it is an .xlsb workbook, save it as .xlsx in Excel.' };
  // a package without its list of parts can't be copied into one Excel opens (repair 21): stop, as for any part the page can't read
  if (!zip.has('[Content_Types].xml')) throw new Error('xml: the workbook has no list of its parts');
  const root = [...rels(zip, '').values()].find(x => x.type === 'officeDocument'), main = root ? root.path : 'xl/workbook.xml'; if (!zip.has(main)) return no;
  const wb = zip.tree(main); if (wb.n !== 'workbook') return no;
  const rel = rels(zip, main), find = t => [...rel.values()].find(x => x.type === t)?.path, css = find('styles'), st = styles(zip, css), whole = (() => { if (!css || !zip.has(css) || !kid(zip.tree(css), 'cellXfs')) throw new Error('xml: the workbook has no list of cell styles, and a copy cannot be written without one') })(), own = st.codes, sst = find('sharedStrings'), strings = [];
  if (sst && zip.has(sst)) parse(zip.text(sst), x => { if (x.d === 2 && x.n === 'si') { strings.push(textOf(x)); return true } });
  const pr = kid(wb, 'workbookPr'), shift = pr && /^(1|true)$/.test(pr.a.date1904 || '') ? 1462 : 0, tables = [], sheets = kids(kid(wb, 'sheets'), 'sheet'), read = new Map(), tied = ties(zip, main.toLowerCase()), listed2 = []; let sums = false;
  for (const m of sheets) {
    // every tab the workbook lists has to be there (repair 21): a copy of a workbook with a tab missing would still be missing it
    const to = rel.get(link(m)); if (!to || !zip.has(to.path)) throw new Error('xml: a tab the workbook lists is missing: ' + (m.a.name || '')); if (to.type !== 'worksheet') continue;
    const path = to.path.toLowerCase(), s = readSheet(zip.text(to.path), strings, st), rows = new Map(); read.set(path, s); listed2.push({ name: m.a.name || '', path: to.path, cells: s.cells });
    for (const x of s.cells.values()) {
      // a cell with a formula is never a candidate for a finding, a repair, a count or a sentence: it is read only so the rows around it keep their shape
      if (x.f !== null) { sums = true; if (x.v === null) continue }
      const v = shown(x, x.fmt, own.get(x.fmt?.id), shift); if (x.f !== null) v.skip = v.formula = true;
      // fourth release: a number that Excel shows as a full date (day, month and year) also carries the day it stands for, so the search for swapped days and months can read it. Nothing else about the cell changes: its text and its skip stay as they were
      else if (x.k === 'n' && typeof x.v === 'number' && isFinite(x.v) && fullDate(x.fmt)) { const n = x.v + shift; if (x.v >= 0 && n >= 367 && n < 2958466) v.when = { at: day(Math.floor(x.v), shift).at, part: n - Math.floor(n), shift } }
      // fifth release: a number shown as a plain number (General, or digits with separators and decimals, and no date, percent, currency or text in its format) is marked, so the search for dates that lost their format reads no other kind of cell
      if (x.f === null && x.k === 'n' && typeof x.v === 'number' && isFinite(x.v) && !x.fmt?.day && (x.fmt?.code === undefined ? [0, 1, 2, 3, 4].includes(+(x.fmt?.id || 0)) : /^[#0,.?]+$/.test(x.fmt.code))) v.plain = true;
      if (!rows.has(x.r)) rows.set(x.r, []); rows.get(x.r)[x.c] = { ...v, st: x.st, number: x.k === 'n' };
    }
    const grid = [...rows].sort((a, b) => a[0] - b[0]).map(([r, cells]) => ({ r, cells })); if (!grid.length) continue;
    const tab = table(m.a.name || '', grid, { path, shift, many: true, lists: listed(zip, to.path), tied, hidden: /^(hidden|veryHidden)$/.test(m.a.state || '') }); tables.push(tab);
    for (const x of tab.lists) if (x.r !== tab.headRow) for (let c = x.c; c <= x.z; c++) { const y = tab.byRow.get(x.r)?.[c]; if (y) y.skip = true } // the headings of another Excel table further down stay as they are
  }
  // what the package says it is, whatever the file was called: the copy's name follows it
  const type = zip.has('[Content_Types].xml') ? kids(zip.tree('[Content_Types].xml'), 'Override').find(o => (o.a.PartName || '').toLowerCase() === '/' + main.toLowerCase())?.a.ContentType || '' : '';
  const ext = /template/i.test(type) ? (/macroEnabled/i.test(type) ? 'xltm' : 'xltx') : /macroEnabled/i.test(type) ? 'xlsm' : 'xlsx';
  // every cell a formula reads stays as it is: it is marked held, and the page names it without changing it (repair 21)
  const reads = reach(zip, main, listed2), blind = reads(' ', -1, -1); for (const t of tables) { t.blind = blind; for (const x of [...t.above, ...(t.headRow >= 0 ? [{ r: t.headRow, cells: t.headCells }] : []), ...t.rows]) x.cells.forEach((y, c) => { if (y && reads(t.name, x.r, c)) y.held = true }) }
  // tabs: every tab workbook.xml lists, the empty ones, the hidden ones and the chart tabs too
  return tables.length ? { ok: true, kind: 'book', tables, tabs: sheets.length, ext, sums, signed: [...zip.parts.keys()].some(k => k.startsWith('_xmlsignatures/')), src: { zip, main: main.toLowerCase(), css: css?.toLowerCase(), st, tables, strings, read } } : { ok: false, why: 'The page couldn’t find any cell values it could read in this workbook.' };
}
// Does anything in the workbook use this text: a formula, a defined name, a validation, a filter, a conditional format, a chart, a pivot table, a slicer or a query?
// Such a cell or heading is left as it is, because the page never rewrites a formula. Read once, when first asked; a part that can't be read ties everything.
const FORMULAS = new Set(['f', 'formula', 'formula1', 'formula2', 'calculatedColumnFormula', 'totalsRowFormula', 'definedName']), FILTERS = new Set(['filter', 'customFilter', 'cfRule']);
function ties(zip, main) {
  let all = null, bits = [];
  const load = () => {
    const list = [];
    try {
      for (const k of zip.parts.keys()) {
        const far = /^xl\/(pivotcache|pivottables|slicercaches|querytables)\//.test(k) && k.endsWith('.xml'), near = k === main || /^xl\/(worksheets|tables|charts|chartsheets)\/[^/]+\.xml$/.test(k); if (!far && !near) continue;
        const t = zip.text(k); if (t === null) continue;
        parse(t, x => {
          const own = () => x.kids.filter(s => typeof s === 'string').join('');
          if (far) { list.push(...Object.values(x.a), own()) } else if (FORMULAS.has(x.l)) list.push(own()); else if (FILTERS.has(x.l)) list.push(x.a.val || '', x.a.text || '');
          return x.d > 1;
        });
      }
      all = list.filter(Boolean).join('\n');
      // every run of letters and digits with a letter outside ASCII that a formula, filter or list names: a wildcard such as "JosÃ©*" reaches each cell that holds the run
      bits = [...new Set(all.match(/[\p{L}\p{N}]*[^\x00-\x7f][\p{L}\p{N}\u0080-\uffff]*/gu) || [])];
    } catch { all = true }
  };
  // yes or no (repair 39): which part uses a text, and whether it is this very text, can't be told in every case, so the page says only that something may use it
  return (v, inTable) => { if (all === null) load(); if (all === true) return true; const s = String(v ?? '').trim(); return !!s && (all.includes(s) || bits.some(b => s.includes(b))) || !!inTable && all.includes('[') };
}
// Text written into a part. Excel reads _x0041_ as the letter A, so an underscore that would start such an escape is itself escaped, and a control character is written as one
const hex4 = c => c.charCodeAt(0).toString(16).toUpperCase().padStart(4, '0');
const xstr = s => String(s).replace(/_(?=x[0-9a-fA-F]{4}_)/g, '_x005F_').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g, c => `_x${hex4(c)}_`);
// a carriage return is written as &#13;, so a reader of the XML keeps it rather than turning it into a line break
const xml = s => xstr(s).replace(/[&<>"\r]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', '\r': '&#13;' })[c]);
function listed(zip, path) { // the Excel tables of one sheet that show a heading row
  return [...rels(zip, path).values()].filter(t => t.type === 'table' && zip.has(t.path)).flatMap(t => { const top = zip.tree(t.path), m = top.n === 'table' && /^([A-Z]+)(\d+):([A-Z]+)\d+$/i.exec(top.a.ref || ''); return m && top.a.headerRowCount !== '0' ? [{ p: t.path.toLowerCase(), name: top.a.displayName || top.a.name || '', r: +m[2] - 1, c: colNo(m[1]), z: colNo(m[3]) }] : [] });
}
const inline = (v, q = '') => `<${q}is><${q}t xml:space="preserve">${xml(v)}</${q}t></${q}is>`;
// Every part of the copy that differs from the file, as text. The page reads the cells back from these parts before it names the text cells, and Save zips the same parts.
// It accepts only a change to a cell that has no formula. The cell is replaced at the exact place the reader found it; every other byte of the sheet, each formula with its attributes and its stored result, stays as it is.
function bookParts(src, byTable) { // each repaired cell becomes text, so Excel leaves it alone from now on
  const { zip, st } = src, changed = new Map(), extra = new Map(); if (!src.css || !zip.has(src.css)) throw new Error('styles');
  const css = zip.text(src.css), cx = kid(zip.tree(src.css), 'cellXfs'), list = kids(cx, 'xf'); if (!cx || list.length !== st.length) throw new Error('styles');
  const pre = x => x.raw.includes(':') ? x.raw.slice(0, x.raw.indexOf(':') + 1) : ''; let count = list.length, added = '', dates = false;
  const asText = s => { // the same style, shown as text
    if (extra.has(s)) return extra.get(s); const x = list[s] ?? list[0];
    added += x ? retag(x, { numFmtId: '49', applyNumberFormat: '1' }) + (x.empty ? '' : css.slice(x.o, x.e)) : `<${pre(cx)}xf numFmtId="49" applyNumberFormat="1"/>`;
    extra.set(s, count); return count++;
  };
  // a text entry that becomes a date keeps its own look (a fill somebody gave the row, a border) and takes only the way the dates beside it are shown
  const dated = new Map(), asDate = (s, like) => { if (!s || !list[s] || s === like) return like; const k = `${s},${like}`; if (dated.has(k)) return dated.get(k); const x = list[s]; added += retag(x, { numFmtId: st[like].id, applyNumberFormat: '1' }, ['quotePrefix']) + (x.empty ? '' : css.slice(x.o, x.e)); dated.set(k, count); return count++ };
  // fifth release: a number that is a date takes one of Excel's own date formats (14: the short date of the reader's region; 22: date and time) and keeps everything else of its look
  const shownAs = (s, id) => { const k = `${s},f${id}`; if (dated.has(k)) return dated.get(k); const x = list[s] ?? list[0]; added += x ? retag(x, { numFmtId: String(id), applyNumberFormat: '1' }, ['quotePrefix']) + (x.empty ? '' : css.slice(x.o, x.e)) : `<${pre(cx)}xf numFmtId="${id}" applyNumberFormat="1"/>`; dated.set(k, count); return count++ };
  for (const [tab, changes] of byTable) {
    if (!changes.size) continue; const text = zip.text(tab.path), edits = []; let sheet = src.read?.get(tab.path); if (!sheet) (src.read ||= new Map()).set(tab.path, sheet = readSheet(text, src.strings, st));
    for (const x of changes.values()) {
      const y = sheet.cells.get(key(x.r, x.c)); if (!y || y.f !== null) throw new Error('cells'); // a formula is never touched
      const g = tagOf(text, y.s0), q = pre(g);
      // fourth release: a date goes back as a date, never as text. A date cell keeps its own format and only its number changes; a text date takes the format of the dates beside it and loses its text type
      if (x.num !== undefined) { if (typeof x.num !== 'number' || !isFinite(x.num) || x.num < 0 || x.st !== undefined && !list[x.st] || x.fmt !== undefined && x.fmt !== 14 && x.fmt !== 22) throw new Error('cells'); if (x.fmt === undefined) dates = true; edits.push([y.s0, y.s1, retag({ ...g, empty: false }, x.st !== undefined ? { s: String(asDate(x.cell.st || 0, x.st)) } : x.fmt !== undefined ? { s: String(shownAs(x.cell.st || 0, x.fmt)) } : {}, ['t', 'cm', 'vm']) + `<${q}v>${x.num}</${q}v></${g.raw}>`]); continue }
      edits.push([y.s0, y.s1, retag({ ...g, empty: false }, { s: String(asText(x.cell.st || 0)), t: 'inlineStr' }, ['cm', 'vm']) + inline(x.to, q) + `</${g.raw}>`]);
    }
    changed.set(tab.path, splice(text, edits));
  }
  // an Excel table keeps its headings a second time. A heading that any formula could call by name is never offered (damage.js), so only the table's own copy of the name changes
  const renamed = new Map();
  for (const [tab, changes] of byTable) for (const t of tab.lists || []) for (const x of changes.values()) if (x.r === t.r && x.c >= t.c && x.c <= t.z) {
    const col = kids(kid(zip.tree(t.p), 'tableColumns'), 'tableColumn')[x.c - t.c]; if (!col) throw new Error('cells');
    if (!renamed.has(t.p)) renamed.set(t.p, []); renamed.get(t.p).push([col.s, col.empty ? col.e : col.o, retag(col, { name: xstr(x.to).replace(/\r/g, '_x000D_').replace(/\n/g, '_x000A_') })]);
  }
  for (const [p, edits] of renamed) changed.set(p, splice(zip.text(p), edits));
  if (!changed.size) return changed;
  if (added) changed.set(src.css, css.slice(0, cx.s) + retag({ ...cx, empty: false }, { count: String(count) }) + (cx.empty ? added + `</${cx.raw}>` + css.slice(cx.e) : css.slice(cx.o, cx.c) + added + css.slice(cx.c)));
  // formulas are worked out again when the copy is opened: a setting of the workbook, no formula is rewritten
  const calc = kid(zip.tree(src.main), 'calcPr'); if (calc) changed.set(src.main, splice(zip.text(src.main), [[calc.s, calc.empty ? calc.e : calc.o, retag(calc, { fullCalcOnLoad: '1' })]]));
  // fourth release: a changed date may be read by a formula, and a workbook without that setting would show the old result until somebody asks for a full recalculation. The setting is added at its place in the workbook's order of parts
  else if (dates) { const wb = zip.tree(src.main), last = ['definedNames', 'externalReferences', 'functionGroups', 'sheets'].map(n => kid(wb, n)).find(Boolean); if (!last) throw new Error('cells'); changed.set(src.main, splice(zip.text(src.main), [[last.e, last.e, `<${pre(wb)}calcPr fullCalcOnLoad="1"/>`]])) }
  return changed;
}
// The copy is read back before it is handed over (repair 21). Every part the page didn't change has to come back byte for byte, every part it changed has to read as XML,
// and every cell of a changed sheet has to read as it did, except the repaired cells, which have to read as the new text and nothing else. Any difference: nothing is saved
export async function saveBook(src, byTable) { const changed = bookParts(src, byTable), bytes = await rezip(src.zip, changed); proof(src, byTable, changed, bytes); return bytes }
const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
export function proof(src, byTable, changed, bytes) {
  const z = unzip(bytes), bad = () => { throw new Error('proof') }; if (!z) bad();
  let kept = 0; for (const [k, x] of src.zip.parts) { if (changed.get(k) === null) continue; kept++; const y = z.parts.get(k); if (!y) bad(); if (changed.has(k)) { if (z.text(k) !== changed.get(k)) bad(); parse(z.text(k)) } else if (y.crc !== x.crc || y.method !== x.method || !same(y.body, x.body)) bad() }
  if (z.parts.size !== kept) bad();
  const st = styles(z, src.css);
  for (const [tab, changes] of byTable) {
    if (!changes.size) continue; const old = readSheet(src.zip.text(tab.path), src.strings, src.st), now = readSheet(z.text(tab.path), src.strings, st), want = new Map();
    for (const x of changes.values()) want.set(key(x.r, x.c), x);
    if (old.cells.size !== now.cells.size) bad();
    for (const [k, a] of old.cells) { const b = now.cells.get(k); if (!b || b.f !== a.f) bad(); const w = want.get(k); if (w ? (w.num !== undefined ? b.k !== 'n' || b.v !== w.num || (w.fmt !== undefined ? !st[b.st] || +st[b.st].id !== w.fmt : w.st === undefined ? b.st !== a.st : !st[b.st] || st[b.st].id !== src.st[w.st].id || st[b.st].code !== src.st[w.st].code) : b.k !== 's' || b.v !== String(w.to)) : b.k !== a.k || b.v !== a.v || b.st !== a.st) bad() }
  }
}

// ---- a new workbook from a CSV: amounts stay numbers, dates stay dates, codes are text
const real = (y, m, d) => { const t = new Date(Date.UTC(y, m - 1, d)); return y >= 1901 && t.getUTCMonth() === m - 1 && t.getUTCDate() === d ? Math.round((t - Date.UTC(1899, 11, 30)) / 864e5) : null };
function number(v, code) { // the number and the style that shows it as it was written. Null where Excel would lose a digit
  // .82, -.25 and $.50 are amounts like 0.82, -0.25 and $0.50: a number may start at its decimal point, with or without a sign
  v = v.replace(/^(-?\$?)\.(?=\d)/, '$10.'); let m; if (v.replace(/\D/g, '').length > 15) return null;
  if (/^-?(0|[1-9]\d{0,10})(\.\d{1,10})?$/.test(v)) return [+v, /\.\d\d$/.test(v) ? 2 : 0];
  if (/^-?[1-9]\d{11,14}$/.test(v)) return code ? null : [+v, 9];
  // $0.125 keeps its third digit and $.50 is fifty cents; 1,234.567 without a dollar sign stays as written
  if (m = /^(-?)(\$?)([1-9]\d{0,2}(?:,\d{3})*|0|[1-9]\d*)?(\.\d+)?$/.exec(v)) { const d = (m[4] || '.').length - 1; if (!m[3] && !(m[2] && d) || !m[2] && d > 2) return null; return [+(m[1] + (m[3] || '0').replace(/,/g, '') + (m[4] || '')), m[2] ? (d > 2 ? 10 : d === 2 ? 6 : d ? 11 : 7) : d === 2 ? 3 : d ? 12 : 4] } return null; // $4.5 and 1,234.5 keep their one decimal place: the copy never adds a digit of its own
}
// An amount by the cell itself, whatever the heading says and whether or not the copy can store it as a number: digits with a currency symbol or code before or after them,
// with spaces, a sign, brackets or any dash, and thousands marked by a comma, a space, an apostrophe or a dot. One such cell is enough for the column to count as amounts
const CUR = '(?:[$€£¥₹₩₽₺₪₫₴₦₱฿]|(?:USD|EUR|GBP|JPY|CAD|AUD|CHF|CNY|SEK|NOK|DKK|PLN|CZK|HUF|INR|BRL|MXN|ZAR|NZD|SGD|HKD|KRW|AED|SAR|ILS|THB|IDR|VND|PHP|MYR|TWD|RON|BGN|ISK|EGP|NGN|KES|CLP|COP|ARS|UAH|RUB)(?![A-Za-z]))', DASH = '[+\\-\u2212\u2013\u2014]', BODY = "(?:\\d{1,3}(?:[ ,.'’\u00a0\u202f]\\d{3})+|\\d+)(?:[.,]\\d+)?|[.,]\\d+";
const NUMLIKE = new RegExp(`^\\s*\\(?\\s*${DASH}?\\s*(?:${CUR})?\\s*${DASH}?\\s*\\(?\\s*(?:${BODY})\\s*\\)?\\s*${DASH}?\\s*(?:${CUR})?\\s*${DASH}?\\s*\\)?\\s*$`, 'i'), MARK = new RegExp(CUR, 'i'), SAME = { $: 'USD', '€': 'EUR', '£': 'GBP', '¥': 'JPY' };
const currency = v => { const m = MARK.exec(v); return m ? SAME[m[0]] || m[0].toUpperCase() : null };
const AMT = '(?:\\d{1,3}(?:[ \\u00a0\\u202f]\\d{3})+(?:\\.\\d+)?|\\d[\\d,]*(?:\\.\\d+)?|\\.\\d+)', CASH = new RegExp(`^\\(?\\s*[+-]?\\s*[$€£]\\s*[+-]?\\s*\\(?\\s*${AMT}\\s*\\)?$|^[$€£]\\s*${AMT}\\s*-$`), BARE = new RegExp(`^[+-]?${AMT}$|^\\(${AMT}\\)$|^${AMT}-$`), cash = s => CASH.test(s), bare = s => BARE.test(s);
const norm = v => (cash(v) || bare(v) ? v.replace(/\s*[€£]\s*/, '').replace(/(\d)[ \u00a0\u202f](?=\d{3}(?!\d))/g, '$1') : v).replace(/\s*([$()+-])\s*/g, '$1').replace(/^([^-]*\d)-$/, '-$1').replace(/^\((.*)\)$/, '-$1').replace(/^\$\((.*)\)$/, '-$$$1').replace(/^\$([+-])/, '$1$').replace(/^\+/, '').replace(/^(-?\$?)0+(?=\d)/, '$1');
// how the copy stores each column, decided from the values it will hold
// fourth release: the same date with its day and month the other way round, as 4/3/2026 for 3/4/2026
const turned = (a, b) => { const p = String(a).split('/'), q = String(b).split('/'); return p.length === 3 && q.length === 3 && p[0] === q[1] && p[1] === q[0] && p[2] === q[2] };
function layout(tab, changes) {
  const iso = s => /^\d{4}-\d\d-\d\d$/.test(s) && real(...s.split('-').map(Number)) !== null, us = s => /^\d{1,2}\/\d{1,2}\/\d{4}$/.test(s) && real(+s.split('/')[2], +s.split('/')[0], +s.split('/')[1]) !== null;
  // 03/04/2026 that Excel wrote as 3/4/2026 is the same day. It goes into the copy as a date, not as text.
  // A code stays exactly as written: "BX " and "BX" are two items, so are "1,234" and 1234, and 2026-08-21 is a code, not a day
  // a column of phone numbers is never read as amounts by its heading. Where one of its numbers starts with a 0 or a plus sign, repaired or as it came, as 07911123456 or +15551234567, the whole column is text: as a number Excel would drop the sign again, also from a Mobile column nobody asked about
  const tel = tab.head.map(h => phones(h)), first = (x, c) => String(changes.get(`${x.r},${c}`)?.to ?? x.cells[c]?.raw ?? x.cells[c]?.v ?? '').trim(), front = new Set([...tab.head.keys()].filter(c => tel[c] && tab.rows.some(x => /^\(?[0+]\d/.test(first(x, c))) && !tab.rows.some(x => /[$€£]/.test(first(x, c)))));
  const code = tab.head.map((h, c) => codes(h) || bars(h) || front.has(c)), byHead = tab.head.map(h => codes(h) || bars(h)), raw = (x, c) => x.cells[c]?.raw ?? x.cells[c]?.v, was = (x, c) => raw(x, c)?.trim(), days = tab.head.map((_, c) => { if (code[c]) return false; const v = tab.rows.filter(x => /\d/.test(was(x, c) || '')), to = x => changes.get(`${x.r},${c}`)?.to; return v.length && v.every(x => us(was(x, c)) && (to(x) === undefined || saved(to(x)) === was(x, c) || turned(to(x), was(x, c)))) && v.some(x => +was(x, c).split('/')[1] > 12 || iso(to(x) || '')) });
  // a column where more than half the values have a dollar sign, and the rest are plain numbers or plain numbers in brackets, as (.75), holds amounts, whatever its heading says: Subtotal, Discount, Tax, Dock East. A sign may stand apart from the digits, as in $ - 8.20: lead() below closes the same spaces
  // An amount may also be written with spaces between its thousands, as 1 234.56, or with its minus sign at the end, as 4.25-
  const paid = tab.head.map((h, c) => !code[c] && (v => v.length > 0 && v.every(s => cash(s) || bare(s)) && v.filter(cash).length * 2 > v.length)(tab.rows.map(x => was(x, c)).filter(s => s && /\d/.test(s))));
  const amt = tab.head.map((h, c) => !code[c] && (!tel[c] && amounts(h) || money(h) || paid[c]));
  // under a heading that names money, or in a column that is amounts by its values, each value that reads as an amount is stored as one even when most of the column does not: 4.10 and 8.00 beside 5,5 and "  7.25 " under Total stay numbers, and the page names the two that stay text
  const sure = tab.head.map((h, c) => !code[c] && (money(h) || paid[c]));
  // a quoted cell keeps its text exactly, spaces and line breaks too, as "  bin five", "  729  " and "  #21!  " do in the CSV. A code keeps its spaces quoted or not
  // so does a quoted heading, and a quoted date with spaces around it, as "  2/23/2025  ": it stays text rather than becoming a date
  const now = (x, c) => days[c] && !(x.cells[c]?.q && raw(x, c) !== was(x, c)) ? (ch => ch?.to !== undefined && (ch.text || turned(ch.to, was(x, c))) ? ch.to : was(x, c))(changes.get(`${x.r},${c}`)) : changes.get(`${x.r},${c}`)?.to ?? (x.cells[c]?.q || code[c] && raw(x, c)?.trim() ? raw(x, c) : was(x, c));
  // a column under any heading whose final values are all amounts, as (.62), $.44, -.31 and ($8.09) under Size, is read as amounts too, so every value is stored as a number. This is settled before the two-spellings rule below: 1.2 and 1.20 beside (1.22) are two amounts, each shown as it was written, not two codes. A value with a zero in front, as 007, keeps the column as written, and so does a quoted value with spaces around it, as " $932.00", which the copy keeps as text
  for (const c of tab.head.keys()) { if (amt[c] || code[c] || days[c]) continue; const v = tab.rows.map(x => now(x, c)).filter(s => s && /\d/.test(s)); if (v.length && v.every(s => s === s.trim() && (cash(s) || bare(s))) && v.some(s => cash(s) || /^\(/.test(s) && !tel[c]) && !v.some(s => /^[+-]?0\d/.test(s))) amt[c] = paid[c] = true }
  // two different spellings must never become one value in the copy: 9,812 and 9812, or " D8" and "D8". Such a column is kept exactly as written.
  for (const c of tab.head.keys()) { if (code[c] || days[c] && dated(tab.head[c]) || amt[c]) continue; const seen = new Map(); for (const x of tab.rows) { if (changes.has(`${x.r},${c}`)) continue; const s = raw(x, c); if (!s?.trim()) continue; const t = s.trim(), g = number(t, false), k = us(t) ? 'd' + t.split('/').map(Number).join('/') : g ? 'n' + g[0] : 't' + t; if (seen.has(k) && seen.get(k) !== s) { code[c] = true; days[c] = false; break } seen.set(k, s) } }
  // 02.50 in a Price column is the amount 2.50; in a code column the zero stays
  // €2.20 and £2.20 are amounts too: the copy keeps the number, shown with its two decimals
  // The sign may stand anywhere an amount allows it: (€1,235.06), (€ 2.91), € - 4.25 and €(.41) are -1235.06, -2.91, -4.25 and -0.41. 1 234.56 is 1234.56 and 4.25- is -4.25
  // a quoted amount with spaces around it, as "  (4.25)  " or "  $4.25  ", is left exactly as written like any other quoted cell: it stays text and the page names it
  // € and £ stay on the cell: the copy shows €23.19 as the number 23.19 with a euro sign, so a column of two currencies still shows which cell has which
  const lead = (c, v) => amt[c] && v === v.trim() ? norm(v) : v, sign = (c, v) => amt[c] && v === v.trim() && cash(v) ? /[€£]/.exec(v)?.[0] ?? null : null;
  // A repair inside a column of amounts is an amount too: 490.10 is written as the number 490.1 shown with two decimals, and the column's other amounts stay numbers. Only a repair in another column, as a ZIP code given its zero, makes that column text
  const cols = tab.head.map((h, c) => { // one "n/a" among the amounts stays a word, and the amounts stay numbers
    let touched = false; const v = []; for (const x of tab.rows) { const s = now(x, c); if (changes.has(`${x.r},${c}`) && /\d/.test(s)) touched = true; if (s) v.push(s) }
    // a column whose values all read as numbers, repaired or not, is stored as numbers, so a sum counts every one of them
    const n = v.filter(s => /\d/.test(s)), good = n.filter(s => number(lead(c, s), code[c])).length, kind = !n.length || code[c] ? 'text' : days[c] ? 'us' : n.every(iso) ? 'iso' : good === n.length ? 'number' : !amt[c] && (touched || n.some(s => /^0\d/.test(s))) ? 'text' : good * 2 > n.length || good && sure[c] ? 'number' : 'text';
    // A column people add up. By its heading: a price, fee, quantity or total, or amounts by a dollar sign on most values. There every value with a digit that stays text is named.
    // By its values, under any heading that does not name a code, a date, a size or a place: one cell with a currency before or after its digits is enough, as 12,50 € under no heading at all;
    // so is a column the copy stores as numbers, and one whose values mostly read as numbers with decimals or thousands. There the values that look like numbers are named, and "free" or "3 left" are not.
    const like = n.filter(s => NUMLIKE.test(s)), all = paid[c] || money(h) || summed(h), zero = n.some(s => /^[^\d.,]*0\d/.test(s));
    const byValue = like.some(s => MARK.test(s)) || !unsummed(h) && !zero && (kind === 'number' || like.length * 2 > n.length && like.some(s => /\d[.,]\d|\d[ '’\u00a0\u202f]\d{3}(?!\d)/.test(s)));
    return { kind, v, code: code[c], all, sums: !byHead[c] && !days[c] && kind !== 'iso' && (all || byValue) } });
  return { cols, now, lead, sign, iso, us };
}
// ---- What a sum in Excel will skip, read from the copy itself.
// One rule, with no recogniser in it: the parts of the copy are built, their cells are read back, and the page names every cell that is stored as text and holds a digit of any script
// (0 to 9, ١٢٣, १२३, １２３: Unicode decimal digits), in every column and every row, the heading row and the lines above it included. A cell with a formula is never named: the page does not judge, change or count formulas.
// Nothing is judged: not whether the cell is an amount or a code, not its unit or currency, and no total is ever given. The page does not look at number cells here at all.
const DIGIT = /\p{Nd}/u;
// the cells of one sheet of the copy, as readSheet gives them. changes: what this tool wrote into that sheet. One entry per column: { tab, c, head, cells: [{ r, c, v }], words, mine, zeros }
// head is the heading only where it is surely the heading of every named cell: all of them stand under the heading row, no other Excel table starts further down the column, and the first row is not in question
function walk(sheet, tab, changes) {
  const cols = new Map(), top = tab.headRow, out = [];
  for (const x of sheet.cells.values()) {
    if (x.k !== 's' || x.f !== null) continue; const v = String(x.v ?? ''); let g = cols.get(x.c); if (!g) cols.set(x.c, g = { tab, c: x.c, cells: [], words: 0, mine: false, zeros: false });
    if (!DIGIT.test(v)) { if (v.trim()) g.words++; continue }
    g.cells.push({ r: x.r, c: x.c, v }); const ch = changes?.get(`${x.r},${x.c}`); if (ch) { g.mine = true; if (/^\s*0\p{Nd}/u.test(String(ch.to))) g.zeros = true }
  }
  for (const g of [...cols.values()].sort((a, b) => a.c - b.c)) {
    if (!g.cells.length) continue; g.cells.sort((a, b) => a.r - b.r);
    const y = top >= 0 && !tab.ask1 && g.cells[0].r > top && !(tab.lists || []).some(l => l.r > top && g.c >= l.c && g.c <= l.z) ? sheet.cells.get(key(top, g.c)) : null;
    out.push({ ...g, head: y && y.v !== null && y.f === null ? String(y.v).replace(/\s+/g, ' ').trim() : '' });
  }
  return out;
}
const fresh = (tab, changes) => { const { files } = newParts(tab, changes); return readSheet(files['xl/worksheets/sheet1.xml'], [], styles({ text: () => files['xl/styles.xml'] }, 'x')) };
// every sheet of the copy the page would save now, for a CSV, pasted cells or a workbook
export function skips(file, by) {
  if (file.kind !== 'book') { const t = file.tables[0], ch = by.get(t) || new Map(); return walk(fresh(t, ch), t, ch) }
  const src = file.src, changed = bookParts(src, by), st = styles({ text: () => changed.get(src.css) ?? src.zip.text(src.css) }, 'x'), out = []; src.read ||= new Map();
  for (const t of file.tables) {
    const xml = changed.get(t.path); let s = xml === undefined ? src.read.get(t.path) : readSheet(xml, src.strings, st);
    if (!s) src.read.set(t.path, s = readSheet(src.zip.text(t.path), src.strings, src.st));
    out.push(...walk(s, t, by.get(t)));
  }
  return out;
}
// the same for one table of a CSV, for the tests: [{ c, head, cells: [{ r, v }] }]
// sixth release: what the Excel copy holds in one cell, read back from the copy itself. { text: true, v } for a cell stored as text, { text: false, v } for a number or a date, null for no cell
// what Excel shows for a number in a copy from this page, by the style newParts gave the cell. null where the page doesn't know (a date)
export function showsAs(v, st) {
  const n = +v; if (v === '' || !isFinite(n)) return null;
  if (st === 0) { const m = /^(-?)(\d+)(?:\.(\d*))?[eE]([+-]?\d+)$/.exec(v); let full = String(v);
    if (m) { const d = m[2] + (m[3] || ''), at = m[2].length + +m[4]; full = m[1] + (at <= 0 ? `0.${'0'.repeat(-at)}${d}` : at >= d.length ? d + '0'.repeat(at - d.length) : `${d.slice(0, at)}.${d.slice(at)}`) }
    try { return saved(full) } catch { return null } }
  // release check 29: a date of the copy (style 5) shows as month/day/year, as Excel with American settings shows it
  if (st === 5) { if (!Number.isInteger(n) || n < 61 || n > 2958465) return null; const d = new Date(Date.UTC(1899, 11, 30) + n * 864e5); return `${d.getUTCMonth() + 1}/${d.getUTCDate()}/${d.getUTCFullYear()}` }
  const F = { 2: ['', 2, 2, 0], 3: ['', 2, 2, 1], 4: ['', 0, 0, 1], 9: ['', 0, 0, 0], 6: ['$', 2, 2, 1], 7: ['$', 0, 0, 1], 10: ['$', 2, 10, 1], 11: ['$', 1, 1, 1], 12: ['', 1, 1, 1] };
  const E = st >= 13 && st <= 20 ? [st < 17 ? '€' : '£', ...[[2, 2], [0, 0], [2, 10], [1, 1]][(st - 13) % 4], 1] : F[st]; if (!E) return null;
  // release check 28: Excel shows fifteen digits of a number. Past them toFixed prints what is left over from storing it (1234567.1229999999 for 1234567.123)
  const [sign, lo, hi0, group] = E, size = Math.abs(n) < 1 ? 0 : String(Math.trunc(Math.abs(n))).length, hi = Math.max(lo, Math.min(hi0, 15 - size));
  // release check 35, blocker 2: Excel rounds the fifteen digits it shows, in decimal. toFixed rounds the stored binary number: 8.00000000005 at ten decimals came out as 8.0000000000, Excel shows 8.0000000001
  const plain = x => { const m = /^(\d)(?:\.(\d+))?e([+-]\d+)$/.exec(x); if (!m) return x; const g = m[1] + (m[2] || ''), at = 1 + +m[3]; return at <= 0 ? `0.${'0'.repeat(-at)}${g}` : at >= g.length ? g + '0'.repeat(at - g.length) : `${g.slice(0, at)}.${g.slice(at)}` };
  const [I, Fr = ''] = plain(Math.abs(n).toPrecision(15)).split('.'), q = String(BigInt(I + Fr.padEnd(hi, '0').slice(0, hi)) + (Fr[hi] >= '5' ? 1n : 0n)).padStart(hi + 1, '0');
  const i = q.slice(0, q.length - hi), d = q.slice(q.length - hi), frac = d.replace(/0+$/, '').padEnd(lo, '0');
  return `${n < 0 ? '-' : ''}${sign}${group ? i.replace(/\B(?=(\d{3})+$)/g, ',') : i}${frac ? `.${frac}` : ''}`;
}
export function copied(tab, changes = new Map()) { const s = fresh(tab, changes); return (r, c) => { const x = s.cells.get(key(r, c)); return !x || x.v === null || x.v === undefined ? null : x.k === 's' ? { text: true, v: String(x.v) } : { text: false, v: String(x.v), shows: showsAs(String(x.v), x.st), date: x.st === 5 || x.st === 21 } } }
export function textDigits(tab, changes = new Map()) { return walk(fresh(tab, changes), tab, changes).map(({ c, head, cells }) => ({ c, head, cells: cells.map(x => ({ r: x.r, v: x.v })) })) }
function newParts(tab, changes, sheet = 'Repaired') { // the parts of a new workbook, as text. sheet: the name on its tab; a copy with nothing repaired in it is not called Repaired (sixth release)
  const { cols, now, lead, sign, iso, us } = layout(tab, changes);
  const grid = [], first = tab.headRow; for (let r = 0; r < first; r++) grid[r] = null;
  // fifth release: a number the person said is a date goes into the Excel copy as that number with a date format (style 5), or a date and time format (style 21) where it carries a time
  const cell = (r, c, v, head) => { const ref = at(r, c), k = cols[c]?.kind, ch = head ? undefined : changes.get(`${r},${c}`); if (ch?.text && ch.to === v) return `<c r="${ref}" s="1" t="inlineStr">${inline(v)}</c>`; /* seventh release: 1.200 that the person asked to have back as written is text, not the number 1.2 */ if (ch && typeof ch.count === 'number' && ch.to === v) return `<c r="${ref}" s="${Math.round((ch.count - Math.floor(ch.count)) * 86400) ? 21 : 5}"><v>${ch.count}</v></c>`; const g = !head && k === 'number' && number(lead(c, v), cols[c].code); if (g) { let [x, s] = g; const e = sign(c, v); if (e) { const d = (lead(c, v).split('.')[1] || '').length; s = (e === '€' ? 13 : 17) + (d === 2 ? 0 : d === 0 ? 1 : d === 1 ? 3 : 2) } return `<c r="${ref}" s="${s}"><v>${x}</v></c>` } if (!head && (k === 'iso' && iso(v) || k === 'us' && us(v))) { const p = v.split(/[-/]/).map(Number); return `<c r="${ref}" s="5"><v>${k === 'iso' ? real(...p) : real(p[2], p[0], p[1])}</v></c>` } return `<c r="${ref}" s="${head ? 8 : 1}" t="inlineStr">${inline(v)}</c>` };
  const out = tab.above.map(x => `<row r="${x.r + 1}">${Array.from(x.cells, (y, c) => y?.v.trim() ? `<c r="${at(x.r, c)}" s="1" t="inlineStr">${inline(y.v.trim())}</c>` : '').join('')}</row>`);
  if (first >= 0) out.push(`<row r="${first + 1}">${tab.head.map((_, c) => { const h = tab.headCells[c], v = changes.get(`${first},${c}`)?.to ?? (h?.q ? h.raw ?? h.v : h?.v.trim()); return v?.trim() ? cell(first, c, v, true) : '' }).join('')}</row>`);
  for (const x of tab.rows) out.push(`<row r="${x.r + 1}">${Array.from(x.cells, (y, c) => { const v = now(x, c); return v ? cell(x.r, c, v) : '' }).join('')}</row>`);
  const N = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"', R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', H = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n', P = 'application/vnd.openxmlformats-officedocument.spreadsheetml.', Q = 'http://schemas.openxmlformats.org/package/2006/';
  const width = cols.map((c, i) => Math.min(48, Math.max(8, tab.head[i].length, ...c.v.slice(0, 2000).map(s => s.length)) + 2)), xf = (id, font = 0) => `<xf numFmtId="${id}" fontId="${font}" fillId="0" borderId="0" xfId="0"${id ? ' applyNumberFormat="1"' : ''}${font ? ' applyFont="1"' : ''}/>`;
  const files = {
    '[Content_Types].xml': `<Types xmlns="${Q}content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${P}sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="${P}worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="${P}styles+xml"/></Types>`,
    '_rels/.rels': `<Relationships xmlns="${Q}relationships"><Relationship Id="rId1" Type="${R}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    'xl/workbook.xml': `<workbook ${N} xmlns:r="${R}"><sheets><sheet name="${sheet}" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': `<Relationships xmlns="${Q}relationships"><Relationship Id="rId1" Type="${R}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${R}/styles" Target="styles.xml"/></Relationships>`,
    'xl/styles.xml': `<styleSheet ${N}><numFmts count="13"><numFmt numFmtId="164" formatCode="&quot;$&quot;#,##0.00"/><numFmt numFmtId="165" formatCode="&quot;$&quot;#,##0"/><numFmt numFmtId="166" formatCode="&quot;$&quot;#,##0.00########"/><numFmt numFmtId="167" formatCode="&quot;$&quot;#,##0.0"/><numFmt numFmtId="168" formatCode="#,##0.0"/>${['€', '£'].map((e, i) => ['#,##0.00', '#,##0', '#,##0.00########', '#,##0.0'].map((f, j) => `<numFmt numFmtId="${169 + i * 4 + j}" formatCode="&quot;${e}&quot;${f}"/>`).join('')).join('')}</numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/><family val="2"/></font><font><b/><sz val="11"/><name val="Calibri"/><family val="2"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="22">${xf(0)}${xf(49)}${xf(2)}${xf(4)}${xf(3)}${xf(14)}${xf(164)}${xf(165)}${xf(49, 1)}${xf(1)}${xf(166)}${xf(167)}${xf(168)}${[169, 170, 171, 172, 173, 174, 175, 176].map(i => xf(i)).join('')}${xf(22)}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`,
    'xl/worksheets/sheet1.xml': `<worksheet ${N}>${first >= 0 ? `<sheetViews><sheetView workbookViewId="0"><pane ySplit="${first + 1}" topLeftCell="A${first + 2}" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>` : ''}<cols>${width.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${out.join('')}</sheetData><ignoredErrors><ignoredError sqref="A1:${at(tab.rows.at(-1)?.r ?? 0, tab.head.length - 1)}" numberStoredAsText="1" twoDigitTextYear="1"/></ignoredErrors></worksheet>`,
  };
  return { files, H };
}
export async function newBook(tab, changes, sheet) {
  const { files, H } = newParts(tab, changes, sheet), parts = new Map(), all = new Map(); for (const k in files) { parts.set(k.toLowerCase(), { name: k }); all.set(k.toLowerCase(), H + files[k]) }
  return rezip({ parts }, all);
}
export function open(bytes, name, alphabet, cut = false, sep = null) {
  // the whole signature, not its first two letters (repair 36): a CSV may begin with the heading PK, and in an older Cyrillic alphabet with the letters that share the other two bytes
  if (bytes[0] === 0x50 && bytes[1] === 0x4b && [0x0304, 0x0506, 0x0708].includes(bytes[2] << 8 | bytes[3]) || bytes[0] === 0xd0 && bytes[1] === 0xcf && bytes[2] === 0x11 && bytes[3] === 0xe0) return readBook(bytes);
  // a name that promises a workbook and bytes that are none: said, never read as a list (December 25, 2026). Excel itself refuses such a file. A text file named .xls stays a list, because many programs export that.
  if (/\.xls[xm]$/i.test(name || '')) return { ok: false, why: 'This file is named like an Excel workbook, but it isn’t one. The file may be damaged. Try downloading it again or ask for a new copy. If it is a plain list, change the end of its name to .csv and choose it again.' };
  const t = alphabet ? new TextDecoder(alphabet).decode(bytes) : decode(bytes), r = readCsv(t ?? new TextDecoder('windows-1252').decode(bytes), name, cut, sep); if (t === null && r.ok) { r.src.guess = true; if (r.tables[0]) r.tables[0].guess = true }
  if (r.ok && r.src && (bytes[0] === 0xff && bytes[1] === 0xfe || bytes[0] === 0xfe && bytes[1] === 0xff)) r.src.wide = true; /* release check 33: UTF-16. Excel reads such a file as Unicode text and splits it at tabs, whatever its name */
  if (r.ok && r.src && !alphabet && t !== null && noMark(bytes)) r.src.bare = true; /* UTF-8 with no mark at its start: Excel for Windows reads its accented letters wrong */ return r;
}
// every cell of a workbook is named with its tab, as East!B2 or 'Order list'!B2, the way Excel writes it (repair 21)
// a name Excel could read as a cell in either style, as B3, R1C1, R2 or C, is quoted too (repair 22)
export const tabName = n => /^[A-Za-z_\p{L}][\p{L}\p{N}_.]*$/u.test(n) && !/^[A-Za-z]{1,3}\d+$/.test(n) && !/^(r\d*c\d*|r\d*|c\d*|true|false)$/i.test(n) ? n : `'${n.replace(/'/g, "''")}'`;
// a card of headings has a column for each of its cells (repair 38), so the cell itself is asked, never the card's first column
export const where = (f, x) => f.table.path ? (f.table.many ? tabName(f.table.name) + '!' : '') + at(x.r, x.c ?? f.c) : `row ${x.r + 1}`;
export { colName };

// ---- What the formulas of a workbook read (repair 21)
// A cell that a formula reads is never changed: LEN(B2) beside a ZIP code would count 5 instead of 4. Cell formulas, the names they use, validations, conditional formats, charts,
// linked text boxes and controls, Excel tables and pivot table sources are all read. A formula whose reach its text can't show (INDIRECT, OFFSET, a link to another workbook,
// a range over several tabs, a range that ends in a function) holds every cell of the workbook.
const ROWS = 1048575, COLS = 16383, BLIND = /^(?:_xlfn\.)?(?:INDIRECT|OFFSET|EVALUATE)$/i, ERRS = /#(?:REF!|NULL!|DIV\/0!|VALUE!|NAME\?|NUM!|N\/A|GETTING_DATA|SPILL!|CALC!|FIELD!|BLOCKED!|CONNECT!|BUSY!|UNKNOWN!)/gi;
const ID = '[A-Za-z_\\\\\\p{L}][\\w.\\p{L}\\p{N}\\\\]*', REF = new RegExp(`(?<![\\w.\\p{L}\\p{N}$\\u0002])(?:(\\u0001\\d+\\u0002|${ID})!)?(?:(\\$?)([A-Z]{1,3})(\\$?)(\\d+)(?::(\\$?)([A-Z]{1,3})(\\$?)(\\d+))?(?![\\w.\\p{L}\\p{N}(!])|(\\$?)([A-Z]{1,3}):(\\$?)([A-Z]{1,3})(?![\\w.\\p{L}\\p{N}(!])|(\\$?)(\\d+):(\\$?)(\\d+)(?![\\w.\\p{L}\\p{N}(!])|(${ID})(?![\\w.\\p{L}\\p{N}!])(\\s*\\()?)`, 'giu');
const own = x => x.kids.filter(s => typeof s === 'string').join('');
// repair 22: what the text of a formula settles by itself. INDIRECT("B3") with one fixed address reads that cell; OFFSET(B2,1,0) with whole numbers reads the cell it moves to.
// Anything else in INDIRECT or OFFSET still holds every cell. Strings are skipped whole, so a quoted "OFFSET(B2,0,0)" is only text
const CELL = '\\$?[A-Z]{1,3}\\$?\\d+', AREA = `(?:'(?:[^']|'')+'!|\\u0001\\d+\\u0002!|${ID}!)?${CELL}(?::${CELL})?`;
const LIT = new RegExp(`(?<![\\w.\\p{L}\\p{N}])(?:_xlfn\\.)?INDIRECT\\(\\s*"((?:[^"]|"")*)"\\s*(?:,\\s*(TRUE|1|FALSE|0)\\s*)?\\)|"(?:[^"]|"")*"|(?<![\\w.\\p{L}\\p{N}])(?:_xlfn\\.)?OFFSET\\(\\s*(${AREA})\\s*,\\s*(-?\\d+)\\s*,\\s*(-?\\d+)\\s*(?:,\\s*(\\d+)\\s*)?(?:,\\s*(\\d+)\\s*)?\\)`, 'giu');
const corner = s => { const m = /^(\$?)([A-Z]{1,3})(\$?)(\d+)$/i.exec(s); return m && { cf: m[1], c: colNo(m[2]), rf: m[3], r: +m[4] - 1 } }, name = (x, c, r) => `${x.cf}${colName(c)}${x.rf}${r + 1}`;
// repair 25: OFFSET of a whole column moved sideways, or of a whole row moved up or down, is another whole column or row: OFFSET(B:B,0,0) is B:B, OFFSET(3:3,1,0) is 4:4
const WHOLE = new RegExp(`"(?:[^"]|"")*"|(?<![\\w.\\p{L}\\p{N}])(?:_xlfn\\.)?OFFSET\\(\\s*((?:'(?:[^']|'')+'!|\\u0001\\d+\\u0002!|${ID}!)?)(?:(\\$?)([A-Z]{1,3}):(\\$?)([A-Z]{1,3})|(\\$?)(\\d+):(\\$?)(\\d+))\\s*,\\s*(-?\\d+)\\s*,\\s*(-?\\d+)\\s*\\)`, 'giu');
function literal(f, pos = null, named = null) { // repair 23: run again until nothing changes, so OFFSET(OFFSET(A1,1,0),1,1) settles from the inside out
  for (let i = 0, was; i < 12 && was !== f; i++) { was = f; f = once(f, pos, named) } return f;
}
// repair 27, reader 29's W612 to W614: calls whose answer their own text settles. "B"&"4" is the string "B4", so INDIRECT("B"&"4") reads B4;
// CHOOSE(2,B2,C2) reads C2 only; INDEX(B2:B5,3) reads B4 and INDEX(B2:D5,2,3) reads D3. Anything else is left as written and read as before
// a whole number joined on is its digits: "B"&4 is "B4" (W614). A part is joined only when what follows it is worked out after &, so "B"&2*3 stays as it is
const JOIN = /"(?:[^"]|"")*"(?:\s*&\s*(?:"(?:[^"]|"")*"|\d+(?:\.\d+)?%?)(?=\s*(?:[&,);}=<>]|$)))*/gu; // repair 28: 2.5 and 400% too (W713)
function calls(f, re, fix) { // each call outside a string, the innermost first; fix(args) gives the text to put in its place, or null to leave it
  const at = [], str = []; for (let i = 0, q = false; i < f.length; i++) { if (f[i] === '"') { if (q && f[i + 1] === '"') { i++; continue } q = !q } str[i] = q }
  for (const m of f.matchAll(re)) if (!str[m.index]) at.push(m);
  for (const m of at.reverse()) { const open = m.index + m[0].length, args = []; let d = 0, q = false, from = open, i = open, ok = true;
    for (; i < f.length; i++) { const ch = f[i]; if (q) { if (ch === '"') { if (f[i + 1] === '"') i++; else q = false } continue }
      if (ch === '"') q = true; else if (ch === "'") { ok = false; break } else if (ch === '(' || ch === '{' || ch === '[') d++; else if (ch === ')' || ch === '}' || ch === ']') { if (!d) { if (ch !== ')') ok = false; break } d-- } else if (ch === ',' && !d) { args.push(f.slice(from, i)); from = i + 1 } }
    if (!ok || i >= f.length) continue; args.push(f.slice(from, i)); const v = fix(args.map(a => a.trim())); if (v !== null && v !== undefined) f = f.slice(0, m.index) + v + f.slice(i + 1) }
  return f;
}
const PLAIN = new RegExp(`^${AREA}$`, 'iu');
// repair 28, reader 30's W705 to W718: a position or a choice is a number its own text settles: 2, 2.8 (Excel drops the fraction), 400% (4), "2" (text Excel reads
// as a number) or any of these inside parentheses. Anything else (a cell, a call, a negative) is not settled
const NUM = /^\d+(?:\.\d+)?%?$/;
const unwrap = s => { s = String(s).trim(); for (;;) { if (s[0] !== '(' || s.at(-1) !== ')') return s; let d = 0, q = false; for (let i = 0; i < s.length; i++) { const c = s[i]; if (c === '"') q = !q; if (q) continue; if (c === '(') d++; else if (c === ')' && !--d && i < s.length - 1) return s } s = s.slice(1, -1).trim() } };
const numOf = a => { a = unwrap(a); const quoted = /^"[^"]*"$/.test(a); if (quoted) a = a.slice(1, -1).trim(); if (!NUM.test(a)) { const v = quoted ? NaN : sumOf(a); return Number.isFinite(v) && v >= 0 ? Math.trunc(v) : null } const v = parseFloat(a) / (a.endsWith('%') ? 100 : 1); return Number.isFinite(v) ? Math.trunc(v) : null }; // repair 29, reader 31's W813: INDEX(B2:B6,2+1) is row 3; a sum is used only when it comes to a whole number
// a number joined on with & is written as Excel writes it: whole numbers as their digits, others as JavaScript writes them when that has no exponent
const digits = x => { const v = parseFloat(x) / (x.endsWith('%') ? 100 : 1); const s = String(v); return Number.isFinite(v) && !/e/i.test(s) && Math.abs(v) < 1e15 ? s : null };
// repair 28, reader 30's W715: & is worked out after + - and *, so "B"&2+2 is "B4". Sums of plain numbers right after & are worked out first, outside strings
// repair 29, reader 31's W809 and W811: a number may carry an exponent (1E0) and a sum may divide (8/2). Worked out as Excel does, to 15 digits; a result that
// isn't a whole number, a division by zero or any other sign (^, a cell, a call) leaves the text as it is
const NT = '\\d+(?:\\.\\d+)?(?:E[+-]?\\d+)?%?';
// repair 30, reader 32's W901 to W914: a sign straight after an operator or at the start belongs to the number after it, as in Excel, where it is worked out
// before * and /: 2*-1+3 is 1, 3*+1-2 is 1, 2/-1+3 is 1. Each number may carry any run of signs; two operators in a row other than a sign leave the text as it is
// repair 31, reader 33's 1002 to 1012: parentheses and ^ are worked out too, in Excel's order: a sign first (-2^2 is 4), then ^ from the left, then * and /,
// then + and -. A sum may start with a sign or a parenthesis ("B"&-2+5 is "B3"). And a sum whose 15-digit rounding changes its whole part (2-1E-15 comes to
// 1.999999999999999, which CHOOSE and INDEX cut to 1 but rounding makes 2) settles nothing: the text is left as it is, and every cell it could reach is held (1005 to 1008, 1018)
// the sum after each & runs to the first character that can't be in one, or to a ) that closes a parenthesis opened before it. It is put in when it comes
// to a whole number of 0 or more and is followed by the end, & , ; } = < > or that ); otherwise the text is left as it is
const sums = x => { let out = '', k = 0;
  for (let at = x.indexOf('&'); at >= 0; at = x.indexOf('&', at + 1)) { let d = 0, j = at + 1; for (; j < x.length; j++) { const c = x[j]; if (c === '(') d++; else if (c === ')') { if (!d) break; d-- } else if (!/[\d.E%+\-*/^\s]/i.test(c)) break }
    const e = x.slice(at + 1, j), sp = e.match(/^\s*/)[0], v = /\d/.test(e) && /^\s*(?:[&,;}=<>)]|$)/.test(x.slice(j)) ? sumOf(e) : NaN;
    if (Number.isInteger(v) && v >= 0 && e.trim() !== String(v)) { out += x.slice(k, at + 1) + sp + v + e.match(/\s*$/)[0]; k = j; at = j - 1 } }
  return out + x.slice(k) };
const sumOf = (e, both = false) => { const tok = e.replace(/\s+/g, '').match(new RegExp(`${NT}|[+\\-*/^()]`, 'giu')) || []; if (tok.join('') !== e.replace(/\s+/g, '')) return NaN;
  // repair 32, reader 34's 1109 to 1114 and 1120: Excel keeps no number between zero and 2^-1022 (it becomes 0), so 2^-520*2^-520*2^520*2^520 is 0 there
  // and 1 here. Any step of a sum that lands in that range leaves the sum unsettled, and what it points at is held
  // repair 33, sheet-reader-35's 1207 and 1208: a step that lands out of range stays so: Math.pow(NaN, 0) is 1 and (1E308*10)^-1 is 0 here, where Excel
  // gives an error, so any step below 2^-1022 or past the largest number leaves the whole sum unsettled, whatever the later steps make of it
  // repair 34, sheet-reader-36's 1305: 2^-1080 is too small even for JavaScript, which makes it 0 with no sign of it, so a step whose parts are not 0 and
  // whose result is (a power, a product or a quotient), or a number written with a digit other than 0 that reads as 0 (1E-400), is unsettled as well
  // repair 35, sheet-reader-37's 1412 and 1413: a division by zero and 0 to a power of 0 or less are errors in Excel; they mark the whole sum unsettled too,
  // since Math.pow(NaN, 0) is 1 here and a later ^0 would otherwise turn the error into a position
  let bad = false; const tiny = (v, nz = false) => (v !== 0 && Math.abs(v) < 2.2250738585072014e-308) || (nz && v === 0) || !Number.isFinite(v) ? (bad = true, NaN) : v;
  const val = x => tiny(parseFloat(x) / (x.endsWith('%') ? 100 : 1), /[1-9]/.test(x.replace(/E.*$/i, ''))); let i = 0;
  const unary = () => { let g = 1; while (tok[i] === '+' || tok[i] === '-') { if (tok[i] === '-') g = -g; i++ } const t = tok[i++];
    if (t === '(') { const v = sum(); if (tok[i++] !== ')') return (bad = true, NaN); return g * v } return t === undefined || '+-*/^()'.includes(t) ? (bad = true, NaN) : g * val(t) };
  const power = () => { let p = unary(); while (tok[i] === '^') { i++; const x = unary(); if (p === 0 && x <= 0) return (bad = true, NaN); p = tiny(Math.pow(p, x), p !== 0) } return p };
  const term = () => { let p = power(); while (tok[i] === '*' || tok[i] === '/') { const op = tok[i++], x = power(); if (op === '/') { if (!x) return (bad = true, NaN); p = tiny(p / x, p !== 0) } else p = tiny(p * x, p !== 0 && x !== 0) } return p };
  const sum = () => { let v = term(); while (tok[i] === '+' || tok[i] === '-') { const g = tok[i++] === '-' ? -1 : 1; v = tiny(v + g * term()) } return v };
  const v = sum(); if (i !== tok.length || bad || !Number.isFinite(v)) return NaN;
  const r = +v.toPrecision(15); if (both) return Math.trunc(r) !== Math.trunc(v) ? [Math.trunc(v), Math.trunc(r)].sort((x, y) => x - y) : null; return Math.trunc(r) === Math.trunc(v) ? r : NaN };
// the two positions a sum just under a whole number could mean: [what Excel's cut gives, what rounding gives], or null when it is settled or not a sum
const near = a => { a = unwrap(a); if (NUM.test(a) || /^"/.test(a) || !Number.isNaN(sumOf(a))) return null; const v = sumOf(a, true); return v };
// repair 33, sheet-reader-35's 1213 and 1224: INDEX(B2:B6,1+2^-1030), a position made only of numbers that stays unsettled, can still reach only its own range,
// so it is written as a choice of every cell there, CHOOSE(1+2^-1030,B2,B3,B4,B5,B6), and a SUMIF over it holds each one with the rows past it. A range of
// two dimensions or of more than 256 cells is left as written
const every = (a0, pos) => { const at = a0.lastIndexOf('!'), head = a0.slice(0, at + 1), [p, q = p] = a0.slice(at + 1).split(':').map(corner); if (!p || !q || p.rf !== q.rf || p.cf !== q.cf) return null;
  const r0 = Math.min(p.r, q.r), c0 = Math.min(p.c, q.c), hh = Math.abs(p.r - q.r) + 1, ww = Math.abs(p.c - q.c) + 1; if ((hh > 1 && ww > 1) || hh * ww > 256) return null;
  return `CHOOSE(${pos},${Array.from({ length: hh * ww }, (_, j) => hh > 1 ? head + name(p, c0, r0 + j) : head + name(p, c0 + j, r0)).join(',')})` };
function settle(f, named = null) {
  f = f.split(/("(?:[^"]|"")*")/).map((x, i) => i % 2 ? x : sums(x)).join('');
  f = f.replace(JOIN, m => m.includes('&') && !/^"(?:[^"]|"")*"$/.test(m) ? (x => x.includes(null) ? m : '"' + x.join('') + '"')(m.match(/"(?:[^"]|"")*"|\d+(?:\.\d+)?%?/g).map(x => x[0] === '"' ? x.slice(1, -1) : digits(x))) : m);
  f = calls(f, /(?<![\w.\p{L}\p{N}])(?:_xlfn\.)?CHOOSE\s*\(/giu, a => { const k = numOf(a[0]); if (k === null || k < 1 || k >= a.length) return null; return PLAIN.test(a[k]) || NUM.test(a[k]) ? a[k] : '(' + a[k] + ')' });
  // repair 31, reader 33's 1016 and 1019: OFFSET(B2,5*-1+6,0) and OFFSET(B5,-(2),0) move by numbers their own text settles, so they are written as
  // OFFSET(B2,1,0) and OFFSET(B5,-2,0) and read as the cell they reach. A part that is a cell, a call or not a whole number leaves the call as it is
  f = calls(f, /(?<![\w.\p{L}\p{N}])(?:_xlfn\.)?OFFSET\s*\(/giu, a => { if (a.length < 3 || a.length > 5) return null;
    // repair 33, sheet-reader-35's 1217, 1219 and 1223: OFFSET(B2,3/2,0) moves one row, as Excel cuts the fraction; a move below zero or a size must still be whole
    // repair 34, sheet-reader-36's 1306 and 1307: a move below zero with a fraction (-3/2) may be cut toward zero (-1) or down (-2), and a size of 1 or more
    // with a fraction (3/2) may be cut (1) or kept whole (2), so it is written as a choice of each OFFSET it could be, CHOOSE(0/0,OFFSET(B4,-1,0),OFFSET(B4,-2,0)),
    // and read as any of them, as an INDEX between two rows is (repair 31). The choice 0/0 is never settled and reads no cell. A size below 1 still settles nothing
    const n = a.slice(1).map((x, j) => { x = unwrap(x); if (/^-?\d+$/.test(x)) return [x]; const v = sumOf(x); if (Number.isInteger(v)) return [String(v)]; if (!Number.isFinite(v)) return null;
      return j < 2 ? (v > 0 ? [String(Math.trunc(v))] : [String(Math.trunc(v)), String(Math.floor(v))]) : v >= 1 ? [String(Math.trunc(v)), String(Math.ceil(v))] : null });
    if (n.includes(null)) return null; let all = [[]]; for (const c of n) all = all.flatMap(w => c.map(x => [...w, x])); if (all.length > 16) return null;
    if (all.length === 1) return all[0].every((x, j) => x === a[j + 1]) ? null : `OFFSET(${a[0]},${all[0].join(',')})`;
    return `CHOOSE(0/0,${all.map(w => `OFFSET(${a[0]},${w.join(',')})`).join(',')})` });
  return calls(f, /(?<![\w.\p{L}\p{N}])INDEX\s*\(/giu, a => {
    if (a.length < 2 || a.length > 3) return null; const a0 = PLAIN.test(unwrap(a[0])) ? unwrap(a[0]) : named && new RegExp(`^${ID}$`, 'u').test(a[0]) ? named(a[0]) : null; if (!a0) return null;
    // repair 34 (sheet-reader-36's 1312) and repair 35 (sheet-reader-37's 1401 and 1407): INDEX(B2:B4,x,1) names column 1 of a one-column range, and
    // INDEX(B2:D2,1,x) row 1 of a one-row range, which is the same as leaving it out: it is read as INDEX(B2:B4,x), so a position just under a whole number
    // (3-3E-15) is a choice of two cells and one that stays unsettled a choice of every cell, as without the 1
    if (a.length === 3) { const at3 = a0.lastIndexOf('!'), [p3, q3 = p3] = a0.slice(at3 + 1).split(':').map(corner), tall = !!p3 && !!q3 && p3.c === q3.c, wide = !!p3 && !!q3 && p3.r === q3.r;
      if (tall && numOf(a[2]) === 1) a = [a[0], a[1]]; else if (wide && numOf(a[1]) === 1) a = [a[0], a[2]] }
    const n = numOf(a[1]), k = a.length === 3 ? numOf(a[2]) : 1, two = n === null && a.length === 2 ? near(a[1]) : null; if (n === null && !two && a.length === 2 && /^[\d.E%+\-*/^()\s]+$/i.test(unwrap(a[1]))) return every(a0, a[1]);
    if ((n === null && !two) || k === null) return null;
    const at = a0.lastIndexOf('!'), head = a0.slice(0, at + 1), [p, q = p] = a0.slice(at + 1).split(':').map(corner); if (!p || !q || p.rf !== q.rf || p.cf !== q.cf) return null;
    const r0 = Math.min(p.r, q.r), c0 = Math.min(p.c, q.c), hh = Math.abs(p.r - q.r) + 1, ww = Math.abs(p.c - q.c) + 1;
    // repair 31, reader 33's 1018: INDEX(B2:B6,2-1E-15) is row 1 in Excel's cut and row 2 once rounded, so it is written as a choice of the two cells, CHOOSE(2-1E-15,B2,B3), which is read as either one (a SUMIF
    // over it then holds B2:B4)
    if (two) { const [lo, hi] = two; if ((hh > 1 && ww > 1) || lo < 1 || hi > Math.max(hh, ww)) return null; const at2 = j => hh > 1 ? head + name(p, c0, r0 + j - 1) : head + name(p, c0 + j - 1, r0); return `CHOOSE(${a[1]},${at2(lo)},${at2(hi)})` }
    // repair 28: a position of 0 is the whole row or column: INDEX(B3:B6,0) is B3:B6 and INDEX(B3:C6,0,1) is B3:B6 (W707, W708)
    let r, c; if (a.length === 2) { if (hh > 1 && ww > 1) return null; [r, c] = hh > 1 ? [n, 1] : [1, n] } else [r, c] = [n, k];
    if (r > hh || c > ww || r < 0 || c < 0) return null;
    const [ra, rb] = r ? [r0 + r - 1, r0 + r - 1] : [r0, r0 + hh - 1], [ca, cb] = c ? [c0 + c - 1, c0 + c - 1] : [c0, c0 + ww - 1];
    return head + name(p, ca, ra) + (ra === rb && ca === cb ? '' : ':' + name(p, cb, rb)) });
}
function once(f, pos, named = null) { // pos: [rows, columns] the formula is moved by, when it stands in one cell only (repair 25); null when one text stands for many cells
  f = f.replace(WHOLE, (m, head, ca, a, cb, b, ra, x, rb, y, dr, dc) => {
    if (head === undefined) return m;
    if (a !== undefined) { const i = colNo(a) + +dc, j = colNo(b) + +dc; return +dr || i < 0 || j < 0 || i > COLS || j > COLS ? m : `${head}${ca}${colName(i)}:${cb}${colName(j)}` }
    const i = +x - 1 + +dr, j = +y - 1 + +dr; return +dc || i < 0 || j < 0 || i > ROWS || j > ROWS ? m : `${head}${ra}${i + 1}:${rb}${j + 1}`;
  });
  f = settle(f, named);
  return f.replace(LIT, (m, text, style, ref, dr, dc, h, w) => {
    if (text !== undefined) { const s0 = text.replace(/""/g, '"'), at = s0.lastIndexOf('!'), head = s0.slice(0, at + 1), tail = s0.slice(at + 1);
      // repair 28, reader 30's W714: INDIRECT("R4C2",FALSE) names a fixed cell in R1C1 style, $B$4. A cell counted from where the formula stands, as R[1]C, is not settled
      if (/^(FALSE|0)$/i.test(style || '')) { const one = x => { const m = /^R(\d+)C(\d+)$/i.exec(x); return m && +m[1] >= 1 && +m[2] >= 1 && +m[1] <= ROWS + 1 && +m[2] <= COLS + 1 ? '$' + colName(+m[2] - 1) + '$' + m[1] : null }, ends = tail.split(':').map(one);
        return ends.length <= 2 && !ends.includes(null) ? head + ends.join(':') : m }
      const s = s0;
      return new RegExp(`^${AREA}$`, 'iu').test(s) ? head + tail.replace(/\$?([A-Z]{1,3})\$?(\d+)/gi, '$$$1$$$2') : m } // an address in a string is fixed: it doesn't move when the formula is copied
    if (ref === undefined) return m;
    const at = ref.lastIndexOf('!'), head = ref.slice(0, at + 1), [a, b = a] = ref.slice(at + 1).split(':').map(corner); if (!a || !b) return m;
    // repair 24: each end keeps its own $ signs. Without a size, OFFSET moves both ends by the same rows and columns, so OFFSET(B$2:B2,0,0) copied down
    // reads B2:B3 at the next cell, as B$2:B3 does. With a size, the box starts at the top left end; when one end is fixed and the other moves, which end
    // is the top left can change from cell to cell, so that OFFSET is left unread and holds every cell
    // repair 25: in a formula that stands in one cell, the top left end is known there, so the box is worked out at that cell and written with $ signs
    const dim = (p, q, f, n, d) => { if (n === undefined) return [p[0] + d, p[1], q[0] + d, q[1]]; if (!+n) return null;
      if (p[1] !== q[1]) { if (!pos) return null; const k = pos[f === 'r' ? 0 : 1], t = Math.min(p[0] + (p[1] ? 0 : k), q[0] + (q[1] ? 0 : k)) + d; return [t, '$', t + +n - 1, '$'] }
      const t = Math.min(p[0], q[0]) + d; return [t, p[1], t + +n - 1, p[1]] };
    const R = dim([a.r, a.rf], [b.r, b.rf], 'r', h, +dr), C = dim([a.c, a.cf], [b.c, b.cf], 'c', w, +dc); if (!R || !C) return m;
    if ([R[0], R[2]].some(v => v < 0 || v > ROWS) || [C[0], C[2]].some(v => v < 0 || v > COLS)) return m;
    const one = { rf: R[1], r: R[0], cf: C[1], c: C[0] }, two = { rf: R[3], r: R[2], cf: C[3], c: C[2] };
    return head + name(one, one.c, one.r) + (one.r === two.r && one.c === two.c && one.rf === two.rf && one.cf === two.cf ? '' : ':' + name(two, two.c, two.r));
  });
}
// a range over several tabs written without quotes, as Jan:Mar!B2
const THREE = new RegExp(`(?<![\\w.\\p{L}\\p{N}$\\u0002!'])(${ID}):(${ID})!`, 'gu');
// the intersection of two ranges on the same tab, written with a space between them: B2:B3 B3:B4 reads B3.
// Repair 23: worked out at the cell that holds the formula. A shared formula copied down from C2 reads B$2:B2 B$2:B3 at C2 but B$2:B3 B$2:B4 at C3, so each side is
// first moved to that cell and then intersected, and the answer is written with $ signs so it isn't moved again. The two sides may name their tab differently
// ('East'!, East! or none). Only where one text stands for many cells at once (a name, or a rule over an area read in one go) are the $ signs kept as the text has them
// repair 24: a whole column (B:B) or row (3:3) may be a side too
const SIDE = `(?:\\u0001\\d+\\u0002!|${ID}!)?(?:${CELL}(?::${CELL})?|\\$?[A-Z]{1,3}:\\$?[A-Z]{1,3}|\\$?\\d+:\\$?\\d+)`, MEET = new RegExp(`(?<![\\w.\\p{L}\\p{N}$:\\u0002])(${SIDE})\\s+(${SIDE})(?![\\w.\\p{L}\\p{N}(!:])`, 'gu');
function meet(x, y, d, tabOf) { // d: [rows, columns] the formula is moved by, or null when the text stands for many cells
  const part = s => { const at = s.lastIndexOf('!'), x = s.slice(at + 1), head = s.slice(0, at + 1), col = /^(\$?)([A-Z]{1,3}):(\$?)([A-Z]{1,3})$/i.exec(x), row = /^(\$?)(\d+):(\$?)(\d+)$/.exec(x);
    if (col) return { head, a: { cf: col[1], c: colNo(col[2]), rf: '$', r: 0 }, b: { cf: col[3], c: colNo(col[4]), rf: '$', r: ROWS } }; // B:B is B$1:B$1048576
    if (row) return { head, a: { cf: '$', c: 0, rf: row[1], r: +row[2] - 1 }, b: { cf: '$', c: COLS, rf: row[3], r: +row[4] - 1 } }; // 3:3 is $A3:$XFD3
    const [a, b = a] = x.split(':').map(corner); return { head, a, b } }, p = part(x), q = part(y);
  if (!p.a || !p.b || !q.a || !q.b) return null;
  const tp = tabOf(p.head), tq = tabOf(q.head); if (typeof tp !== 'string' || typeof tq !== 'string' || low(tp) !== low(tq)) return null;
  if (!d && [p.a, p.b].some((c, i) => c.cf !== [q.a, q.b][i].cf || c.rf !== [q.a, q.b][i].rf)) return null;
  const go = c => d ? { cf: '$', rf: '$', c: c.cf ? c.c : c.c + d[1], r: c.rf ? c.r : c.r + d[0] } : c;
  [p.a, p.b, q.a, q.b] = [p.a, p.b, q.a, q.b].map(go);
  if ([p.a, p.b, q.a, q.b].some(c => c.r < 0 || c.c < 0 || c.r > ROWS || c.c > COLS)) return ' 0 '; // moved off the sheet: #REF!, which reads nothing
  const r0 = Math.max(Math.min(p.a.r, p.b.r), Math.min(q.a.r, q.b.r)), r1 = Math.min(Math.max(p.a.r, p.b.r), Math.max(q.a.r, q.b.r)), c0 = Math.max(Math.min(p.a.c, p.b.c), Math.min(q.a.c, q.b.c)), c1 = Math.min(Math.max(p.a.c, p.b.c), Math.max(q.a.c, q.b.c));
  return r0 > r1 || c0 > c1 ? ' 0 ' : p.head + name(p.a, c0, r0) + (r1 > r0 || c1 > c0 ? ':' + name(p.b, c1, r1) : ''); // no shared cell is #NULL!: it reads nothing
}
const low = s => s.toLowerCase();
export function reach(zip, main, sheets) { // sheets: [{ name, path, cells }] in the workbook's order
  const out = { all: false, boxes: [] }, all = () => { out.all = true }, low = s => s.toLowerCase(), byName = new Map(sheets.map(s => [low(s.name), s]));
  const names = new Map(), wb = zip.tree(main);
  for (const x of kids(kid(wb, 'definedNames'), 'definedName')) { const k = low(x.a.name || ''), at = x.a.localSheetId; if (!k) continue; if (!names.has(k)) names.set(k, []); names.get(k).push({ at: at === undefined ? null : sheets[+at]?.name ?? '?', f: own(x) }) }
  const tables = new Map(), tops = new Map(), mine = [];
  for (const s of sheets) for (const t of rels(zip, s.path).values()) if (t.type === 'table' && zip.has(t.path)) { const top = zip.tree(t.path), m = /^\$?([A-Z]{1,3})\$?(\d+)(?::\$?([A-Z]{1,3})\$?(\d+))?$/i.exec(top.a.ref || ''); if (!m) { all(); continue } const box = { s: low(s.name), r0: +m[2] - 1, r1: +(m[4] || m[2]) - 1, c0: colNo(m[1]), c1: colNo(m[3] || m[1]) }; tables.set(low(top.a.displayName || top.a.name || ''), box); tops.set(low(top.a.displayName || top.a.name || ''), { top, sheet: s.name }); mine.push({ top, box, sheet: s.name }) }
  // one formula's text, read where it stands: sheet, how far its cell lies from the cell that wrote it (d), how many rows and columns it is copied over (h, w)
  // the tabs from one end of a 3-D range to the other, in the workbook's order, as Excel reads Jan:Mar!B2 (repair 22). Null when an end isn't a tab of this workbook
  const over = (a, b) => { const i = sheets.findIndex(s => low(s.name) === low(a)), j = sheets.findIndex(s => low(s.name) === low(b)); return i < 0 || j < 0 ? null : sheets.slice(Math.min(i, j), Math.max(i, j) + 1).map(s => s.name) };
  const read = (f, at, deep = 0) => {
    if (out.all) return; if (deep > 30) return all();
    const quoted = []; let bad = false; const mark = l => { if (!l) bad = true; quoted.push(l || []); return `\u0001${quoted.length - 1}\u0002!` };
    // repair 23: a quoted tab name is read before anything else, outside strings, so 'May "24"'!B4 or 'OFFSET(A1,1,1)'!B3 is only a tab's name
    const tabName = n => { n = n.replace(/''/g, "'"); return /^[^[\]]*:[^[\]]*$/.test(n) ? mark(over(...n.split(':'))) : mark(n) };
    const unquote = s => { let o = '', i = 0; while (i < s.length) { const q = s[i]; if (q !== '"' && q !== "'") { o += q; i++; continue }
      let j = i + 1; while (j < s.length && !(s[j] === q && s[j + 1] !== q)) j += s[j] === q ? 2 : 1;
      if (q === "'" && s[j + 1] === '!') { o += tabName(s.slice(i + 1, j)); i = j + 2 } else { o += s.slice(i, j + 1); i = j + 1 } } return o };
    const pos = at.rel === 'all' || (at.h || 1) * (at.w || 1) > 1 ? null : at.d || [0, 0];
    // repair 25, reader 27's W422: SUMIF and AVERAGEIF add or average a range as big as the range they test, starting at the top left cell of the range written
    // third, whatever its size: SUMIF(A2:A3,"MA",B2) adds B2:B3. LOOKUP with three arguments reads its result the same way. So that range is held at the size
    // of the range tested, worked out where the formula stands. When the size can't be read from the text, everything from that top left cell to the end of
    // the tab is held; when the top left cell can't be read, the whole workbook is
    const split = s => { const out = []; let d = 0, q = false, from = 0; for (let i = 0; i < s.length; i++) { const c = s[i]; if (q) { if (c === '"') q = false; continue }
        if (c === '"') q = true; else if ('([{'.includes(c)) d++; else if (')]}'.includes(c)) { if (--d < 0) return null } else if (c === ',' && !d) { out.push(s.slice(from, i)); from = i + 1 } } out.push(s.slice(from)); return d || q ? null : out };
    const implied = t => {
      const at0 = at.d || [0, 0], ends = [at0, [at0[0] + (at.h || 1) - 1, at0[1] + (at.w || 1) - 1]];
      const plain = new RegExp(`^((?:\\u0001\\d+\\u0002|${ID})!)?(?:(\\$?)([A-Z]{1,3})(\\$?)(\\d+)(?::(\\$?)([A-Z]{1,3})(\\$?)(\\d+))?|(\\$?)([A-Z]{1,3}):(\\$?)([A-Z]{1,3})|(\\$?)(\\d+):(\\$?)(\\d+))$`, 'iu');
      const area = s => { s = s.trim(); if (!plain.test(s) && new RegExp(`^${ID}$`, 'u').test(s) && !/^(TRUE|FALSE)$/i.test(s)) { const list = names.get(low(s)) || [], hit = list.find(x => x.at !== null && low(x.at) === low(at.sheet || '')) || list.find(x => x.at === null); if (!hit) return null; s = unquote(hit.f).trim(); if (!/^\u0001\d+\u0002!|^[^!]+!/.test(s)) return null }
        const m = plain.exec(s); if (!m) return null; const head = m[1] || '';
        if (m[3]) return { head, a: { cf: m[2], c: colNo(m[3]), rf: m[4], r: +m[5] - 1 }, b: m[7] ? { cf: m[6], c: colNo(m[7]), rf: m[8], r: +m[9] - 1 } : { cf: m[2], c: colNo(m[3]), rf: m[4], r: +m[5] - 1 } };
        if (m[11]) return { head, a: { cf: m[10], c: colNo(m[11]), rf: '$', r: 0 }, b: { cf: m[12], c: colNo(m[13]), rf: '$', r: ROWS } };
        return { head, a: { cf: '$', c: 0, rf: m[14], r: +m[15] - 1 }, b: { cf: '$', c: COLS, rf: m[16], r: +m[17] - 1 } } };
      const size = g => { let h = 0, w = 0; for (const d of ends) { const [a, b] = [g.a, g.b].map(x => ({ r: x.rf ? x.r : x.r + d[0], c: x.cf ? x.c : x.c + d[1] })); h = Math.max(h, Math.abs(a.r - b.r) + 1); w = Math.max(w, Math.abs(a.c - b.c) + 1) } return [h, w] };
      // repair 26, reader 28's W501 and W502: a table reference such as Codes[[#Headers],[MA]] has commas inside its brackets, so brackets are counted like
      // parentheses when the arguments are split, and a ' inside brackets keeps the next character as text. When the split still isn't certain, everything is held
      // the size of a table reference, as rows and columns, read from the table itself; null when the page can't be sure
      // repair 27, reader 29's W601: where a table reference lies on its tab, read from the table itself: its tab and its first and last rows and columns.
      // Header rows come first, then the data rows, then the totals rows; a choice of them that isn't one block, [#This Row] or [@col], or a column the table
      // doesn't have, gives null: the page can't be sure
      const tref = s => { const m = new RegExp(`^\\s*(${ID})?\\[(.*)\\]\\s*$`, 'u').exec(s); if (!m) return null; const k = m[1] ? low(m[1]) : null, own = k ? tops.get(k) : mine.find(x => x.box === at.table), box = k ? tables.get(k) : at.table; if (!box || !own) return null;
        const top = own.top, hdr = top.a.headerRowCount === undefined ? 1 : +top.a.headerRowCount, tot = +(top.a.totalsRowCount || 0), cols = kids(kid(top, 'tableColumns'), 'tableColumn').map(c => low(c.a.name || ''));
        if (!Number.isInteger(hdr) || !Number.isInteger(tot) || hdr < 0 || tot < 0) return null;
        const parts = [], body = m[2]; if (/^[^[\]]*$/.test(body)) parts.push(body); else { const re = /\[((?:[^'\]]|'.)*)\]|(,|:)|(\s+)/gy; let x; re.lastIndex = 0; while (re.lastIndex < body.length) { if (!(x = re.exec(body))) return null; if (x[1] !== undefined) parts.push(x[1]); else if (x[2] === ':') parts.push(':') } }
        // repair 28, reader 30's W703, W724 and W726: a column's name is matched as written, spaces included: [ Qty] is the column " Qty", not "Qty".
        // Excel's help calls a space just inside a bracket room to read, so where the name without its outer spaces is another column of the table, the range read
        // starts at either column and both are held. A name the table doesn't have holds the whole workbook, as before; no neighbouring name is tried
        const spec = parts.filter(p => p.trim().startsWith('#')).map(p => low(p.trim())), names = parts.filter(p => !p.trim().startsWith('#')).map(p => p === ':' ? p : low(p.replace(/'(.)/g, '$1')));
        const which = n => [...new Set([cols.indexOf(n), cols.indexOf(n.trim())])].filter(i => i >= 0);
        // repair 28, reader 30's W719: Excel writes a name with a comma, colon, period, bracket, #, quote mark, brace, $, ^, &, *, +, =, -, <, > or / inside a second
        // pair of brackets. Written without them, as Codes[CHOOSE(1,ZIP,Qty)], the page can't be sure what Excel reads, so the whole workbook is held
        if (/^[^[\]]*$/.test(body) && !body.trim().startsWith('#') && /[\t\n\r,:.[\]#'"{}$^&*+=\-<>/]/.test(body)) return null;
        const blocks = { '#headers': [box.r0, box.r0 + hdr - 1], '#data': [box.r0 + hdr, box.r1 - tot], '#totals': [box.r1 - tot + 1, box.r1], '#all': [box.r0, box.r1] };
        const S = spec.length ? spec : ['#data']; if (S.some(p => !blocks[p])) return null;
        const got = S.map(p => blocks[p]).filter(([a, b]) => b >= a); if (got.length !== S.length) return null;
        got.sort((x, y) => x[0] - y[0]); for (let i = 1; i < got.length; i++) if (got[i][0] > got[i - 1][1] + 1) return null; // not one block
        const r0 = got[0][0], r1 = Math.max(...got.map(x => x[1]));
        let c0, c1, cs; if (!names.length) [c0, c1] = [box.c0, box.c1]; else if (names.length === 1) { const w = which(names[0]); if (!w.length) return null; cs = w.map(i => box.c0 + i); c0 = c1 = cs[0] } else if (names.length === 3 && names[1] === ':') { const a = which(names[0]), b = which(names[2]); if (a.length !== 1 || b.length !== 1) return null; const [i, j] = [a[0], b[0]]; [c0, c1] = [box.c0 + Math.min(i, j), box.c0 + Math.max(i, j)] } else return null;
        return { sheet: own.sheet, r0, r1, c0, c1, cs: cs || [c0] } };
      const IMP = /(?<![\w.\p{L}\p{N}])(?:_xlfn\.)?(SUMIF|AVERAGEIF|LOOKUP)\s*\(/giu, starts = [...t.matchAll(IMP)].reverse();
      for (const m of starts) {
        const open = m.index + m[0].length, args = [], from0 = []; let depth = 0, sq = 0, from = open, i = open;
        for (; i < t.length; i++) { const ch = t[i];
          if (sq) { if (ch === "'") i++; else if (ch === '[') sq++; else if (ch === ']') sq--; continue }
          if (ch === '[') sq++; else if (ch === ']') return all(), t; else if (ch === '(' || ch === '{') depth++; else if (ch === ')' || ch === '}') { if (!depth) break; depth-- } else if (ch === ',' && !depth) { args.push(t.slice(from, i)); from0.push(from); from = i + 1 } }
        if (i >= t.length) return all(), t; args.push(t.slice(from, i)); from0.push(from);
        if (args.length > 3) return all(), t; // SUMIF, AVERAGEIF and LOOKUP take at most three: more means the split went wrong
        if (args.length !== 3) continue;
        const sumif = !/LOOKUP/i.test(m[1]), [test, res] = sumif ? [args[0], args[2]] : [args[1], args[2]];
        if (/^\s*[\d.+-]*\s*$/.test(res)) continue; // a number: nothing to read
        // repair 26, reader 28's W504 to W507: the range read starts at the top left cell of the range written, after both of its ends have moved to where the
        // formula stands. When both ends move alike along a side, the top left one is the same wherever the formula is copied. When one end is fixed and the other
        // moves, a formula in one cell is worked out at that cell; one text standing for many cells keeps a range from each end, as before
        const pick = (p, q, k) => { const [u, v, f, g2] = k === 'r' ? [p.r, q.r, p.rf, q.rf] : [p.c, q.c, p.cf, q.cf]; if (f === g2) return [[Math.min(u, v), f]]; if (pos) { const d = pos[k === 'r' ? 0 : 1], x = Math.min(u + (f ? 0 : d), v + (g2 ? 0 : d)); return x < 0 ? null : [[x, '$']] } return [[u, f], [v, g2]] };
        // repair 27, reader 29's W601: a table reference as the result range starts at its own first cell, like any other range. Two columns of one table
        // aren't always lined up: Codes[[#All],[State]] starts at the header row and Codes[ZIP] below it, so the range read runs one row past the table
        // repair 28, reader 30's W711: (B4) is B4. A CHOOSE whose choice the text can't settle, as CHOOSE(D1,B2,B4), may start at any of its ranges, so a range
        // is held from each (reader 30's advice); one that isn't a plain range or a table reference holds the whole workbook, as before
        const one = x => { x = unwrap(x); if (/^(?:\u0001\d+\u0002!)?\u0003/.test(x) || /\[/.test(x)) { const y = tref(x); if (!y) return null; return { head: mark(y.sheet), R: [[y.r0, '$']], C: y.cs.map(c => [c, '$']) } }
          const g = area(x); if (!g) return null; const R = pick(g.a, g.b, 'r'), C = pick(g.a, g.b, 'c'); return { head: g.head, R: R || [], C: C || [] } };
        const ch = /^(?:_xlfn\.)?CHOOSE\s*\(([\s\S]*)\)$/i.exec(unwrap(res)), alts = ch ? (q => q && q.slice(1))(split(ch[1])) : [res], starts = alts ? alts.map(one) : [null];
        if (!starts.length || starts.includes(null)) return all(), t;
        const test0 = unwrap(test), g = area(test0), tt = !g && /\[/.test(test0) ? tref(test0) : null, [h, w] = g ? size(g) : tt ? [tt.r1 - tt.r0 + 1, tt.c1 - tt.c0 + 1] : [ROWS + 1, COLS + 1];
        const boxes = []; for (const r of starts) for (const [rr, rf] of r.R) for (const [cc, cf] of r.C) { const c2 = cc + w - 1, r2 = rr + h - 1;
          boxes.push(`${r.head}${name({ cf, rf }, cc, rr)}:${name({ cf: c2 >= COLS ? '$' : cf, rf: r2 >= ROWS ? '$' : rf }, Math.min(COLS, c2), Math.min(ROWS, r2))}`) }
        if (!boxes.length) continue; // every start moved off the tab: #REF!, which reads nothing more; the range stays as written and is read as written
        // an end past the edge of the tab stops at the edge, and stays there wherever the formula is copied
        // SUMIF and AVERAGEIF read only that range, so it takes the place of the range written (W506); LOOKUP may read its result range sideways, so both stay
        // repair 29, reader 31's W801 to W805: the choice of a CHOOSE that isn't settled is read too. Which range is added depends on the cells it reads (ISNUMBER(B6),
        // B6=2165, LEN(B2)), so they are held like any other input. It stays in the text as one more argument and is read with the rest; it is not a result range
        const sel = ch ? (q => q ? q[0] : null)(split(ch[1])) : null;
        t = sumif ? t.slice(0, from0[2]) + boxes.join(',') + (sel === null ? '' : ',(' + sel + ')') + t.slice(i) : t.slice(0, i) + ',' + boxes.join(',') + t.slice(i);
      }
      return t;
    };
    // repair 28, reader 30's W724 to W726: what stands inside a table reference's brackets is a column's name, never a formula. Codes[[CHOOSE(1,C2,B2)]] names the
    // column headed CHOOSE(1,C2,B2), so each bracket is set aside, outside strings, before calls are worked out, and put back after strings are read
    const kept = [], keep = s => { let o = '', i = 0; while (i < s.length) { const ch = s[i];
        if (ch === '"') { let j = i + 1; while (j < s.length && !(s[j] === '"' && s[j + 1] !== '"')) j += s[j] === '"' ? 2 : 1; o += s.slice(i, j + 1); i = j + 1; continue }
        if (ch !== '[') { o += ch; i++; continue }
        let d = 0, j = i; for (; j < s.length; j++) { if (s[j] === "'") { j++; continue } if (s[j] === '[') d++; else if (s[j] === ']' && !--d) break }
        if (j >= s.length) { o += s.slice(i); break } kept.push(s.slice(i, j + 1)); o += `\u0003${kept.length - 1}\u0004`; i = j + 1 } return o },
      back = s => s.replace(/\u0003(\d+)\u0004/g, (m, k) => kept[+k]);
    // repair 28, reader 30's W718: INDEX(Start,2), where the workbook names Start as one fixed range on one tab ($ before every row and column), reads that range
    const named = s => { const list = names.get(low(s)) || [], hit = list.find(x => x.at !== null && low(x.at) === low(at.sheet || '')) || list.find(x => x.at === null); if (!hit) return null;
      const v = unquote(hit.f).trim().replace(/^=/, ''), k = v.lastIndexOf('!'); return k > 0 && PLAIN.test(v) && v.slice(k + 1).split(':').every(e => /^\$[A-Z]{1,3}\$\d+$/i.test(e)) ? v : null };
    let t = back(unquote(literal(keep(unquote(String(f))), pos, named)).replace(/"(?:[^"]|"")*"/g, '0').replace(ERRS, '0'));
    t = t.replace(THREE, (m, a, b) => mark(over(a, b)));
    if (/\[\d+\]/.test(t) || bad || quoted.some(n => typeof n === 'string' && /[[\]]/.test(n))) return all(); // another workbook, or a range over tabs this workbook doesn't hold
    if (new RegExp(MEET.source, 'u').test(t)) { // two ranges with only a space between them read the cells they share, worked out at each cell the formula stands in
      const n = (at.h || 1) * (at.w || 1), d0 = at.d || [0, 0];
      if (at.rel !== 'all' && n > 1) { if (n > 4096) return all(); for (let i = 0; i < n && !out.all; i++) read(f, { ...at, h: 1, w: 1, d: [d0[0] + Math.floor(i / (at.w || 1)), d0[1] + i % (at.w || 1)] }, deep); return }
      const tabOf = h => h ? (h.startsWith('\u0001') ? quoted[+h.slice(1, -2)] : h.slice(0, -1)) : at.sheet;
      for (let i = 0, was; i < 12 && was !== t; i++) { was = t; t = t.replace(MEET, (m, a, b) => meet(a, b, at.rel === 'all' ? null : d0, tabOf) ?? m) } // repair 24: B2:B4 B3:B4 B2:B3 is met pair by pair until one box is left
    }
    t = implied(t); if (out.all) return;
    // a reference into an Excel table reaches the whole table
    t = t.replace(new RegExp(`(${ID})?\\[(?:[^[\\]']|'.|\\[(?:[^\\]']|'.)*\\])*\\]`, 'gu'), // repair 26: ' keeps the next character, so [Size '[cm']] is one column
       (m, n) => { const b = n ? tables.get(low(n)) : at.table; if (!b) all(); else out.boxes.push(b); return ' 0 ' });
    if (out.all) return; if (/[[\]]/.test(t)) return all();
    const tab = p => p === undefined ? at.sheet : p.startsWith('\u0001') ? quoted[+p.slice(1, -1)] : p;
    const end = (r, rr, c, cc) => { // one end of a range: [row from, row to, column from, column to]
      const R = r === null ? null : +r - 1, C = c === null ? null : colNo(c); if (R !== null && (R < 0 || R > ROWS) || C !== null && C > COLS) return null;
      const move = (v, fixed, d, span) => { if (v === null) return [null, null]; if (fixed) return [v, v]; if (at.rel === 'all') { all(); return [v, v] } return [v + (d || 0), v + (d || 0) + Math.max(0, span - 1)] };
      return [...move(R, rr, at.d?.[0], at.h || 1), ...move(C, cc, at.d?.[1], at.w || 1)];
    };
    const box = (p, a, b) => { if (!a || !b) return all(); const s0 = tab(p); for (const s of Array.isArray(s0) ? s0 : [s0]) { if (out.all) return; if (s !== '*' && s !== undefined && s !== null && !byName.has(low(s))) return all(); const rs = [a[0], a[1], b[0], b[1]].filter(v => v !== null), cs = [a[2], a[3], b[2], b[3]].filter(v => v !== null); out.boxes.push({ s: s == null ? '*' : low(s), r0: rs.length ? Math.max(0, Math.min(...rs)) : 0, r1: rs.length ? Math.max(...rs) : ROWS, c0: cs.length ? Math.max(0, Math.min(...cs)) : 0, c1: cs.length ? Math.max(...cs) : COLS }) } };
    t = t.replace(REF, (m, p, a1, c1, b1, r1, a2, c2, b2, r2, ca, cA, cb, cB, ra, rA, rb, rB, id, call) => {
      if (c1) box(p, end(r1, b1, c1, a1), end(r2 ?? r1, r2 ? b2 : b1, c2 ?? c1, c2 ? a2 : a1));
      else if (cA) box(p, end(null, false, cA, ca), end(null, false, cB, cb));
      else if (rA) box(p, end(rA, ra, null, false), end(rB, rb, null, false));
      else if (id) {
        if (/^(TRUE|FALSE)$/i.test(id) && p === undefined && !call) return ' 0 ';
        const list = names.get(low(id)) || [], s = tab(p), hit = typeof s === 'string' || s === undefined ? list.find(x => x.at !== null && s && low(x.at) === low(s)) || (p === undefined ? list.find(x => x.at === null) : null) : null;
        // a name called like a function, as ZipLen() for a LAMBDA the workbook defines, reads what its definition reads (repair 22). A function of Excel's own reads only its arguments
        if (call) { if (hit) read(hit.f, { sheet: hit.at ?? (p === undefined ? at.sheet : s), rel: 'all' }, deep + 1); else if (BLIND.test(id)) all(); return ' 0 (' }
        // a name the workbook doesn't define reads nothing: Excel shows #NAME? (as for -abc typed into a CSV). A table's own name reads the whole table
        if (!hit) { const tb = p === undefined && tables.get(low(id)); if (tb) out.boxes.push(tb) } else read(hit.f, { sheet: hit.at ?? (p === undefined ? at.sheet : s), rel: 'all' }, deep + 1);
      }
      return ' 0 ';
    });
    if (/[:!\u0001\u0002]/.test(t)) all(); // a range that starts or ends in a function's result, as A1:INDEX(C:C,5), reaches cells its text doesn't name
  };
  const span = sq => { const b = String(sq || '').trim().split(/\s+/).filter(Boolean).map(x => /^\$?([A-Z]{1,3})\$?(\d+)(?::\$?([A-Z]{1,3})\$?(\d+))?$/i.exec(x)); if (!b.length || b.some(m => !m)) return null; const r = b.flatMap(m => [+m[2] - 1, +(m[4] || m[2]) - 1]), c = b.flatMap(m => [colNo(m[1]), colNo(m[3] || m[1])]); return { h: Math.max(...r) - Math.min(...r) + 1, w: Math.max(...c) - Math.min(...c) + 1 } };
  const FORMS = new Set(['formula', 'formula1', 'formula2', 'f']);
  for (const s of sheets) {
    for (const x of s.cells.values()) if (x.f !== null && x.f !== '?') read(x.f, { sheet: s.name, d: x.d });
    const top = parse(zip.text(s.path), x => x.l === 'row');
    const walk = (x, sq) => { for (const k of x.kids) { if (typeof k === 'string' || k.l === 'sheetData') continue; const here = k.a.sqref ?? k.kids.filter(z => typeof z !== 'string' && z.l === 'sqref').map(own).join(' '); const area = here ? span(here) : sq; if (FORMS.has(k.l)) read(own(k), area ? { sheet: s.name, ...area } : { sheet: s.name, rel: 'all' }); else walk(k, area) } };
    walk(top, null);
  }
  for (const { top, box, sheet } of mine) { for (const k of kids(kid(top, 'tableColumns'), 'tableColumn')) { for (const f of [...kids(k, 'calculatedColumnFormula'), ...kids(k, 'totalsRowFormula')]) read(own(f), { sheet, table: box, rel: 'all' }); if (k.a.totalsRowFunction && k.a.totalsRowFunction !== 'none') out.boxes.push(box) } }
  for (const k of zip.parts.keys()) {
    const chart = /^xl\/charts\/[^/]+\.xml$/i.test(k), draw = /^xl\/(drawings|ctrlprops)\/[^/]+\.xml$/i.test(k), pivot = /^xl\/pivotcache\/pivotcachedefinition[^/]*\.xml$/i.test(k); if (!chart && !draw && !pivot) continue;
    parse(zip.text(k), x => {
      if (chart && x.l === 'f') read(own(x), { sheet: '*' }); // a chart, a linked box or a pivot source names fixed cells, with or without $
      for (const [a, v] of Object.entries(x.a)) if (draw && /^(textlink|fmlaLink|fmlaRange|fmlaTxbx|fmlaGroup)$/i.test(a)) read(v, { sheet: '*' });
      if (pivot && x.l === 'worksheetSource') { if (x.a.name) read(x.a.name, { sheet: x.a.sheet ?? '*', rel: 'all' }); else if (x.a.sheet && x.a.ref) read(`'${x.a.sheet.replace(/'/g, "''")}'!${x.a.ref}`, { sheet: '*' }); else if (!Object.keys(x.a).some(a => a.endsWith(' id'))) all() }
      return x.d > 1;
    });
  }
  return out.all ? () => true : (s, r, c) => out.boxes.some(b => (b.s === '*' || b.s === s.toLowerCase()) && r >= b.r0 && r <= b.r1 && c >= b.c0 && c <= b.c1);
}
