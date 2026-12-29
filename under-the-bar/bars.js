(()=>{
"use strict";
/* (c) 2026 FABROQ LLC. Terms of use: https://loaitayem.github.io/fabroq-free-tools/terms/ */
// Finds words and pictures that a PDF still holds although the page does not show them.
// Each page is drawn three times: as it is, without its words, and with its pictures alone.
// Where a word changes nothing on the page, nobody can see it, and yet it is in the file.

const FILL = new Set(['showText', 'showSpacedText', 'nextLineShowText', 'nextLineSetSpacingShowText']);
const IMAGE = ['paintImageXObject', 'paintInlineImageXObject', 'paintInlineImageXObjectGroup', 'paintImageXObjectRepeat', 'paintImageMaskXObject', 'paintImageMaskXObjectGroup', 'paintImageMaskXObjectRepeat', 'paintSolidColorImageMask'];
const LETTER = /[\p{L}\p{N}]/u;
const mul = (a, b) => [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]];
const at = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
const flatArgs = a => a && a.length === 1 && a[0] && a[0].length !== undefined ? a[0] : a;

/** Walks the drawing steps of a page and says where every letter and every picture lands, in pixels. */
function walk(OPS, list, base, fontOf) {
  const name = []; for (const k in OPS) name[OPS[k]] = k;
  const fresh = m => ({ m, font: null, size: 0, dir: 1, tm: null, x: 0, y: 0, lx: 0, ly: 0, cs: 0, ws: 0, h: 1, lead: 0, rise: 0, mode: 0, line: 1 });
  let s = fresh(base), stack = [], note = false; const letters = [], images = [], textOps = new Set(), paths = new Set(), shapes = [];
  const move = (x, y) => { s.x = s.lx += x; s.y = s.ly += y; };
  const setFont = (ref, size) => { s.font = fontOf(ref); s.dir = size < 0 ? -1 : 1; s.size = Math.abs(size); };
  list.fnArray.forEach((fn, i) => {
    const op = name[fn], a = list.argsArray[i];
    switch (op) {
      case 'save': case 'beginGroup': stack.push({ ...s }); break;
      case 'restore': case 'endGroup': case 'paintFormXObjectEnd': if (stack.length) s = stack.pop(); break;
      case 'transform': s.m = mul(s.m, flatArgs(a)); break;
      case 'paintFormXObjectBegin': stack.push({ ...s }); if (a?.[0]) s.m = mul(s.m, a[0]); break;
      case 'beginAnnotation': stack = []; s = fresh(base); note = true; if (a?.[2]) s.m = mul(s.m, a[2]); if (a?.[3]) s.m = mul(s.m, a[3]); break;
      case 'endAnnotation': stack = []; s = fresh(base); note = false; break;
      case 'beginText': s.tm = null; s.x = s.y = s.lx = s.ly = 0; break;
      case 'setCharSpacing': s.cs = a[0]; break;
      case 'setWordSpacing': s.ws = a[0]; break;
      case 'setHScale': s.h = a[0] / 100; break;
      case 'setLeading': s.lead = -a[0]; break;
      case 'setTextRise': s.rise = a[0]; break;
      case 'setTextRenderingMode': s.mode = a[0]; break;
      case 'setFont': setFont(a[0], a[1]); break;
      case 'setGState': for (const [k, v] of a[0] || []) if (k === 'Font') setFont(v[0], v[1]); else if (k === 'LW') s.line = v; break;
      case 'setLineWidth': s.line = a[0]; break;
      case 'moveText': move(a[0], a[1]); break;
      case 'setLeadingMoveText': s.lead = a[1]; move(a[0], a[1]); break;
      case 'setTextMatrix': s.tm = Array.from(flatArgs(a)); s.x = s.y = s.lx = s.ly = 0; break;
      case 'nextLine': move(0, s.lead); break;
      case 'constructPath': if (name[a[0]] !== 'endPath') { paths.add(i); if (a[2]) { const [u, v, U, V] = a[2], c = [[u, v], [U, v], [u, V], [U, V]].map(p => at(s.m, ...p)), X = c.map(p => p[0]), Y = c.map(p => p[1]); const e = /stroke/i.test(name[a[0]]) ? s.line * Math.hypot(s.m[0], s.m[1]) / 2 : 0; shapes.push({ i, fill: /fill/i.test(name[a[0]]), box: [Math.min(...X) - e, Math.min(...Y) - e, Math.max(...X) + e, Math.max(...Y) + e] }); } } break;
      case 'shadingFill': case 'rawFillPath': paths.add(i); shapes.push({ i, fill: false, box: [-1e6, -1e6, 1e6, 1e6] }); break;
      default:
        if (FILL.has(op)) show(i, a[0]);
        else if (IMAGE.includes(op)) { const c = [[0, 0], [1, 0], [0, 1], [1, 1]].map(p => at(s.m, ...p)), X = c.map(p => p[0]), Y = c.map(p => p[1]); images.push({ i, note, what: a?.[0]?.data && typeof a[0].data === 'string' ? a[0].data : a?.[0], mask: /Mask/.test(op), box: [Math.min(...X), Math.min(...Y), Math.max(...X), Math.max(...Y)] }); }
    }
  });
  function show(i, glyphs) {
    const f = s.font; if (!f || !s.size || !glyphs) return;
    if (s.mode < 7) textOps.add(i);
    const fm = f.fontMatrix || [0.001, 0, 0, 0.001, 0, 0], em = s.size * fm[0], h = s.h * s.dir, up = s.dir, base = s.tm ? mul(s.m, s.tm) : s.m, tall = f.isType3Font ? 0 : s.size;
    let x = 0;
    for (const g of glyphs) {
      if (typeof g === 'number') { x += (f.vertical ? 1 : -1) * g * s.size / 1000; continue; }
      if (!g) continue;
      const gap = (g.isSpace ? s.ws : 0) + s.cs, w = g.width * em;
      let gx = x, gy = 0, go;
      if (f.vertical) { const v = g.vmetric || [-1000, 500, 880]; gx = -v[1] * em; gy = -(x + v[2] * em); go = -v[0] * em - gap * s.dir; } else go = w + gap * s.dir;
      const H = tall || Math.abs(w), P = (u, v) => at(base, s.x + (gx + u) * h, s.y + s.rise + (gy + v) * up);
      letters.push({ i, c: g.unicode || '', space: !!g.isSpace || !(g.unicode || '').trim(), mode: s.mode & 3, clip: s.mode > 3, either: !!f.isType3Font, note, a: P(0, 0), b: P(w, 0), t: P(0, H), size: Math.hypot(P(0, H)[0] - P(0, 0)[0], P(0, H)[1] - P(0, 0)[1]) });
      x += go;
    }
    if (f.vertical) s.y -= x; else s.x += x * h;
  }
  return { letters, images, textOps, paths, shapes };
}

const zone = (l, W, H, f) => { // the pixels where the body of a letter must have ink
  const ux = l.b[0] - l.a[0], uy = l.b[1] - l.a[1], vx = l.t[0] - l.a[0], vy = l.t[1] - l.a[1];
  const n = Math.max(3, Math.min(60, Math.ceil(Math.hypot(ux, uy)))), m = Math.max(3, Math.min(60, Math.ceil(Math.hypot(vx, vy) * 0.5)));
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const u = 0.06 + 0.88 * i / (n - 1), v = 0.02 + 0.46 * j / (m - 1), x = Math.round(l.a[0] + ux * u + vx * v), y = Math.round(l.a[1] + uy * u + vy * v); if (x >= 0 && y >= 0 && x < W && y < H) f((y * W + x) * 4, u); }
};
const lum = c => 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2];

