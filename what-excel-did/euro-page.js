/* (c) 2026 FABROQ LLC. Terms of use: https://loaitayem.github.io/fabroq-free-tools/terms/ */
// Eleventh release: a semicolon file from a European Excel, saved with commas, points and year-first dates.
// Reads the table the page already has, says column by column what changes, asks where two readings fit, and writes nothing before that.
import { look, turn, toCsv, parts } from './euro.js';
import { readCsv, colName } from './files.js';

export const applies = file => !!file && file.kind === 'csv' && file.src.sep === ';' && !file.open && !file.ask && file.tables.length === 1;

// raw: the file's own characters, where the page read 1,23457E+10 as a number. by: the repairs the page makes, as "r,c" -> { to }
const text = (t, by, r, c, x) => { const y = by?.get(`${r},${c}`); return y ? String(y.to) : x ? x.raw ?? x.v : '' };
// pick: column -> the reading chosen. keep: the columns the person leaves as they are, an article code such as 12,50 for example
// "sep=;" in quotes above two columns, or above words alone, was taken for the heading: the next line is the heading then, unless a cell of it holds an amount or a bare number (check 51, note 7)
// a cell of a heading: words, Preis 2026 too, but no amount such as EUR 100 (check 52, note 1)
const word = x => { const v = String(x?.v ?? '').trim(); return !v || /\p{L}/u.test(v) && !parts(v) && look([v]).kind === 'none' };
const clip = s => s.length > 60 ? `${s.slice(0, 57)}…` : s;
const alone = z => !!z && z.r === 0 && /^sep=;$/i.test(z.cells[0]?.v ?? '') && !Array.from(z.cells).slice(1).some(x => x && x.v !== '');
function under(t) {
  const top = t.headRow === 0 && alone({ r: 0, cells: t.headCells }) ? { r: 0, cells: t.headCells } : t.headRow < 0 && !t.above.length && alone(t.rows[0]) ? t.rows[0] : null; if (!top) return t;
  const rows = t.rows.filter(z => z !== top), at = rows.findIndex(z => Array.from(z.cells).some(x => x && x.v !== '')), next = rows[at], head = next && Array.from(next.cells).every(word);
  return { ...t, above: [top, ...t.above], headRow: head ? next.r : -1, headCells: head ? next.cells : [], rows: head ? rows.slice(at + 1) : rows };
}
export function read(file, by, pick, keep = new Set()) {
  const t0 = under(file.tables[0]), line = z => Array.from(z.cells, (x, c) => text(t0, by, z.r, c, x)), some = z => Array.from(z.cells).some(x => x && (x.raw ?? x.v) !== ''),
    first = t0.above[0], quoted = alone(first), // "sep=;" in quotes
    t = { ...t0, above: t0.above.filter(z => some(z) && !(quoted && z === first)), rows: t0.rows.filter(some) }, rows = t.rows.map(line), top = t.above.map(line), head = t.headRow >= 0 ? line({ r: t.headRow, cells: t.headCells }) : null;
  const width = Math.max(0, ...rows.map(r => r.length)), all = [...t.above, ...(head ? [{ r: t.headRow }] : []), ...t.rows].map(z => z.r).sort((a, b) => a - b);
  const names = Array.from({ length: width }, (_, c) => (head?.[c] ?? '').trim().replace(/\s+/g, ' ')), cols = [];
  for (let c = 0; c < width; c++) {
    const list = rows.map(r => r[c] ?? ''), l = look(list); if (l.kind === 'none') continue;
    const own = names[c], twice = names.filter(x => x === own).length > 1, name = !own || t.ask1 ? `column ${colName(c)}` : `${clip(own)}${twice ? ` (column ${colName(c)})` : ''}`;
    const kept = keep.has(c) && l.kind !== 'left', how = kept ? 'point' : l.kind === 'ask' ? l.ways.includes(pick.get(c)) ? pick.get(c) : undefined : l.how, full = list.map(x => x.trim()).filter(Boolean);
    // the example with the most to see: a point and a comma, else a comma, else the first entry that changes
    const eg = l.kind === 'left' ? Array.isArray(l.odd) ? l.odd.map(clip) : l.odd && clip(l.odd) : how === undefined ? l.example : full.find(x => /\d\.\d{3},\d/.test(x)) ?? full.find(x => /\d,\d/.test(x)) ?? (l.example && turn(l.example, how) !== l.example ? l.example : full.find(x => turn(x, how) !== x)) ?? full[0];
    cols.push({ c, name, ...l, how, kept, eg, n: how === undefined ? 0 : list.filter(x => turn(x, how) !== x).length });
  }
  // the empty rows the new file leaves out: the first ones, those between, and those at the end, also a last line of nothing but separators (check 50, blocker 4)
  const lines = file.src.text.split(/\r\n|\r|\n/); if (lines.at(-1) === '') lines.pop(); let after = 0; while (after < lines.length && /^(?:(?:"")?;)*(?:"")?$/.test(lines.at(-1 - after))) after++;
  const named = quoted || /^\ufeff?sep=.(?:\r|\n)/i.test(file.src.text); // that line is no empty row. A heading such as sep=code is no such line (check 50, blocker 3)
  return { top, head, rows, cols, gaps: all.length ? all.at(-1) + 1 - all.length + after - (named ? 1 : 0) : 0, named };
}
export const open = r => r.cols.filter(c => c.kind === 'ask' && c.how === undefined);
export function write(r) {
  if (open(r).length) throw new Error('open');
  const hows = new Map(r.cols.filter(c => c.how !== undefined).map(c => [c.c, c.how])), rows = [...r.top, ...(r.head ? [r.head] : []), ...r.rows.map(z => z.map((x, c) => hows.has(c) ? turn(x, hows.get(c)) : x))], out = toCsv(rows);
  // the new file is read back before it is handed over: the same rows, the same cells
  const back = readCsv(out, 'new.csv', false, ','), t = back.ok && back.tables[0], got = t ? [...t.above, ...(t.headRow >= 0 ? [{ cells: t.headCells }] : []), ...t.rows].map(z => Array.from(z.cells, x => x?.raw ?? x?.v ?? '')) : [];
  if (JSON.stringify(got) !== JSON.stringify(rows)) throw new Error('proof');
  return new TextEncoder().encode(out);
}
