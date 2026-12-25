/* (c) 2026 FABROQ LLC. Terms of use: https://loaitayem.github.io/fabroq-free-tools/terms/ */
// pdf-safety, in-browser checker, v0.6. The PDF never leaves the visitor's browser.
// It reads names the way a PDF reader does: whole names only ("/AAAAAB+Calibri" is a font, not "/AA"),
// in the objects and in packed object streams, never in the pixels of a photo.
// What it cannot read it says. It must say "nothing found by these checks", never "safe".

const SIGNS = [
  ['javascript',     ['JavaScript', 'JS']],
  ['auto_actions',   ['OpenAction', 'AA']],
  ['launch',         ['Launch']],
  ['embedded_files', ['EmbeddedFile', 'EmbeddedFiles']],
  ['submit_form',    ['SubmitForm']],
  ['uri_links',      ['URI']],
  ['rich_media',     ['RichMedia', 'Flash', 'Movie', 'Sound', 'Rendition']],
  ['go_to_remote',   ['GoToR', 'GoToE']],
  ['xfa_form',       ['XFA']],
  ['import_data',    ['ImportData']],
];
const TEXT = {
  javascript: 'embedded JavaScript that can run when the file opens', auto_actions: 'an action set to run automatically',
  launch: 'a launch action that can start another program', embedded_files: 'a file embedded inside the PDF',
  submit_form: 'a form that can submit data to a server', uri_links: 'a link that reaches a web address',
  rich_media: 'embedded media that can run', go_to_remote: 'a jump into another (possibly remote) document',
  xfa_form: 'an older type of form (XFA) that can carry scripts', import_data: 'an action that loads data from another file',
};
const MAX_UNPACKED = 64 * 1024 * 1024;