function under(F, T, l) { // a font made of drawings does not say whether its letters stand on the line or hang from it: the side with the ink counts
  const u = inkOf(F, T, l); if (!l.either) return u; const d = inkOf(F, T, { ...l, t: [2 * l.a[0] - l.t[0], 2 * l.a[1] - l.t[1]] }); return d.diff > u.diff ? d : u;
}
function inkOf(F, T, l) { // how much this letter shows, and what it stands on (a thin edge of something else is allowed)
  const at = []; let diff = 0; const mid = [0, 0, 0]; let m = 0;
  zone(l, F.width, F.height, (k, u) => { at.push(k); if (u > 0.3 && u < 0.7) { m++; for (let c = 0; c < 3; c++) mid[c] += T.data[k + c]; } for (let c = 0; c < 3; c++) diff = Math.max(diff, Math.abs(F.data[k + c] - T.data[k + c])); });
  const colour = mid.map(v => v / (m || 1)); let off = 0, dark = 0; for (const k of at) { if (lum([T.data[k], T.data[k + 1], T.data[k + 2]]) < 90) dark++; if (Math.max(Math.abs(T.data[k] - colour[0]), Math.abs(T.data[k + 1] - colour[1]), Math.abs(T.data[k + 2] - colour[2])) > 32) off++; }
  return { n: at.length, diff, flat: m > 0 && off <= 0.13 * at.length, solid: at.length > 0 && dark > 0.93 * at.length, share: dark / (at.length || 1), colour };
}
function paperOf(T) { // the colour most of the page has
  const seen = new Map(); for (let k = 0; k < T.data.length; k += 4 * 97) { const q = (T.data[k] >> 4) << 8 | (T.data[k + 1] >> 4) << 4 | T.data[k + 2] >> 4; seen.set(q, (seen.get(q) || 0) + 1); }
  let best = 0xfff, most = 0; for (const [q, n] of seen) if (n > most) { most = n; best = q; }
  return [(best >> 8) * 16 + 8, (best >> 4 & 15) * 16 + 8, (best & 15) * 16 + 8];
}
const far = (a, b) => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]), Math.abs(a[2] - b[2]));
const boxOf = ls => { const X = [], Y = []; for (const l of ls) for (const p of [l.a, l.b, l.t, [l.b[0] + l.t[0] - l.a[0], l.b[1] + l.t[1] - l.a[1]], [l.a[0] - 0.22 * (l.t[0] - l.a[0]), l.a[1] - 0.22 * (l.t[1] - l.a[1])]]) { X.push(p[0]); Y.push(p[1]); } return [Math.min(...X), Math.min(...Y), Math.max(...X), Math.max(...Y)]; };
const meets = (a, b) => Math.min(a[2], b[2]) - Math.max(a[0], b[0]) > 1 && Math.min(a[3], b[3]) - Math.max(a[1], b[1]) > 1;

function wordsOf(letters) { // letters in drawing order, cut where a space or a jump comes
  const out = []; let w = null, last = null;
  for (const l of letters) {
    if (l.space) { w = null; last = l; continue; }
    const d = last && !last.space ? Math.hypot(l.a[0] - last.b[0], l.a[1] - last.b[1]) : Infinity;
    if (!w || d > 0.28 * Math.max(l.size, 1)) out.push(w = []);
    w.push(l); last = l;
  }
  return out;
}

