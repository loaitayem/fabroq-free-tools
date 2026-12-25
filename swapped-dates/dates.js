/* (c) 2026 FABROQ LLC. Terms of use: https://loaitayem.github.io/fabroq-free-tools/terms/ */
// Finds dates whose day and month Excel exchanged, and dates it left as text. No network, no library.
import { unzip, rels, styles, readSheet, attr, tag, opens, texts, at, colName, colNo, rezip } from './book.js';

const DAY = 86400000, ZERO = Date.UTC(1899, 11, 30);
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const days = (y, m, d) => { const t = Date.UTC(y, m - 1, d), x = new Date(t); return m >= 1 && m <= 12 && x.getUTCDate() === d && x.getUTCMonth() === m - 1 ? Math.round((t - ZERO) / DAY) : null; };
export const parts = n => { const x = new Date(ZERO + Math.floor(n) * DAY); return { y: x.getUTCFullYear(), m: x.getUTCMonth() + 1, d: x.getUTCDate() }; };
export const words = n => { const p = parts(n); return `${p.d} ${MON[p.m - 1]} ${p.y}`; };
export const monthName = n => { const p = parts(n); return `${new Date(Date.UTC(p.y, p.m - 1, 1)).toLocaleString('en', { month: 'long', timeZone: 'UTC' })} ${p.y}`; };
export const iso = v => { const n = Math.round(v * 86400) / 86400, p = parts(n + 1e-7), s = Math.round((n - Math.floor(n + 1e-7)) * 86400), z = x => String(x).padStart(2, '0'); return `${p.y}-${z(p.m)}-${z(p.d)}` + (s ? ` ${z(s / 3600 | 0)}:${z((s / 60 | 0) % 60)}:${z(s % 60)}` : ''); };
const swap = n => { const p = parts(n), s = days(p.y, p.d, p.m); return s === null ? null : s + (n - Math.floor(n)); };

const SHAPE = /^\s*(\d{1,2})([\/.-])(\d{1,2})\2(\d{4}|\d{2})(?:,?[ T\u00a0\u202f]+(\d{1,2}):(\d{2})(?::(\d{2})(?:[.,]\d+)?)?\s*([ap])?\.?m?\.?)?\s*$/i;
export function readText(s) { // "14/04/2026 09:30" -> what it is with the day first and with the month first
  if (s.length > 40) return null;
  const m = SHAPE.exec(s.replace(/[٠-٩]/g, c => c.charCodeAt(0) - 0x660).replace(/[۰-۹]/g, c => c.charCodeAt(0) - 0x6f0)); if (!m) return null;
  const a = +m[1], b = +m[3], y = m[4].length === 4 ? +m[4] : +m[4] + (+m[4] < 50 ? 2000 : 1900); if (y < 1901 || y > 2200) return null;
  let h = +(m[5] || 0); if (m[8]) h = h % 12 + (/p/i.test(m[8]) ? 12 : 0); if (h > 23 || +(m[6] || 0) > 59 || +(m[7] || 0) > 59) return null;
  const t = (h * 3600 + +(m[6] || 0) * 60 + +(m[7] || 0)) / 86400, dm = days(y, b, a), md = days(y, a, b);
  return dm === null && md === null ? null : { a, b, y, sep: m[2], zero: m[1][0] === '0' || m[3][0] === '0', short: m[4].length === 2, time: !!m[5], dm: dm === null ? null : dm + t, md: md === null ? null : md + t };
}

/* One run of dates in one column. items: { r, date } for a real Excel date, { r, text, raw } for a date kept as text.
   kind: swapped   Excel exchanged day and month in the real dates and kept the rest as text;
                   `half`: it exchanged those it could and read the rest rightly, so none is text
         text      every date is text; the order is proven
         ask       the file alone cannot settle it; `choices` says what each answer means
         both      day-first and month-first dates together
         mixed     real dates after the 12th stand beside such text, so more than one source */