function toLatin1(b) {
  const parts = [];
  for (let i = 0; i < b.length; i += 0x8000) parts.push(String.fromCharCode.apply(null, b.subarray(i, i + 0x8000)));
  return parts.join('');
}
function fromLatin1(s) { const b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); return b; }
const unhash = n => n.replace(/#([0-9A-Fa-f]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));

// Own inflate: keeps what it has unpacked when the data ends badly, as PDF readers do. The browser's
// DecompressionStream throws everything away on a wrong checksum or a byte too many, and the script stays hidden.
const LB = [3,4,5,6,7,8,9,10,11,13,15,17,19,23,27,31,35,43,51,59,67,83,99,115,131,163,195,227,258];
const LX = [0,0,0,0,0,0,0,0,1,1,1,1,2,2,2,2,3,3,3,3,4,4,4,4,5,5,5,5,0];
const DB = [1,2,3,4,5,7,9,13,17,25,33,49,65,97,129,193,257,385,513,769,1025,1537,2049,3073,4097,6145,8193,12289,16385,24577];
const DX = [0,0,0,0,1,1,2,2,3,3,4,4,5,5,6,6,7,7,8,8,9,9,10,10,11,11,12,12,13,13];
const CO = [16,17,18,0,8,7,9,6,10,5,11,4,12,3,13,2,14,1,15];
function table(len) {
  const count = new Uint16Array(16), off = new Uint16Array(16), sym = new Uint16Array(len.length);
  for (const l of len) count[l]++;
  count[0] = 0;
  for (let i = 1; i < 16; i++) off[i] = off[i - 1] + count[i - 1];
  len.forEach((l, i) => { if (l) sym[off[l]++] = i; });
  return { count, sym };
}
function inflate(src, room) {
  let p = (src.length > 1 && (src[0] & 15) === 8 && ((src[0] << 8) | src[1]) % 31 === 0) ? 2 : 0, bit = 0, n = 0, cut = false, whole = false;
  let out = new Uint8Array(Math.min(room, Math.max(1024, src.length * 4)));
  const END = {}, head = p === 2;
  const b1 = () => { if (p >= src.length) throw END; const v = (src[p] >> bit) & 1; if (++bit === 8) { bit = 0; p++; } return v; };
  const bits = k => { let v = 0; for (let i = 0; i < k; i++) v |= b1() << i; return v; };
  const put = v => { if (n >= room) { cut = true; throw END; } if (n === out.length) { const g = new Uint8Array(Math.min(room, n * 2)); g.set(out); out = g; } out[n++] = v; };
  const next = t => { let code = 0, first = 0, index = 0; for (let l = 1; l < 16; l++) { code |= b1(); const c = t.count[l]; if (code - first < c) return t.sym[index + code - first]; index += c; first = (first + c) << 1; code <<= 1; } throw END; };
  try {
    for (let last = 0; !last;) {
      last = b1(); const type = bits(2);
      if (type === 0) {
        if (bit) { bit = 0; p++; }
        if (p + 4 > src.length) throw END;
        let k = src[p] | (src[p + 1] << 8); if ((k ^ (src[p + 2] | (src[p + 3] << 8))) !== 0xffff) throw END; p += 4;
        while (k--) { if (p >= src.length) throw END; put(src[p++]); }
      } else if (type < 3) {
        let lt, dt;
        if (type === 1) {
          lt = table(Array.from({ length: 288 }, (_, i) => i < 144 ? 8 : i < 256 ? 9 : i < 280 ? 7 : 8)); dt = table(Array(30).fill(5));
        } else {
          const nl = bits(5) + 257, nd = bits(5) + 1, nc = bits(4) + 4, cl = Array(19).fill(0), len = [];
          for (let i = 0; i < nc; i++) cl[CO[i]] = bits(3);
          const ct = table(cl);
          while (len.length < nl + nd) {
            const s = next(ct);
            if (s < 16) len.push(s);
            else { const v = s === 16 ? len[len.length - 1] ?? 0 : 0; let r = s === 16 ? 3 + bits(2) : s === 17 ? 3 + bits(3) : 11 + bits(7); while (r--) len.push(v); }
          }
          lt = table(len.slice(0, nl)); dt = table(len.slice(nl, nl + nd));
        }
        for (let s; (s = next(lt)) !== 256;) {
          if (s < 256) { put(s); continue; }
          s -= 257; if (s > 28) throw END;
          let k = LB[s] + bits(LX[s]); const d = next(dt); if (d > 29) throw END;
          const back = DB[d] + bits(DX[d]); if (back > n) throw END;
          while (k--) put(out[n - back]);
        }
      } else throw END;
    }
    whole = head;
  } catch (e) { if (e !== END) throw e; }
  return { data: out.subarray(0, n), cut, whole };
}
function hex(b) {
  const h = toLatin1(b).split('>')[0].replace(/[^0-9A-Fa-f]/g, ''), o = new Uint8Array(Math.ceil(h.length / 2));
  for (let i = 0; i < o.length; i++) o[i] = parseInt((h.substr(i * 2, 2) + '0').slice(0, 2), 16);
  return { data: o, ok: /^[0-9A-Fa-f\s\0]*>\s*$/.test(toLatin1(b)) };
}
function a85(b) {
  const s = toLatin1(b).replace(/\s+/g, '').replace(/^<~/, '').split('~')[0], o = [];
  for (let i = 0; i < s.length;) {
    if (s[i] === 'z') { o.push(0, 0, 0, 0); i++; continue; }
    const c = s.slice(i, i + 5), f = c.padEnd(5, 'u'); let n = 0; i += 5;
    for (let k = 0; k < 5; k++) n = n * 85 + (f.charCodeAt(k) - 33);
    for (let k = 0; k < c.length - 1; k++) o.push(Math.floor(n / 2 ** (24 - 8 * k)) & 255);
  }
  // ASCII85 text may hold the word "endstream" itself, and then we have only its first half: no proper end, not read.
  return { data: new Uint8Array(o), ok: /^(<~)?[!-uz\s\0]*~>\s*$/.test(toLatin1(b)) };
}

// Reads one dictionary as a PDF reader does: comments, strings and nested parts are skipped as what they are.
// Returns its own (top) keys only. A key that stands there twice is remembered: readers disagree on which one counts.
// Exactly the six blanks of the PDF standard: \s knows more, and a name would end too early.
const WS = /[\0\t\n\f\r ]/, END_NAME = /[\0\t\n\f\r <>\[\](){}\/%]/;
function skip(t, p, b) { // white space and comments
  for (;;) {
    if (--b.left < 0) return p;
    if (p < t.length && WS.test(t[p])) p++;
    else if (t[p] === '%') { while (p < t.length && t[p] !== '\n' && t[p] !== '\r') { p++; b.left--; } }
    else return p;
  }
}
function token(t, p, b) { // [kind, text, next position]
  p = skip(t, p, b);
  const c = t[p], q = p;
  if (p >= t.length || b.left < 0) return ['end', '', t.length];
  if (c === '(') {
    let deep = 0;
    for (; p < t.length && b.left-- > 0; p++) { if (t[p] === '\\') p++; else if (t[p] === '(') deep++; else if (t[p] === ')' && --deep === 0) return ['string', '', p + 1]; }
    return ['end', '', t.length];
  }
  if (c === '<' && t[p + 1] === '<') return ['<<', '', p + 2];
  if (c === '>' && t[p + 1] === '>') return ['>>', '', p + 2];
  if (c === '<') { while (p < t.length && t[p] !== '>' && b.left-- > 0) p++; return ['string', '', p + 1]; }
  if (c === '[' || c === ']') return [c, '', p + 1];
  if (c === '/') { p++; while (p < t.length && !END_NAME.test(t[p]) && b.left-- > 0) p++; return ['name', unhash(t.slice(q + 1, p)), p]; }
  p++; while (p < t.length && !END_NAME.test(t[p]) && b.left-- > 0) p++;
  return ['word', t.slice(q, p), p];
}
function readDict(t, p, b) { // p stands behind the first "<<"
  const top = new Map(), twice = new Set(), all = new Set(); let key = null, deep = 0;
  for (;;) {
    const [kind, text, next] = token(t, p, b); p = next;
    if (kind === 'end') return null;
    if (deep === 0 && kind === '>>') return { top, twice, all, end: p };
    if (kind === 'name') all.add(text);
    if (deep === 0 && kind === 'name' && (key === null || top.get(key).length)) {
      // a name after a finished value is the next key; "/Type /ObjStm" gives the value first
      if (top.has(text)) twice.add(text);
      key = text; top.set(key, []); continue;
    }
    if (key !== null) top.get(key).push(kind === 'name' ? '/' + text : kind === 'word' ? text : kind);
    if (kind === '<<' || kind === '[') deep++;
    else if ((kind === '>>' || kind === ']') && --deep < 0) return null; // a closing bracket too many: readers disagree
  }
}

function unpack(d, body, room) {
  let b = fromLatin1(body), ok = true;
  const f = d.top.get('Filter') || [], parms = (d.top.get('DecodeParms') || d.top.get('DP') || []);
  if (['Filter', 'DecodeParms', 'DP', 'Type', 'N', 'First'].some(k => d.twice.has(k)) || d.top.has('F')) ok = false;
  const at = parms.indexOf('/Predictor');
  if (parms.includes('R') || (at >= 0 && parms[at + 1] !== '1')) ok = false;
  for (const name of f) {
    if (name === '[' || name === ']' || name === 'null') continue;
    if (name === '/FlateDecode' || name === '/Fl') { const r = inflate(b, room); b = r.data; if (r.cut || !r.whole) ok = false; }
    else if (name === '/ASCIIHexDecode' || name === '/AHx') { const r = hex(b); b = r.data; if (!r.ok) ok = false; }
    else if (name === '/ASCII85Decode' || name === '/A85') { const r = a85(b); b = r.data; if (!r.ok) ok = false; }
    else { ok = false; break; }
  }
  return { data: b, ok };
}

const NAME = /\/([^\s\0<>\[\](){}\/%]*)/g;
const namesIn = s => [...s.matchAll(NAME)].map(m => unhash(m[1]));

export async function checkPdf(bytes) {
  const raw = toLatin1(bytes);
  // Readers accept the header anywhere in the first 1024 bytes.
  if (!raw.slice(0, 1029).includes('%PDF-')) {
    return { file: '(uploaded)', format_ok: false, verdict: 'unreadable', summary: 'Not a PDF (no %PDF- header).' };
  }
  // 1. Split the file into objects and stream data. Every "obj" is looked at, also one that seems to stand inside
  // a stream: a comment or a string can pretend to open a stream and so hide the objects behind it.
  const texts = [], packed = [], data = [], budget = { left: 4 * raw.length + 1e6 };
  let from = 0, unread = 0, inner = 0, look = 4 * raw.length + 1e6, m; const re = /obj/g;
  while ((m = re.exec(raw)) !== null) {
    if (raw.slice(m.index - 3, m.index) === 'end') continue;
    const open = skip(raw, m.index + 3, budget);
    if (budget.left < 0) { unread++; break; } // built to keep us busy: say that it was not read
    if (raw[open] !== '<' || raw[open + 1] !== '<') continue;
    const d = readDict(raw, open + 2, budget);
    if (!d) { unread++; continue; }
    // An "obj" inside a part that was already read stands in a comment or a string there. What its "stream" seems to
    // swallow belongs to the real object, so it is read as text.
    const fake = m.index < inner; inner = Math.max(inner, d.end);
    let start = skip(raw, d.end, budget);
    if (raw.slice(start, start + 6) !== 'stream') continue;
    start += 6; while (raw[start] === ' ' || raw[start] === '\t') start++;
    if (raw[start] === '\r') start++; if (raw[start] === '\n') start++;
    let end = raw.indexOf('endstream', start); const open_end = end === -1; if (open_end) end = raw.length;
    // Honest streams do not overlap. Thousands that all run to the end of the file are there to keep us busy.
    if ((look -= end - start) < 0) { unread++; break; }
    const item = { d, body: raw.slice(start, end) };
    if (d.all.has('ObjStm') || (d.top.has('N') && d.top.has('First'))) packed.push(item); else data.push(item);
    if (start >= from && !open_end) {
      texts.push(raw.slice(from, start));
      if (fake || /obj[\s\0%<\[]/.test(item.body)) texts.push(item.body);
      from = end;
    }
  }
  texts.push(raw.slice(from));
  // 2. Unpack the object streams. Anything that cannot be unpacked is reported, not passed over.
  let room = MAX_UNPACKED;
  const inside = new Map(); // number of an object in a packed part -> every place where it stands
  let vague = false; // a list that is not plain numbers, as many as it says: we may miss a newer copy of an object
  for (const { d, body } of packed) {
    const r = unpack(d, body, room);
    // LaTeX keeps the harmless "open at page 1" in here, so the place is looked up. Without a plain /First it is not known.
    const t = toLatin1(r.data), f = d.top.get('First') || [], first = f.length === 1 && /^\d+$/.test(f[0]) ? +f[0] : NaN;
    const head = first >= 0 ? t.slice(0, first) : '', list = head.match(/\d+/g) || [];
    if (!r.ok || !/^[\d\s\0]*$/.test(head) || (d.top.get('N') || []).join() !== String(list.length / 2)) vague = true;
    for (let i = 0; i < list.length; i += 2) { const n = +list[i]; if (!inside.has(n)) inside.set(n, []); inside.get(n).push([t, r.ok ? first + +list[i + 1] : NaN]); }
    texts.push(t); room -= r.data.length; if (!r.ok) unread++;
  }
  // Other packed parts (page text, fonts) run nothing in a reader. They are looked through for the long names only,
  // up to a limit, and photos are left out.
  let extra = 16 * 1024 * 1024;
  for (const d of data.slice()) {
    if (extra <= 0 || [...d.d.top.values()].flat().some(n => /^\/(DCTDecode|DCT|JPXDecode|JBIG2Decode|CCITTFaxDecode|CCF|Image)$/.test(n))) continue;
    const r = unpack(d.d, d.body, Math.min(extra, 2 * 1024 * 1024));
    extra -= r.data.length; data.push({ body: toLatin1(r.data) });
  }
  // 3. Count whole names.
  const all = texts.join('\0'), hits = {};
  const see = n => { hits[n] = (hits[n] || 0) + 1; };
  let chased = 0; const known = new Map();
  const target = at => {
    if (++chased > 20) return false; // an OpenAction that only says on which page to open is in most files and runs nothing
    // Calm is only a place to open at, or one plain jump inside this file that nothing follows.
    const calm = (p, t = all) => {
      if (t[p] === '[') return true;
      if (t[p] !== '<' || t[p + 1] !== '<') return false;
      const d = readDict(t, p + 2, { left: 20000 });
      return !!d && !d.twice.size && (d.top.get('S') || []).join() === '/GoTo' && !d.top.has('Next');
    };
    const p = skip(all, at, { left: 20000 }), ref = all.slice(p, p + 60).match(/^(\d+)[\s\0]+(\d+)[\s\0]+R/);
    if (!ref) return calm(p);
    if (vague) return false;
    if (known.has(+ref[1])) return known.get(+ref[1]);
    // A file may hold an object several times and readers take the last one: every copy has to be calm.
    const gap = '(?:[\\s\\0]|%[^\\r\\n]*[\\r\\n])+', copies = [...all.matchAll(new RegExp('(?:^|[^0-9])0*' + +ref[1] + gap + '\\d+' + gap + 'obj', 'g'))];
    const packs = inside.get(+ref[1]) || [];
    const all_calm = copies.length + packs.length > 0 && packs.length < 50 && packs.every(([t, at]) => at >= 0 && calm(skip(t, at, { left: 20000 }), t)) && copies.every(o => calm(skip(all, o.index + o[0].length, { left: 20000 })));
    known.set(+ref[1], all_calm); return all_calm;
  };
  for (const x of all.matchAll(NAME)) { const n = unhash(x[1]); if (n === 'OpenAction' && target(x.index + x[0].length)) continue; see(n); }
  // The telling names are also looked for inside other stream data, in case an object hides behind a false "stream".
  // Not /AA and /JS: three bytes of a photo can spell them.
  const LONG = new Set(['JavaScript', 'Launch', 'EmbeddedFile', 'EmbeddedFiles', 'SubmitForm', 'RichMedia', 'OpenAction', 'URI', 'GoToR', 'GoToE', 'ImportData', 'Rendition']);
  for (const d of data) for (const x of d.body.matchAll(NAME)) { if (x[1].length < 3 || x[1].length > 40) continue; const n = unhash(x[1]); if (LONG.has(n)) see(n); }
  const risks = {};
  for (const [key, list] of SIGNS) { const c = list.reduce((s, n) => s + (hits[n] || 0), 0); if (c) risks[key] = c; }
  const keys = Object.keys(risks), encrypted = !!hits.Encrypt, only_links = !encrypted && !unread && keys.length > 0 && keys.every(k => k === 'uri_links');
  const base = { file: '(uploaded)', format_ok: true, pages_not_rendered: true, encrypted, unread_parts: unread, only_links, risks };
  if (keys.length) return { ...base, verdict: 'risks_found', summary: 'Found: ' + keys.map(k => TEXT[k]).join('; ') };
  if (encrypted) return { ...base, verdict: 'encrypted_unverified', summary: 'This PDF is encrypted, so its contents could not be fully inspected. Treat with caution.' };
  if (unread) return { ...base, verdict: 'not_fully_read', summary: `${unread} packed part(s) of this PDF could not be fully read. Treat with caution.` };
  return { ...base, verdict: 'clean', summary: 'Nothing found by these checks.' };
}