// Arabic and Hebrew lie in the file from left to right; people read them the other way. Numbers keep their own direction.
const RTL = /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufefc]/;
const said = run => { const t = run.map(l => l.c); return t.filter(c => RTL.test(c)).length * 2 < t.filter(c => c.trim()).length ? t.join('') : t.reverse().join('').replace(/[0-9][0-9.,:/-]*[0-9]/g, n => [...n].reverse().join('')).normalize('NFKC'); };
/** The words that the file holds and the page does not show. `again(skip)` draws the page without the given steps; `over` lists every shape and picture on it. */
async function hiddenWords(F, T, letters, again, over = [], textOps = new Set()) {
  const W = F.width, H = F.height, paper = paperOf(T), words = wordsOf(letters), pieces = [];
  const inside = l => { const x = (l.a[0] + l.b[0] + l.t[0] * 2) / 4, y = (l.a[1] + l.b[1] + l.t[1] * 2) / 4; return x >= 0 && y >= 0 && x < W && y < H; };
  const look = new Map(), shows = new Map(), later = new Map(), off = new Set(), onPaper = c => far(c, paper) <= 60;
  // Words drawn before a picture of the whole page are the scanner's notes: the picture shows them. They are judged by the picture, like words without ink.
  let sheet = -1, sum = 0; for (const o of over.filter(o => o.picture).sort((a, b) => b.i - a.i)) { sum += Math.max(0, Math.min(W, o.box[2]) - Math.max(0, o.box[0])) * Math.max(0, Math.min(H, o.box[3]) - Math.max(0, o.box[1])); if (sum > 0.5 * W * H) { sheet = o.i; break; } }
  for (const w of words) for (const l of w) if (LETTER.test(l.c)) {
    if (!inside(l)) { look.set(l, 'outside'); continue; }
    const u = under(F, T, l); l.on = u.colour; l.ghost = l.mode === 3 || l.i < sheet; l.trace = l.mode === 3 ? 0 : u.diff; shows.set(l, u);
  }
  // A label such as "(b)(6)" printed on a bar hides what is under it from that test: draw the page again without the earlier words.
  const blocks = words.map(w => ({ w, box: boxOf(w), text: w.map(l => l.c).join(''), i: w[0].i })).filter(b => b.w.some(l => !shows.has(l) && l.c.trim() || shows.has(l) && shows.get(l).flat && !onPaper(l.on) || shows.has(l) && !shows.get(l).flat)), doubt = [];
  if (again && blocks.length < 3000) for (const b of blocks) if (b.w.some(l => shows.has(l) && !l.ghost && shows.get(l).diff >= 24) && blocks.some(o => o.i > b.i && o.text !== b.text && meets(o.box, b.box))) doubt.push(b);
  if (doubt.length) { const E = await again(new Set(doubt.flatMap(b => b.w.map(l => l.i)))); for (const b of doubt) for (const l of b.w) if (shows.has(l) && !l.ghost) { const u = under(F, E, l); if (u.diff < 90 && u.diff < shows.get(l).diff) { shows.set(l, { ...shows.get(l), diff: u.diff }); l.trace = u.diff; } } }
  // Is a faint word covered? Take away whatever was painted over it later, and see if it comes back.
  if (again && over.length) for (const w of words) { const faint = w.filter(l => shows.has(l) && !l.ghost && shows.get(l).diff < 90); if (!faint.length) continue; const box = boxOf(w), on = over.filter(o => o.i > w[0].i && meets(o.box, box)); if (on.length) { on.forEach(o => off.add(o.i)); const photo = on.some(o => o.picture && !o.plain()); faint.forEach(l => { later.set(l, 0); l.photo = photo; }); } }
  if (off.size) { const L = await again(off), B = await again(new Set([...off, ...textOps])); for (const l of later.keys()) later.set(l, under(L, B, l).diff); }
  for (const [l, u] of shows) {
    const bare = later.get(l) || 0, dark = lum(u.colour) < 90, covered = bare >= 24 && (dark ? u.diff < 0.35 * bare : u.diff < 40 && u.diff < 0.2 * bare);
    look.set(l, covered ? (onPaper(u.colour) && u.flat && !l.photo ? 'paper' : 'bar') : l.ghost ? (u.flat ? (onPaper(u.colour) ? (l.clip ? 'seen' : 'paper') : 'bar') : u.solid ? 'bar' : 'seen') : u.diff >= 24 ? 'seen' : !u.flat ? 'edge' : onPaper(u.colour) ? 'paper' : 'bar');
  }
  // A bar burned into a scan may carry its own label. Where some of the scanner's letters lie on plain black, the others on that line of the same bar lie under it too.
  const dark = (l, lo, hi) => { let n = 0, k = 0; for (let i = 0; i <= 12; i++) for (let j = 0; j < 3; j++) { const u = i / 12, v = lo + (hi - lo) * j / 2, x = Math.round(l.a[0] + (l.b[0] - l.a[0]) * u + (l.t[0] - l.a[0]) * v), y = Math.round(l.a[1] + (l.b[1] - l.a[1]) * u + (l.t[1] - l.a[1]) * v), q = 4 * (y * W + x); if (x < 0 || y < 0 || x >= W || y >= H) continue; n++; if (lum([T.data[q], T.data[q + 1], T.data[q + 2]]) < 90) k++; } return n > 0 && k >= 0.9 * n; };
  let row = [], prev = null; const shut = () => { const hid = row.filter(o => look.get(o) === 'bar').length, ends = row.length >= 5 && look.get(row[0]) === 'bar' && look.get(row.at(-1)) === 'bar'; if (hid < row.length && (ends || hid >= 3 && hid >= 0.25 * row.length)) row.forEach(o => look.set(o, 'bar')); row = []; };
  for (const l of words.flat()) { if (!shows.has(l)) continue; const on = l.ghost && ['bar', 'seen'].includes(look.get(l)) && (look.get(l) === 'bar' || dark(l, -0.14, -0.06) || dark(l, 0.78, 0.86)); if (!on || prev && (Math.abs(l.a[1] - prev.a[1]) > 0.5 * l.size || Math.abs(l.a[0] - prev.b[0]) > 3 * l.size)) shut(); if (on) row.push(l); prev = l; } shut();
  // Letters drawn in the file, not seen on the page, and mostly on black: a bar a little shorter than the word.
  for (const w of words) { const real = w.filter(l => shows.has(l)); if (real.length && real.every(l => !l.ghost && ['edge', 'bar'].includes(look.get(l)) && shows.get(l).share > 0.6)) real.forEach(l => look.set(l, 'bar')); }
  for (const w of words) {
    const real = w.filter(l => LETTER.test(l.c)); if (!real.length) continue;
    for (const why of ['bar', 'paper', 'outside']) {
      const is = l => look.get(l) === why || !look.has(l); let run = [];
      const shut = (l, o) => { if (why === 'outside') return true; const u = under(F, T, l); return far(u.colour, o.on) < 40 && (l.ghost || l.mode === 3 || u.diff < 24); };
      const end = () => { const n = run.filter(l => look.has(l)); if (n.length && (n.length > 1 || n.length === real.length)) { if (n.length === real.length) run = [...w]; while (!look.has(run[0]) && !shut(run[0], n[0])) run.shift(); while (!look.has(run.at(-1)) && !shut(run.at(-1), n.at(-1))) run.pop(); pieces.push({ why, text: said(run), box: boxOf(run), from: run[0], to: run.at(-1), size: run[0].size, ink: run.some(l => l.ghost && !l.clip) ? 'read' : 'typed', on: n[0].on, trace: Math.max(...n.map(l => l.trace || 0)), part: n.length < real.length, i: run[0].i, note: run[0].note }); } run = []; };
      w.forEach((l, k) => { const sure = x => x && look.get(x) === why, near = why !== 'outside' && look.get(l) === 'edge' && (sure(w[k - 1]) || sure(w[k + 1])); is(l) || near ? run.push(l) : end(); }); end();
    }
  }
  const same = (p, q) => { // the next piece goes on along the same line, whichever way the page is turned
    const l = p.to, n = Math.hypot(l.b[0] - l.a[0], l.b[1] - l.a[1]) || 1, ux = (l.b[0] - l.a[0]) / n, uy = (l.b[1] - l.a[1]) / n, dx = q.from.a[0] - l.b[0], dy = q.from.a[1] - l.b[1], on = dx * ux + dy * uy, off = Math.abs(dx * uy - dy * ux);
    return p.why === q.why && off < 0.5 * p.size && on < 1.2 * p.size && on > -0.5 * p.size; };
  const out = [];
  for (const p of pieces) { const q = out.at(-1); if (q && same(q, p)) { q.text += ' ' + p.text; q.to = p.to; q.part ||= p.part; q.trace = Math.max(q.trace, p.trace); q.box = [Math.min(q.box[0], p.box[0]), Math.min(q.box[1], p.box[1]), Math.max(q.box[2], p.box[2]), Math.max(q.box[3], p.box[3])]; } else out.push({ ...p }); }
  for (const f of out) { f.line = [f.from.a, f.to.b]; delete f.from; delete f.to; }
  return { finds: out, paper, seen: [...look].filter(([, v]) => v === 'seen').map(([l]) => l) };
}