export function judge(items, csv = false) {
  const T = items.filter(i => i.text), D = items.filter(i => !i.text);
  if (items.length < 2) return null;
  if (T.length && T.every(i => i.text.a === i.text.b)) return null; // 04/04/2026 is the same day either way
  const firsts = new Set(T.map(i => i.text.a)), lasts = new Set(T.map(i => i.text.y));
  if (T.length > 4 && T.every(i => i.text.short) && firsts.size <= 2 && lasts.size > firsts.size) return null; // 26-04-12 is a year first
  if (T.length && T.every(i => i.text.short && i.text.b <= 12 && i.text.y % 100 <= 31 && i.text.sep !== '/') && lasts.size > firsts.size && Math.max(...firsts) - Math.min(...firsts) < 6) return null;
  const onlyDM = T.filter(i => i.text.md === null), onlyMD = T.filter(i => i.text.dm === null), open = T.filter(i => i.text.dm !== null && i.text.md !== null && i.text.a !== i.text.b);
  const high = D.filter(i => parts(i.date).d > 12), low = D.filter(i => { const p = parts(i.date); return p.d <= 12 && p.d !== p.m; });
  const res = (kind, x = {}) => ({ kind, T, D, low, high, open, order: onlyDM.length ? 'dm' : onlyMD.length ? 'md' : null, csv, ...x });
  if (T.length && T.every(i => i.text.sep === '.') && !onlyDM.length && (onlyMD.length || T.every(i => i.text.short && !i.text.zero))) return null; // 1.14.25 is a version number: with dots the day comes first
  if (onlyDM.length && onlyMD.length) return res('both', { dm: onlyDM, md: onlyMD });
  if (T.length) {
    const order = onlyDM.length ? 'dm' : onlyMD.length ? 'md' : null;
    if (!order) return open.length ? res('ask', { about: 'text' }) : D.length ? null : res('text', { order: 'dm' });
    if (!D.length) return res('text');
    if (!low.length) return high.length ? res('mixed') : res('text');
    const real = T.map(i => i.text[order]).filter(v => v !== null), lo = Math.min(...real) - 31, hi = Math.max(...real) + 31, away = f => low.filter(i => { const v = f(i.date); return v < lo || v > hi; }).length;
    const now = away(v => v), then = away(swap), x = { now, then }, pure = !high.length && T.every(i => i.text[order === 'dm' ? 'md' : 'dm'] === null);
    if (T.some(i => i.text.sep === '.')) return pure ? res('ask', { about: 'dates', ...x }) : res('mixed');
    if (!pure) return now - then > 1 && then <= now / 5 ? res('ask', { about: 'dates', stray: true, ...x }) : res('mixed');
    // Without a question only when a sound list could hardly look like this: not one date each month, and enough dates to go by
    if (T.length > 1 && !monthly(D) && then <= now / 10 && now > 4 && now >= low.length / 3) return res('swapped', x);
    const all = f => { let up = 0, down = 0, p = null; for (const i of items) { const v = i.text ? i.text[order] : f(i.date); if (p !== null && v > p) up++; if (p !== null && v < p) down++; p = v; } return Math.min(up, down); }, a = all(v => v), b = all(v => swap(v) ?? v);
    if (T.length > 2 && D.length > 7 && a > 5 && b <= a / 10) return res('swapped', { ...x, a, b });
    return res('ask', { about: 'dates', ...x });
  }
  const turns = f => { let up = 0, down = 0; for (let i = 1; i < D.length; i++) { const x = f(D[i].date) - f(D[i - 1].date); if (x > 0) up++; if (x < 0) down++; } return Math.min(up, down); };
  const a = turns(v => v), b = turns(v => swap(v) ?? v);
  if (high.length) { // exchanged up to the 12th and right after it: only the order, or the stretch of time, shows it
    if (high.length < 3) return low.length > 3 && a > 2 && b === 0 ? res('ask', { about: 'dates', half: true, tidy: true, out: 0 }) : null;
    if (low.length < 2) return null;
    if (high.length > 7 && (a > 2 && b === 0 || a > 5 && b <= a / 10)) return res('swapped', { half: true, a, b });
    const hs = high.map(i => i.date), lo = Math.min(...hs) - 15, hi = Math.max(...hs) + 15, away = f => low.filter(i => { const v = f(i.date); return v < lo || v > hi; }).length, now = away(v => v);
    return a > 1 && b === 0 || now > 2 && (low.length / D.length) ** now < .005 && away(swap) === 0 ? res('ask', { about: 'dates', half: true, tidy: b === 0, out: now }) : null;
  }
  if (D.length < 6 || D.length < 8 && (a < 3 || b) || !low.length || new Set(D.map(i => parts(i.date).d)).size < 3) return null;
  return b < a && a > 2 && b <= a / 3 ? res('ask', { about: 'dates', tidy: true, a, b }) : null;
}
const monthly = D => { // one date a month on the same day, as bills and month reports have
  const p = D.map(i => parts(i.date)), k = p.map(x => x.y * 12 + x.m), up = k.slice(1).map((x, i) => x - k[i]);
  return p.every(x => x.d === p[0].d) && (p[0].d === 1 || up.every(x => x === 1) || up.every(x => x === -1));
};
// What every cell should be. answer (for "ask"): 'dm' | 'md' for text, 'swap' | 'keep' for real dates
export function right(j, answer) {
  const order = j.order || (answer === 'md' ? 'md' : answer === 'dm' ? 'dm' : null), sw = j.kind === 'swapped' || answer === 'swap', out = [];
  if (j.kind === 'both') return out;
  for (const i of [...j.T, ...j.D].sort((a, b) => a.r - b.r)) {
    if (i.text) { const v = i.text.dm !== null && i.text.md !== null && i.text.a === i.text.b ? i.text.dm : order ? i.text[order] : null; if (v !== null) out.push({ r: i.r, was: null, raw: i.raw, v, time: i.text.time }); }
    else { const v = sw ? swap(i.date) ?? i.date : i.date; out.push({ r: i.r, was: i.date, v, time: i.date % 1 !== 0 }); }
  }
  return out;
}