const CELL = 6;
function cells(D) { // for each small square of the page: its middle colour and how much it varies
  const w = Math.floor(D.width / CELL), h = Math.floor(D.height / CELL), mean = new Float32Array(w * h), vary = new Float32Array(w * h), least = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let lo = 255, hi = 0, s = 0; for (let j = 0; j < CELL; j++) for (let i = 0; i < CELL; i++) { const k = ((y * CELL + j) * D.width + x * CELL + i) * 4, v = (D.data[k] * 77 + D.data[k + 1] * 150 + D.data[k + 2] * 29) >> 8; if (v < lo) lo = v; if (v > hi) hi = v; s += v; } mean[y * w + x] = s / (CELL * CELL); vary[y * w + x] = hi - lo; least[y * w + x] = lo; }
  return { w, h, mean, vary, least };
}
function groups(w, h, on) { // joined squares, with gaps of one square bridged
  const seen = new Uint8Array(w * h), out = [];
  for (let k = 0; k < w * h; k++) if (on[k] && !seen[k]) { const q = [k]; seen[k] = 1; let n = 0, b = [w, h, 0, 0]; const all = []; while (q.length) { const c = q.pop(), x = c % w, y = (c - x) / w; n++; all.push(c); b = [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x + 1), Math.max(b[3], y + 1)]; for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const X = x + i, Y = y + j, d = Y * w + X; if (X >= 0 && Y >= 0 && X < w && Y < h && on[d] && !seen[d]) { seen[d] = 1; q.push(d); } } } out.push({ n, box: b.map(v => v * CELL), all }); }
  return out;
}
/** Dark blocks on the page as it is drawn. */
function darkBlocks(T) {
  const c = cells(T), on = new Uint8Array(c.w * c.h); for (let k = 0; k < on.length; k++) on[k] = c.mean[k] < 60 && c.vary[k] < 50 ? 1 : 0;
  return groups(c.w, c.h, on).filter(g => { const w = g.box[2] - g.box[0], h = g.box[3] - g.box[1]; return g.n >= 6 && w >= 18 && h >= 10 && w * h < 0.4 * T.width * T.height && g.n * CELL * CELL > 0.6 * w * h; }).map(g => g.box);
}
/** A scan can be black already where a bar was drawn on it later. What sticks out around that older bar is its own edge, not a word: these squares are left out. `p`: the squares of the picture, `t`: the squares of the page with its bars. */
function oldEdges(p, t) {
  const { w, h } = p, edge = new Uint8Array(w * h), black = (c, top) => Uint8Array.from(c.mean, (m, k) => m < top && c.vary[k] < 50 ? 1 : 0), dark = black(p, 130); // a copier turns a black bar grey
  for (const g of groups(w, h, black(t, 60))) {
    if (g.n < 6 || g.all.reduce((s, k) => s + (dark[k] ? 1 : 1 - p.mean[k] / 255), 0) < 0.6 * g.n) continue; // letters, however heavy, leave more paper than this
    const row = new Map(), col = new Map(), wide = (m, k, v) => { const q = m.get(k); q ? (q[0] = Math.min(q[0], v), q[1] = Math.max(q[1], v)) : m.set(k, [v, v]); }, within = (q, v) => q && v > q[0] && v < q[1];
    for (const k of g.all) if (dark[k]) { const x = k % w, y = (k - x) / w; wide(row, y, x); wide(col, x, y); }
    for (const c of g.all) for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const x = c % w + i, y = Math.floor(c / w) + j, k = y * w + x; if (x < 0 || y < 0 || x >= w || y >= h || dark[k] || edge[k] || within(row.get(y), x) && within(col.get(x), y)) continue; // light words on a dark panel have dark on every side, and they stay
      for (let v = Math.max(0, y - 1); v <= Math.min(h - 1, y + 1); v++) for (let u = Math.max(0, x - 1); u <= Math.min(w - 1, x + 1); u++) if (dark[v * w + u] && p.least[k] > p.mean[v * w + u] - 30) edge[k] = 1; // darker than the bar: ink, not its edge
    }
  }
  return edge;
}
/** Is there more than straight lines in this part of the page? Table rules, dotted lines and the line of a chart run on under a bar and tell nothing. */
function inkUnder(L, b, short = 0) {
  const x0 = Math.ceil(b[0]) + 4, y0 = Math.ceil(b[1]) + 4, w = Math.floor(b[2]) - 4 - x0, h = Math.floor(b[3]) - 4 - y0; if (w < 8 || h < 6) return short > 0;
  const v = new Float32Array(w * h), n = new Uint32Array(256); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const k = 4 * ((y + y0) * L.width + x + x0), g = v[y * w + x] = lum([L.data[k], L.data[k + 1], L.data[k + 2]]); n[Math.round(g)]++; }
  if (short) { n.fill(0); for (let y = Math.max(0, y0 - 12); y < Math.min(L.height, y0 + h + 12); y++) for (let x = Math.max(0, x0 - 12); x < Math.min(L.width, x0 + w + 12); x++) { const k = 4 * (y * L.width + x); n[Math.round(lum([L.data[k], L.data[k + 1], L.data[k + 2]])) & 240 | 8]++; } } // a thin line fills its own box: look a little around it
  const paper = n.indexOf(Math.max(...n)); let ink = []; for (let k = 0; k < w * h; k++) if (Math.abs(v[k] - paper) > 60) ink.push(k);
  // Lines right across, and lines a little crooked as in a scan. `far`: along the line, `wide`: across it.
  const strip = (far, wide, along, across, need, steps) => { if (far < short) return; const pad = Math.ceil(0.03 * far) + 2, size = wide + 2 * pad;
    for (let turn = 0; turn < 12 && ink.length; turn++) { let best = 0, out = null, of = null; // the fullest line goes first, at the slope that fits it
      for (let s = -steps; s <= steps; s++) { const t = s * 1.5 / far; if (Math.abs(t) > 0.03) continue; const row = new Uint32Array(size), first = new Int32Array(size).fill(far), last = new Int32Array(size), at = k => Math.round(across(k) - t * along(k)) + pad;
        for (const k of ink) { const r = at(k), u = along(k); row[r]++; if (u < first[r]) first[r] = u; if (u > last[r]) last[r] = u; }
        let r = 0; for (let q = 1; q < size; q++) if (row[q] > row[r]) r = q; const full = row[r] >= need * far; if (row[r] <= best) continue;
        let a = r, z = r; if (full) { if (s || short) { a--; z++; } } else { if (far < 40 || row[r] < 0.3 * far || last[r] - first[r] <= 0.8 * far) continue; while (a > 0 && row[a - 1] >= 0.05 * far) a--; while (z + 1 < size && row[z + 1] >= 0.05 * far) z++; if (z - a >= 6) continue; a--; z++; } // dashes: thin, and nothing above or below them
        best = row[r]; out = [a, z]; of = at; }
      if (!out) return; ink = ink.filter(k => of(k) < out[0] || of(k) > out[1]); } };
  strip(w, h, k => k % w, k => Math.floor(k / w), 0.7, short || w >= 40 ? Math.ceil(0.02 * w) : 0); strip(h, w, k => Math.floor(k / w), k => k % w, 0.85, short || h >= 40 ? Math.ceil(0.02 * h) : 0);
  let a = w, z = 0, c = h, d = 0, X = 0, Y = 0; for (const k of ink) { const x = k % w, y = (k - x) / w; a = Math.min(a, x); z = Math.max(z, x); c = Math.min(c, y); d = Math.max(d, y); X += x; Y += y; }
  if (ink.length <= 24 || (z - a < 8 && !short)) return false;
  X /= ink.length; Y /= ink.length; let p = 0, q = 0, m = 0; for (const k of ink) { const x = k % w - X, y = Math.floor(k / w) - Y; p += x * x; q += y * y; m += x * y; }
  const t = Math.atan2(2 * m, p - q) / 2, ux = Math.cos(t), uy = Math.sin(t), ends = (a <= 3) + (z >= w - 4) + (c <= 3) + (d >= h - 4); // one slanting line from side to side
  return !(ends >= 2 && Math.hypot(z - a, d - c) >= 40 && ink.every(k => Math.abs((Math.floor(k / w) - Y) * ux - (k % w - X) * uy) < 4));
}
/** Places where a picture in the file shows something and the page shows one plain colour. */
// Letters far apart under one bar are still one bar.
const onePerBlock = (pics, blocks) => { const out = [], by = new Map(); for (const p of pics) { const x = (p.box[0] + p.box[2]) / 2, y = (p.box[1] + p.box[3]) / 2, b = p.dark && blocks.find(b => x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3]), q = b && by.get(b); if (!q) { if (b) by.set(b, p); out.push(p); } else q.box = [0, 1, 2, 3].map(i => (i < 2 ? Math.min : Math.max)(q.box[i], p.box[i])); } return out; };
function coveredPictures(F, T, P, images) {
  const f = cells(T), p = cells(P), on = new Uint8Array(f.w * f.h), paper = lum(paperOf(T)), edge = oldEdges(p, f); let light = 0, all = 0;
  for (let k = 0; k < on.length; k++) { if (p.mean[k] > 200) light++; all++; on[k] = !edge[k] && f.vary[k] < 24 && p.vary[k] > 50 && Math.abs(f.mean[k] - p.mean[k]) > 12 ? 1 : 0; }
  const big = images.some(i => (i.box[2] - i.box[0]) * (i.box[3] - i.box[1]) > 0.6 * T.width * T.height), scan = big && light / all > 0.6;
  return groups(f.w, f.h, on).filter(g => g.n >= 4 && inkUnder(P, [g.box[0] - 4, g.box[1] - 4, g.box[2] + 4, g.box[3] + 4], 60)).map(g => { const colour = g.all.reduce((s, k) => s + f.mean[k], 0) / g.n, pad = 4; return { on: colour, box: [Math.max(0, g.box[0] - pad), Math.max(0, g.box[1] - pad), Math.min(T.width, g.box[2] + pad), Math.min(T.height, g.box[3] + pad)], dark: colour < 90, sure: colour < 90 || scan, white: Math.abs(colour - paper) < 20 }; });
}

/** A box in a form keeps its answer apart from what it shows: an answer that the page does not show is a find. */
async function fieldWords(page, view, read, T, finds) {
  const blocks = darkBlocks(T); for (const f of await page.getAnnotations()) {
    if (f.subtype !== 'Widget' || f.password) continue; const text = [f.fieldValue].flat().filter(v => typeof v === 'string').join(', ').trim(), need = [...text].filter(c => LETTER.test(c)).length; if (!need || !['Tx', 'Ch'].includes(f.fieldType)) continue;
    const p = at(view.transform, f.rect[0], f.rect[1]), q = at(view.transform, f.rect[2], f.rect[3]), box = [Math.min(p[0], q[0]), Math.min(p[1], q[1]), Math.max(p[0], q[0]), Math.max(p[1], q[1])], x = (box[0] + box[2]) / 2, y = (box[1] + box[3]) / 2;
    const in_ = (l, e) => l.a[0] >= box[0] - e && l.a[0] <= box[2] + e && l.a[1] >= box[1] - e && l.a[1] <= box[3] + e; if (read.filter(l => in_(l, 3)).length >= Math.min(need, 3) || finds.some(o => meets(o.box, box) && o.text.replace(/\s/g, '').includes(text.replace(/\s/g, '').slice(0, 12)))) continue;
    const dark = blocks.some(b => x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3]), size = Math.min(24, 0.7 * (box[3] - box[1])), low = box[3] - Math.max(4, (box[3] - box[1] - size) / 2); finds.push({ why: dark ? 'bar' : 'field', field: true, text, box, line: [[box[0] + 4, low], [Math.min(box[2] - 4, box[0] + 4 + size * 0.55 * text.length), low]], size, ink: 'field', on: dark ? [0, 0, 0] : [255, 255, 255], trace: 0, i: 1e9 });
  }
}
/** Places that somebody marked to be blacked out, where the last step was never taken: the words are still in plain sight. */
async function openMarks(page, view, letters, read, full, finds) {
  const out = [], seen = new Set(read);
  for (const f of await page.getAnnotations()) if (f.subtype === 'Redact' && f.rect) {
    const p = at(view.transform, f.rect[0], f.rect[1]), q = at(view.transform, f.rect[2], f.rect[3]), box = [Math.min(p[0], q[0]), Math.min(p[1], q[1]), Math.max(p[0], q[0]), Math.max(p[1], q[1])];
    const mid = l => [(l.a[0] + l.b[0] + 2 * l.t[0]) / 4, (l.a[1] + l.b[1] + 2 * l.t[1]) / 4], lines = []; let last = null, gone = 0, left = 0;
    for (const l of letters) { const [x, y] = mid(l); if (x < box[0] || x > box[2] || y < box[1] || y > box[3] ) continue; if (LETTER.test(l.c)) { if (!seen.has(l)) { gone++; continue; } left++; } if (!last || Math.hypot(l.a[0] - last.b[0], l.a[1] - last.b[1]) > 2 * l.size) lines.push([]); lines.at(-1).push(l); last = l; }
    const text = lines.map(said).join(' ').replace(/\s+/g, ' ').trim(); if (left > gone) { out.push({ box, text }); continue; }
    if (finds.some(o => meets(o.box, box))) continue; // it is told already, as a bar with words under it
    const x0 = Math.max(0, Math.round(box[0]) + 5), y0 = Math.max(0, Math.round(box[1]) + 5), x1 = Math.min(full.width, box[2] - 5), y1 = Math.min(full.height, box[3] - 5); let lo = 255, hi = 0;
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const k = 4 * (y * full.width + x), v = lum([full.data[k], full.data[k + 1], full.data[k + 2]]); lo = Math.min(lo, v); hi = Math.max(hi, v); }
    if (hi - lo > 90) out.push({ box, text: '' });
  }
  return out;
}
/** Reads one page. `draw(filter)` gives back the pixels of the page, and the list of steps. */
/** Letters that were turned into drawn shapes, or a signature, under a dark bar: what shows when the bar's own shape is left out. `lifted` is the page without words and without those bars. */
const within = (a, b) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1])) / ((a[2] - a[0]) * (a[3] - a[1]) || 1); // how much of `a` lies in `b`
const barShapes = (shapes, blocks) => { const bars = new Set(), over = []; for (const b of blocks) { const on = shapes.filter(s => s.fill && s.box[0] <= b[0] + CELL && s.box[1] <= b[1] + CELL && s.box[2] >= b[2] - CELL && s.box[3] >= b[3] - CELL); if (!on.length) continue; const last = on.at(-1).i, before = shapes.some(s => s.i < last && !on.includes(s) && s.box[0] < b[2] && s.box[2] > b[0] && s.box[1] < b[3] && s.box[3] > b[1]); if (before) { over.push({ b, sure: shapes.some(s => s.i < last && !on.includes(s) && s.box[2] - s.box[0] > 1 && (within(s.box, b) >= 0.5 || s.box[3] - s.box[1] > 6 && s.box[1] >= b[1] - CELL && s.box[3] <= b[3] + CELL)) }); on.forEach(s => bars.add(s.i)); } } return { bars, over }; };
/** The picture behind a drawing step, and whether it is one plain colour: such a picture can serve as a bar. */
const pictureOf = (page, w) => { if (typeof w !== 'string') return w; const at = w.startsWith('g_') ? page.commonObjs : page.objs; return at.has(w) ? at.get(w) : null; };
function plain(o, canvasOf) {
  if (!o) return false; let d = o.data, step = 1; if (o.bitmap) { const c = canvasOf(32, 32), x = c.getContext('2d', { willReadFrequently: true }); x.fillStyle = '#888'; x.fillRect(0, 0, 32, 32); x.drawImage(o.bitmap, 0, 0, 32, 32); d = x.getImageData(0, 0, 32, 32).data; } else if (!d?.length) return false; else step = Math.max(1, Math.floor(d.length / 60000)) * 4 + (o.kind === 2 ? 3 : 0);
  if (o.bitmap || o.kind === 3) { let lo = 255, hi = 0; for (let k = 0; k < d.length; k += o.bitmap ? 4 : step - step % 4) { const v = lum([d[k], d[k + 1], d[k + 2]]); lo = Math.min(lo, v); hi = Math.max(hi, v); } return hi - lo < 40 || hi < 80; }
  let lo = 255, hi = 0; for (let k = 0; k < d.length; k += step) { lo = Math.min(lo, d[k]); hi = Math.max(hi, d[k]); } return hi - lo < 40 || (o.kind !== 1 && hi < 80);
}
/** How many pictures of a drawn page the reader had to leave out because it could not decode them. */
const lostPictures = (OPS, page, list) => list.fnArray.reduce((n, op, i) => { const id = list.argsArray[i]?.[0]?.data ?? list.argsArray[i]?.[0]; if (![OPS.paintImageXObject, OPS.paintImageMaskXObject].includes(op) || typeof id !== 'string') return n; const at = id.startsWith('g_') ? page.commonObjs : page.objs; return n + (at.has(id) && at.get(id) ? 0 : 1); }, 0);
async function readPage(pdfjs, page, canvasOf, width = 1400) {
  const one = page.getViewport({ scale: 1 }), scale = Math.min(4, width / one.width, 2200 / one.height), view = page.getViewport({ scale }), W = Math.max(1, Math.round(view.width)), H = Math.max(1, Math.round(view.height));
  let list = null; const draw = async keep => { const c = canvasOf(W, H), x = c.getContext('2d', { willReadFrequently: true, alpha: false }); await page.render({ canvas: null, canvasContext: x, viewport: view, background: '#fff', operationsFilter: (i, l) => { list = l; return keep ? keep(i) : true; } }).promise; return { canvas: c, data: x.getImageData(0, 0, W, H) }; };
  const full = await draw(null); if (!list) return { W, H, finds: [], marks: [], pictures: [], blocks: [], letters: 0, full, bare: full, images: 0, lost: 0 };
  const fontOf = ref => { try { return page.commonObjs.get(ref); } catch { return null; } }, seen = walk(pdfjs.OPS, list, view.transform, fontOf);
  const bare = seen.textOps.size ? await draw(i => !seen.textOps.has(i)) : full;
  const over = [...seen.shapes, ...seen.images.map(i => ({ ...i, picture: true, plain: () => plain(pictureOf(page, i.what), canvasOf) }))];
  const { finds, seen: read } = await hiddenWords(full.data, bare.data, seen.letters, async skip => (await draw(i => !skip.has(i))).data, over, seen.textOps);
  await fieldWords(page, view, read, bare.data, finds); const marks = await openMarks(page, view, seen.letters, read, full.data, finds);
  let pictures = [], alone = null; const imgs = seen.images.filter(i => !i.mask);
  if (imgs.length && (seen.paths.size || imgs.length > 1 || seen.images.length > imgs.length)) {
    const area = b => (b[2] - b[0]) * (b[3] - b[1]), on = (a, b) => a[0] >= b[0] - 2 && a[1] >= b[1] - 2 && a[2] <= b[2] + 2 && a[3] <= b[3] + 2;
    const top = new Set(seen.images.filter(i => i.mask || i.note || imgs.some(o => o.i < i.i && (area(o.box) > 3 * area(i.box) && on(i.box, o.box) || meets(o.box, i.box) && plain(pictureOf(page, i.what), canvasOf)))).map(i => i.i));
    alone = await draw(i => !seen.textOps.has(i) && !seen.paths.has(i) && !top.has(i)); pictures = onePerBlock(coveredPictures(full.data, bare.data, alone.data, imgs), darkBlocks(bare.data));
    // A panel with a line or more of its own words on it is a caption or a card, not a bar with a label: the covered part is shown, and the reader decides.
    for (const p of pictures) if (p.sure) { const x = (p.box[0] + p.box[2]) / 2, y = (p.box[1] + p.box[3]) / 2, has = b => x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3], own = over.filter(o => has(o.box) && !imgs.some(i => i.i > o.i && has(i.box))).sort((a, b) => a.i - b.i).at(-1); if (own && area(own.box) < 0.8 * W * H && read.filter(l => l.i > own.i && l.a[0] >= own.box[0] && l.a[0] <= own.box[2] && l.a[1] >= own.box[1] && l.a[1] <= own.box[3]).length > 16) { p.sure = false; p.card = own.i; p.whole = own.box; } }
    const boxes = new Map(); pictures = pictures.filter(p => { if (!p.sure || p.dark) return true; const x = (p.box[0] + p.box[2]) / 2, y = (p.box[1] + p.box[3]) / 2, own = over.filter(o => x >= o.box[0] && x <= o.box[2] && y >= o.box[1] && y <= o.box[3] && o.box[3] - o.box[1] < 120).sort((a, b) => a.i - b.i).at(-1), q = own && boxes.get(own.i); if (!q) { if (own) boxes.set(own.i, p); return true; } q.box = [0, 1, 2, 3].map(i => (i < 2 ? Math.min : Math.max)(q.box[i], p.box[i])); return false; });
    const cards = new Map(); pictures = pictures.filter(p => { if (p.card === undefined) return true; const q = cards.get(p.card); if (!q) { cards.set(p.card, p); return true; } q.box = [0, 1, 2, 3].map(i => (i < 2 ? Math.min : Math.max)(q.box[i], p.box[i])); return false; });
  }
  const blocks = darkBlocks(bare.data), hit = b => [...pictures, ...finds.filter(f => f.why === 'bar')].some(p => p.box[0] < b[2] && p.box[2] > b[0] && p.box[1] < b[3] && p.box[3] > b[1]), { bars, over: doubled } = barShapes(seen.shapes, blocks.filter(b => !hit(b)));
  if (doubled.length) { const lifted = await draw(i => !seen.textOps.has(i) && !bars.has(i)); for (const { b, sure } of doubled) if (inkUnder(lifted.data, b)) pictures.push({ on: 0, box: b, dark: true, sure, drawn: true, from: lifted.canvas }); }
  return { W, H, scale, finds, marks, pictures, blocks, letters: seen.letters.filter(l => !l.space).length, full, bare, alone, images: seen.images.length, lost: lostPictures(pdfjs.OPS, page, list) };
}