function blocks(byCol) { // runs of dates in a column, parted where more than three rows hold none
  const out = [];
  for (const [c, list] of byCol) {
    list.sort((a, b) => a.r - b.r); const runs = [];
    for (const i of list) { const run = runs[runs.length - 1]; if (run && i.r - run[run.length - 1].r < 5) run.push(i); else runs.push([i]); }
    const stop = run => run.every(i => !i.text && parts(i.date).d < 13), past = run => run.every(i => i.text && (i.text.dm === null || i.text.md === null));
    for (let k = 1; k < runs.length; k++) { // a subtotal or notes between the dates that stop at the 12th and the text ones after it
      const [x, y] = [runs[k - 1], runs[k]]; if (y[0].r - x[x.length - 1].r < 31 && (stop(x) && past(y) || past(x) && stop(y))) runs.splice(--k, 2, [...x, ...y]);
    }
    for (const run of runs) out.push([c, run]);
  }
  return out;
}
const readIso = s => { const m = /^(\d{4})-(\d\d)-(\d\d)(?:T(\d\d):(\d\d)(?::(\d\d(?:\.\d+)?))?)?Z?$/.exec(String(s).trim()), d = m && days(+m[1], +m[2], +m[3]); return d ? d + (+(m[4] || 0) * 3600 + +(m[5] || 0) * 60 + +(m[6] || 0)) / 86400 : null; };
const push = (m, k, v) => m.has(k) ? m.get(k).push(v) : m.set(k, [v]);