/** The page as one picture, with the faint remains under see-through bars taken out. */
function flatten(r) {
  const x = r.full.canvas.getContext('2d'), whole = b => [Math.floor(b[0]), Math.floor(b[1]), Math.ceil(b[2] - b[0]) + 1, Math.ceil(b[3] - b[1]) + 1];
  for (const f of r.finds) if (f.why !== 'outside' && f.trace > 0) { const b = whole(f.box); x.drawImage(r.bare.canvas, ...b, ...b); }
  for (const p of r.pictures) { const v = Math.round(p.on); if (p.sure) { x.fillStyle = `rgb(${v},${v},${v})`; x.fillRect(p.box[0] + 4, p.box[1] + 4, p.box[2] - p.box[0] - 8, p.box[3] - p.box[1] - 8); } }
  return r.full.canvas;
}
/** A PDF whose pages are pictures and nothing else. Each page: { w, h, W, H, jpeg }, sizes in points and in pixels. */
function picturePdf(pages) {
  const enc = new TextEncoder(), parts = [], at = []; let n = 0; const put = v => { const b = typeof v === 'string' ? enc.encode(v) : v; parts.push(b); n += b.length; }, obj = (i, ...v) => { at[i] = n; put(`${i} 0 obj\n`); v.forEach(put); put('\nendobj\n'); };
  put('%PDF-1.4\n'); obj(1, '<< /Type /Catalog /Pages 2 0 R >>'); obj(2, `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${3 + i * 3} 0 R`).join(' ')}] >>`);
  pages.forEach((p, i) => { const k = 3 + i * 3, w = +p.w.toFixed(2), h = +p.h.toFixed(2), draw = `q ${w} 0 0 ${h} 0 0 cm /P Do Q`;
    obj(k, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${w} ${h}] /Resources << /XObject << /P ${k + 2} 0 R >> >> /Contents ${k + 1} 0 R >>`); obj(k + 1, `<< /Length ${draw.length} >>\nstream\n${draw}\nendstream`);
    obj(k + 2, `<< /Type /XObject /Subtype /Image /Width ${p.W} /Height ${p.H} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.jpeg.length} >>\nstream\n`, p.jpeg, '\nendstream'); });
  const x = n; put(`xref\n0 ${at.length}\n0000000000 65535 f \n` + at.slice(1).map(v => String(v).padStart(10, '0') + ' 00000 n \n').join('') + `trailer\n<< /Size ${at.length} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF\n`);
  return new Blob(parts, { type: 'application/pdf' });
}

/** Earlier versions of the file that are still inside it: every save that only added to the end leaves the one before. */
function olderEnds(bytes) {
  const ends = [], s = [37, 37, 69, 79, 70]; for (let i = bytes.length - 5; i >= 0; i--) if (bytes[i] === 37 && s.every((c, j) => bytes[i + j] === c)) { let e = i + 5; while (e < bytes.length && (bytes[e] === 13 || bytes[e] === 10)) e++; ends.unshift(e); }
  const head = String.fromCharCode(...bytes.subarray(0, 2048)), quick = /\/Linearized/.test(head); return (quick ? ends.slice(1) : ends).slice(0, -1);
}

/** Words that an earlier version of the file had on a page and the file as it opens now does not. */
async function olderWords(open, bytes, doc) {
  const textOf = async (d, n) => (await (await d.getPage(n)).getTextContent()).items.filter(i => i.str !== undefined).map(i => i.str + (i.hasEOL ? '\n' : '')).join(' ');
  const split = t => t.split(/\s+/).filter(w => LETTER.test(w)), tally = l => { const m = new Map(); for (const w of l) m.set(w, (m.get(w) || 0) + 1); return m; }, out = [], ends = olderEnds(bytes).reverse(); out.pairs = new Map(); if (!ends.length) return out;
  const today = []; for (let n = 1; n <= doc.numPages; n++) today.push(tally(split(await textOf(doc, n))));
  const alike = (was, now) => { let k = 0; for (const [w, c] of was) k += Math.min(c, now.get(w) || 0); return k; };
  for (const end of ends) {
    let old; try { old = await open(bytes.slice(0, end)); } catch { continue; }
    const pair = new Map(); out.pairs.set(end, pair);
    try {
      for (let n = 1, moved = 0; n <= old.numPages; n++) { // pages may have been put in or taken out since: each old page is held against the page most like it today
        const was = split(await textOf(old, n)), all = tally(was); if (!was.length) continue;
        let at = n - 1 + moved, best = today[at] ? alike(all, today[at]) : -1; if (best < 0.95 * was.length) today.forEach((t, k) => { const a = alike(all, t); if (a > best) { best = a; at = k; } });
        const gone = best < 0.2 * was.length, count = new Map(gone ? [] : today[at]); if (!gone) moved = at - n + 1; pair.set(n, gone ? 0 : at + 1);
        let run = [], lost = []; const close = () => { if (run.length) lost.push(run.join(' ')); run = []; };
        for (const w of was) { const c = count.get(w) || 0; if (c) { count.set(w, c - 1); close(); } else run.push(w); } close();
        const page = gone ? n : at + 1; if (lost.length && !out.some(o => o.page === page && o.gone === gone && o.lost.join() === lost.join())) out.push({ page, gone, lost });
      }
    } finally { old.loadingTask ? await old.loadingTask.destroy() : await old.destroy?.(); }
  }
  return out;
}