export function checkBook(bytes) {
  const b = bytes, u8 = [0xd0, 0xcf, 0x11, 0xe0];
  if (u8.every((x, i) => b[i] === x)) return { ok: false, why: 'This is an old .xls file, or it has a password. Open it in Excel, save it as .xlsx without a password, and try that.' };
  const zip = unzip(b); if (!zip) return { ok: false, why: 'It is not an Excel or CSV file.' };
  const root = [...rels(zip, '').values()].find(x => x.type === 'officeDocument'), main = root ? root.path : 'xl/workbook.xml', wb = zip.text(main);
  if (!wb) return { ok: false, why: zip.has('content.xml') || zip.has('index.zip') ? 'It is not an Excel file. Export it as .xlsx and try that.' : 'It is not an .xlsx file. If it is an .xlsb, save it as .xlsx first.' };
  const rel = rels(zip, main), find = t => [...rel.values()].find(x => x.type === t)?.path, st = styles(zip, find('styles')), sst = find('sharedStrings'), strings = [];
  if (sst) for (const m of (zip.text(sst) || '').matchAll(tag('si'))) strings.push(texts(m[2] || ''));
  const pr = opens('workbookPr').exec(wb), shift = pr && /^(1|true)$/.test(attr(pr[1], 'date1904') || '') ? 1462 : 0, found = []; let dates = 0, sheets = 0;
  for (const m of wb.matchAll(opens('sheet'))) {
    const path = rel.get(attr(m[1], 'id'))?.path, name = attr(m[1], 'name') || ''; if (!path || !/worksheets?\//i.test(path) && rel.get(attr(m[1], 'id')).type !== 'worksheet') continue;
    const t = zip.text(path); if (!t) continue; sheets++;
    const s = readSheet(t, strings, st), cols = new Map(), word = new Map();
    for (const x of s.cells.values()) {
      if (x.k === 's' && !x.f) { const text = readText(x.v); if (text) push(cols, x.c, { r: x.r, text, raw: x.v.trim(), st: x.st }); else if (x.v.trim()) push(word, x.c, x); }
      else if (x.k === 'n' && !x.f && typeof x.v === 'number' && (x.fmt?.day || x.fmt?.month) && x.v >= 367 && x.v < 109938) push(cols, x.c, { r: x.r, date: x.v + shift, st: x.st, month: x.fmt.month });
      else if (x.k === 'd' && !x.f && x.fmt?.day) { const v = readIso(x.v); if (v) push(cols, x.c, { r: x.r, date: v, st: x.st }); }
    }
    for (const [c, list] of cols) if (!list.some(i => i.text)) { const keep = list.filter(i => !i.month); keep.length ? cols.set(c, keep) : cols.delete(c); } // "Apr-26" alone is a month, not a day
    for (const [c, run] of blocks(cols)) {
      dates += run.length; const j = judge(run); if (!j) continue;
      const head = (word.get(c) || []).filter(x => x.r < run[0].r && run[0].r - x.r < 4).sort((a, b) => b.r - a.r)[0];
      found.push({ ...j, sheet: name, path: path.toLowerCase(), col: c, head: head ? head.v.trim().slice(0, 60) : '', cell: r => at(r, c), range: `${at(run[0].r, c)}:${at(run[run.length - 1].r, c)}`, hidden: /^(hidden|veryHidden)$/.test(attr(m[1], 'state') || '') });
    }
  }
  const signed = [...zip.parts.keys()].some(k => k.startsWith('_xmlsignatures/'));
  return { ok: true, kind: 'book', sheets, dates, found: sort(found), signed, src: { zip, main: main.toLowerCase(), stylesPath: find('styles')?.toLowerCase(), st, shift } };
}
const RANK = ['swapped', 'ask', 'both', 'mixed', 'text'];
const sort = f => f.sort((a, b) => RANK.indexOf(a.kind) - RANK.indexOf(b.kind) || b.T.length + b.D.length - a.T.length - a.D.length);

// fixes: [{ f: a finding, cells: right(...) }] -> the bytes of a repaired copy
export async function repairBook(src, fixes) {
  const { zip, st, shift } = src, changed = new Map(), extra = new Map(); let css = src.stylesPath && zip.text(src.stylesPath);
  const xfs = css && tag('cellXfs', '').exec(css), list = xfs ? [...xfs[2].matchAll(tag('xf'))].map(m => m[0]) : []; if (!xfs || list.length !== st.length) throw new Error('styles');
  const asDate = (s, id) => { // the cell keeps its own look; only its number format becomes a date
    const k = `${s}/${id}`; if (extra.has(k)) return extra.get(k);
    const set = (x, n, v) => new RegExp(`\\s${n}\\s*=`).test(x) ? x.replace(new RegExp(`(\\s${n}\\s*=\\s*)(?:"[^"]*"|'[^']*')`), `$1"${v}"`) : x.replace(/^<[\w.:-]+/, h => `${h} ${n}="${v}"`);
    let x = list[s] ?? list[0]; const e = x.indexOf('>'), open = set(set(x.slice(0, e).replace(/\squotePrefix\s*=\s*(?:"[^"]*"|'[^']*')/, ''), 'numFmtId', id), 'applyNumberFormat', 1);
    list.push(open + x.slice(e)); extra.set(k, list.length - 1); return list.length - 1;
  };
  const bySheet = new Map();
  for (const { f, cells } of fixes) {
    const near = f.D[0]; if (!bySheet.has(f.path)) bySheet.set(f.path, new Map());
    const style = new Map([...f.T, ...f.D].map(i => [i.r, i.st]));
    for (const c of cells) if (c.was === null) bySheet.get(f.path).set(f.cell(c.r), [c.v, asDate(style.get(c.r) ?? 0, c.time ? '22' : near ? st[near.st].id : '14')]); else if (c.v !== c.was) bySheet.get(f.path).set(f.cell(c.r), [c.v, null]);
  }
  let n = 0;
  for (const [path, cells] of bySheet) {
    let row = -1, col = -1; const t = zip.text(path), re = /<((?:[\w.-]+:)?)row(?=[\s>])((?:[^>"']|"[^"]*"|'[^']*')*?)>|<((?:[\w.-]+:)?)c(?=[\s/>])((?:[^>"']|"[^"]*"|'[^']*')*?)(?:\/>|>([\s\S]*?)<\/(?:[\w.-]+:)?c\s*>)/g;
    changed.set(path, t.replace(re, (all, _, line, p, a) => {
      if (line !== undefined) { const r = attr(line, 'r'); row = r ? +r - 1 : row + 1; col = -1; return all; }
      const own = (attr(a, 'r') || '').toUpperCase(), m = /^([A-Z]+)(\d+)$/.exec(own); if (m) { col = colNo(m[1]); row = +m[2] - 1; } else col++;
      const hit = cells.get(at(row, col)); if (!hit) return all; n++;
      const keep = a.replace(/\st\s*=\s*(?:"[^"]*"|'[^']*')/, ''), s = hit[1] === null ? keep : /\ss\s*=/.test(keep) ? keep.replace(/(\ss\s*=\s*)(?:"[^"]*"|'[^']*')/, `$1"${hit[1]}"`) : `${keep} s="${hit[1]}"`;
      return `<${p}c${s}><${p}v>${+(hit[0] - shift).toFixed(10)}</${p}v></${p}c>`;
    }));
  }
  if (n !== [...bySheet.values()].reduce((a, m) => a + m.size, 0)) throw new Error('cells');
  if (extra.size) changed.set(src.stylesPath, css.slice(0, xfs.index) + xfs[0].replace(xfs[2], () => list.join('')).replace(/(\scount\s*=\s*)(?:"[^"]*"|'[^']*')/, `$1"${list.length}"`) + css.slice(xfs.index + xfs[0].length));
  const wb = zip.text(src.main); // every formula is worked out again when the copy is opened
  const calc = /(<(?:[\w.-]+:)?calcPr(?=[\s/>]))((?:[^>"']|"[^"]*"|'[^']*')*?)(\/?>)/, last = [...wb.matchAll(/<\/([\w.-]+:)?(?:sheets|functionGroups|externalReferences|definedNames)\s*>/g)].pop();
  changed.set(src.main, calc.test(wb) ? wb.replace(calc, (_, a, b, c) => a + b.replace(/\sfullCalcOnLoad\s*=\s*(?:"[^"]*"|'[^']*')/, '') + ' fullCalcOnLoad="1"' + c) : last ? wb.slice(0, last.index + last[0].length) + `<${last[1] || ''}calcPr fullCalcOnLoad="1"/>` + wb.slice(last.index + last[0].length) : wb);
  return rezip(zip, changed);
}

// ---- CSV: the text itself is still right, so say what Excel would do to it
export function checkCsv(bytes) {
  let t; const kind = bytes[0] === 0xff && bytes[1] === 0xfe ? 'utf-16le' : bytes[0] === 0xfe && bytes[1] === 0xff ? 'utf-16be' : 'utf-8';
  try { t = new TextDecoder(kind, { fatal: true }).decode(bytes); } catch { t = new TextDecoder('windows-1252').decode(bytes); }
  if (t.includes('\0')) return { ok: false, why: 'It is not an Excel or CSV file.' };
  const lines = t.slice(0, 20000).replace(/"[^"]*"/g, '').split(/\r?\n/).slice(0, 20).filter(x => x.trim());
  const score = d => { const n = lines.map(x => x.split(d).length - 1), best = Math.max(0, ...n.filter(Boolean).map(v => n.filter(x => x === v).length)); return best / (lines.length || 1) + n.reduce((a, v) => a + v, 0) / 1e6; }; // the separator stands equally often on every line
  const sep = [',', ';', '\t', '|'].map(d => [score(d), d]).sort((a, b) => b[0] - a[0])[0][1];
  const cols = new Map(), head = []; let r = 0, c = 0, i = 0, dates = 0; const n = t.length;
  while (i < n) {
    let from = i, to, v;
    if (t[i] === '"') { let j = i + 1; for (;;) { j = t.indexOf('"', j); if (j < 0) { j = n; break; } if (t[j + 1] === '"') { j += 2; continue; } break; } from = i + 1; to = j; v = t.slice(from, to); i = Math.min(n, j + 1); while (i < n && t[i] !== sep && t[i] !== '\n' && t[i] !== '\r') i++; }
    else { while (i < n && t[i] !== sep && t[i] !== '\n' && t[i] !== '\r') i++; to = i; v = t.slice(from, to); }
    const text = readText(v); if (text) push(cols, c, { r, text, raw: v.trim(), from, to }); else if (r === 0) head[c] = v.trim().slice(0, 60);
    if (t[i] === sep) { i++; c++; } else { if (t[i] === '\r' && t[i + 1] === '\n') i++; i++; r++; c = 0; }
  }
  const found = [];
  for (const [col, run] of blocks(cols)) { dates += run.length; const j = judge(run, true); if (j) found.push({ ...j, sheet: '', col, head: head[col] || '', cell: x => `row ${x + 1}`, range: `column ${colName(col)}` }); }
  return { ok: true, kind: 'csv', sheets: 1, dates, found: sort(found), src: { text: t } };
}
export function repairCsv(src, fixes) { // only the date fields change, to year-month-day
  const t = src.text, at = [];
  for (const { f, cells } of fixes) { const by = new Map(f.T.map(i => [i.r, i])); for (const c of cells) { const i = by.get(c.r); if (i) at.push([i.from, i.to, iso(c.v)]); } }
  at.sort((a, b) => a[0] - b[0]); let o = 0, s = '';
  for (const [a, b, v] of at) { s += t.slice(o, a) + v; o = b; }
  s += t.slice(o); return new TextEncoder().encode((/[^\x00-\x7f]/.test(s) ? '\ufeff' : '') + s);
}
export const check = (bytes, name = '') => bytes[0] === 0x50 && bytes[1] === 0x4b || bytes[0] === 0xd0 && bytes[1] === 0xcf ? checkBook(bytes) : checkCsv(bytes, name);