/** Places where a picture showed something in an earlier version and shows one plain colour now: a scan that was blacked out, with the old scan still in the file. */
async function olderPictures(pdfjs, open, bytes, doc, canvasOf, pairs) {
  const found = []; let unsure = false;
  for (const end of olderEnds(bytes).reverse()) {
    if (!/\/Subtype\s*\/Image\b/.test(new TextDecoder('latin1').decode(bytes.subarray(end)))) continue;
    let old; try { old = await open(bytes.slice(0, end)); } catch { continue; }
    try {
      const pair = pairs?.get(end), moved = old.numPages !== doc.numPages;
      const pics = async (d, n) => { const page = await d.getPage(n), one = page.getViewport({ scale: 1 }), view = page.getViewport({ scale: Math.min(1100 / one.width, 1700 / one.height) }), W = Math.round(view.width), H = Math.round(view.height), c = canvasOf(W, H), x = c.getContext('2d', { willReadFrequently: true, alpha: false }); let keep = null, some = false, known = 0; // the steps arrive in parts: plan again whenever there are more
        await page.render({ canvas: null, canvasContext: x, viewport: view, background: '#fff', operationsFilter: (i, l) => { if (known !== l.fnArray.length) { known = l.fnArray.length; const w = walk(pdfjs.OPS, l, view.transform, () => null), on = new Set(w.images.map(o => o.i)), text = new Set(l.fnArray.flatMap((f, k) => [pdfjs.OPS.showText, pdfjs.OPS.showSpacedText, pdfjs.OPS.nextLineShowText, pdfjs.OPS.nextLineSetSpacingShowText].includes(f) ? [k] : [])); some = on.size > 0; keep = k => !w.paths.has(k) && !text.has(k); } return keep(i); } }).promise; page.cleanup(); return some ? { canvas: c, data: x.getImageData(0, 0, W, H) } : null; };
      for (let n = 1; n <= old.numPages; n++) {
        const was = await pics(old, n), to = pair?.get(n) ?? (moved ? 0 : n); if (was && !to) unsure = true; const now = was && to && await pics(doc, to); if (!now || was.data.width !== now.data.width || was.data.height !== now.data.height) continue;
        const a = cells(was.data), b = cells(now.data), edge = oldEdges(a, b), on = new Uint8Array(a.w * a.h); for (let k = 0; k < on.length; k++) on[k] = !edge[k] && b.vary[k] < 24 && a.vary[k] > 50 && Math.abs(a.mean[k] - b.mean[k]) > 12 ? 1 : 0;
        for (const g of onePerBlock(groups(a.w, a.h, on).filter(g => g.n >= 4).map(g => ({ box: g.box, dark: true })), darkBlocks(now.data))) { const box = [Math.max(0, g.box[0] - 4), Math.max(0, g.box[1] - 4), Math.min(was.data.width, g.box[2] + 4), Math.min(was.data.height, g.box[3] + 4)]; if (!found.some(f => f.page === to && meets(f.box, box))) found.push({ page: to, box, from: was.canvas }); }
      }
    } finally { await old.loadingTask.destroy(); }
  }
  return { found, unsure };
}

globalThis.BarReader={readPage,olderWords,olderPictures,olderEnds,flatten,picturePdf,walk};
})();
