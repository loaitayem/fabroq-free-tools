/* (c) 2026 FABROQ LLC. Terms of use: https://loaitayem.github.io/fabroq-free-tools/terms/ */
// Spreadsheet checker that runs in the visitor's browser. The file never leaves the computer and is never opened as a
// workbook: it is read as a zip. It says "nothing found by these checks", never "safe", and it says what it could not read.
import { inflate } from './inflate.js';

const MAX_PART = 64 * 1024 * 1024, MAX_ALL = 256 * 1024 * 1024;
export const TEXT = {
  macros: 'Macros: small programs that can run when the file is opened',
  old_macros: 'Old style (Excel 4) macro sheets',
  server_links: 'A link to a file or server outside this file, which Excel may contact by itself',
  other_workbooks: 'Values taken from another workbook',
  dde: 'DDE: a formula that can start another program',
  web_calls: 'A formula that fetches something from the web',
  data_connections: 'A saved connection to outside data',
  embedded: 'Another file or object inside the workbook',
  active_x: 'ActiveX controls',
  web_addins: 'A web add-in, which can open a web page beside the workbook',
  web_links: 'Links to web or mail addresses, which open when clicked',
};
const dec = b => {
  if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder('utf-16le').decode(b);
  if (b[0] === 0xfe && b[1] === 0xff) return new TextDecoder('utf-16be').decode(b);
  if (b[0] === 0x3c && b[1] === 0) return new TextDecoder('utf-16le').decode(b);
  if (b[0] === 0 && b[1] === 0x3c) return new TextDecoder('utf-16be').decode(b);
  return new TextDecoder('utf-8').decode(b);
};
const CRC = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n; });
const crc32 = b => { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const plain = s => s.replace(/&(?:#(\d+)|#x([0-9a-f]+)|(amp|lt|gt|quot|apos));/gi, (_, d, h, n) =>
  n ? { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }[n.toLowerCase()] : String.fromCodePoint(Math.min(0x10ffff, d ? +d : parseInt(h, 16))));

// Reads XML as a program would: comments are skipped, CDATA is text, a > inside quotes ends nothing, any prefix is allowed.
// open(name, attributes, isRoot) and formula(text) are called; the answer is false when the part ends badly or is unusual.
const LONG = 65536; // Excel allows 8,192 characters in a formula; nothing honest in a tag is longer than this
const FORMULA = new Set(['f', 'formula', 'formula1', 'formula2', 'definedname', 'calculatedcolumnformula', 'totalsrowformula', 'oldformula']);
function attributes(s) {
  const o = {};
  // The value may be missing in the pattern, so that a very long name without one is read once and not again from every letter.
  for (const m of s.matchAll(/([^\s=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'))?/g)) if ((m[2] ?? m[3]) !== undefined) o[m[1].toLowerCase()] = plain(m[2] ?? m[3]);
  return o;
}
function readXml(t, open, formula) {
  let i = 0, first = true, inside = '', text = '';
  const coding = (t.slice(0, 200).match(/^\s*<\?xml[^>]*\bencoding\s*=\s*["']([^"']+)/i) || [])[1];
  let ok = !coding || /^(utf-?8|utf-?16(le|be)?|us-ascii|iso-8859-\d+|windows-125\d)$/i.test(coding);
  while (i < t.length) {
    if (t[i] !== '<') { let j = t.indexOf('<', i); if (j < 0) j = t.length; if (inside) text += plain(t.slice(i, j)); i = j; continue; }
    if (t.startsWith('<!--', i)) { const j = t.indexOf('-->', i + 4); if (j < 0) return false; i = j + 3; continue; }
    if (t.startsWith('<![CDATA[', i)) { const j = t.indexOf(']]>', i); if (j < 0) return false; if (inside) text += t.slice(i + 9, j); i = j + 3; continue; }
    if (t.startsWith('<?', i)) { const j = t.indexOf('?>', i); if (j < 0) return false; i = j + 2; continue; }
    if (t[i + 1] === '!') ok = false; // a DOCTYPE: Excel writes none, and it can give text other names
    let j = i + 1;
    for (; j < t.length && t[j] !== '>'; j++) if (t[j] === '"' || t[j] === "'") { j = t.indexOf(t[j], j + 1); if (j < 0) return false; }
    if (j >= t.length || j - i > LONG) return false;
    const close = t[i + 1] === '/', body = t.slice(i + (close ? 2 : 1), j), name = body.match(/^[^\s\/]*/)[0].replace(/^.*:/, '').toLowerCase();
    if (close) { if (name === inside) { if (text.length > LONG) ok = false; else formula(text); inside = ''; } }
    else if (body[0] !== '!') { open(name, body, first); first = false; if (!inside && FORMULA.has(name) && !body.endsWith('/')) { inside = name; text = ''; } }
    i = j + 1;
  }
  // No tag at all, or zero characters: an empty part or a coding this check does not read (UTF-32, EBCDIC).
  return ok && !inside && !first && !t.includes('\0');
}
// The first sign of an XML part, in any of the codings it may have.
const looksXml = b => { for (let i = 0; i < Math.min(b.length, 64); i++) { if (b[i] === 0x3c) return true; if (![0, 9, 10, 13, 32, 0xef, 0xbb, 0xbf, 0xfe, 0xff].includes(b[i])) return false; } return b.length > 0; };
// Parts that are not XML and that are known to do nothing by themselves.
const QUIET = /\.(png|jpe?g|gif|bmp|tiff?|emf|wmf|ico|webp|wdp|svg|fntdata|odttf)$|(^|\/)(printersettings|customproperty)[^/]*\.bin$/;

function entries(b) {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength), u16 = o => v.getUint16(o, true), u32 = o => v.getUint32(o, true);
  let e = -1;
  for (let i = b.length - 22; i >= Math.max(0, b.length - 65557); i--) if (u32(i) === 0x06054b50) { e = i; break; }
  if (e < 0) return null;
  const list = [], n = u16(e + 10); let o = u32(e + 16);
  for (let i = 0; i < n && o + 46 <= b.length && u32(o) === 0x02014b50; i++) {
    const nl = u16(o + 28), at = u32(o + 42);
    const name = new TextDecoder().decode(b.subarray(o + 46, o + 46 + nl)).replace(/\\/g, '/').replace(/^\/+/, '');
    list.push({ name, method: u16(o + 10), secret: (u16(o + 8) & 1) === 1, crc: u32(o + 16), packed: u32(o + 20), size: u32(o + 24), at });
    o += 46 + nl + u16(o + 30) + u16(o + 32);
  }
  // Two endings in one file: programs may disagree on which list of parts counts, so this check cannot vouch for either.
  let ends = 0;
  for (let i = b.length - 22; i >= Math.max(0, b.length - 65557); i--) if (u32(i) === 0x06054b50) ends++;
  list.complete = list.length === n && ends === 1 && e + 22 + u16(e + 20) === b.length;
  for (const x of list) x.start = x.at + 30 <= b.length && u32(x.at) === 0x04034b50 ? x.at + 30 + u16(x.at + 26) + u16(x.at + 28) : -1;
  return list;
}

export function checkXlsx(bytes) {
  const no = (verdict, summary) => ({ format_ok: false, risks: {}, unread_parts: [], verdict, summary });
  if (bytes.length > 8 && [0xd0, 0xcf, 0x11, 0xe0].every((x, i) => bytes[i] === x)) {
    return no('locked_or_old', 'This is an older .xls file or a workbook with a password. This check cannot look inside it.');
  }
  let list = null;
  try { list = entries(bytes); } catch { /* not a zip */ }
  if (!list || !list.some(x => x.name.toLowerCase() === '[content_types].xml')) return no('unreadable', 'This is not an Excel workbook (.xlsx, .xlsm).');
  const risks = {}, unread = [], other = [], used = new Set(), add = (k, v) => { (risks[k] ||= new Set()).add(v); };
  if (!list.complete) unread.push('list of parts');
  let room = MAX_ALL;
  for (const x of list) {
    const n = x.name.toLowerCase();
    if (n.endsWith('/')) continue;
    if (/vbaproject[^/]*\.bin$/.test(n)) add('macros', x.name);
    if (/(^|\/)macrosheets\//.test(n)) add('old_macros', x.name);
    if (/(^|\/)(embeddings\/|oleobject[^/]*\.bin$)/.test(n)) add('embedded', x.name);
    if (/(^|\/)activex\//.test(n)) add('active_x', x.name);
    const named = /\.(xml|rels|vml)$/.test(n); let data = null, whole = false;
    if (x.start >= 0 && !x.secret && room > 0) {
      const body = bytes.subarray(x.start, Math.min(bytes.length, x.start + (x.packed || 0)));
      // The name of a part says nothing about what it is: look at how it begins.
      const head = x.method === 0 ? body : x.method === 8 ? inflate(body, 64, true).data : null;
      if (head && !named && !looksXml(head)) {
        if (!QUIET.test(n) && !/vbaproject[^/]*\.bin$|(^|\/)(embeddings|activex)\/|oleobject[^/]*\.bin$/.test(n)) other.push(x.name);
        continue;
      }
      if (x.method === 0) data = body;
      else if (x.method === 8) data = inflate(body, Math.min(MAX_PART, room), true).data;
      // A damaged part can unpack into rubbish without an error; the zip's own checksum shows it.
      whole = !!data && crc32(data) === x.crc;
    }
    if (!data) { unread.push(x.name); continue; }
    room -= data.length;
    let root = '', dde = false;
    const fine = readXml(dec(data), (tag, body, isRoot) => {
      if (isRoot) {
        root = tag;
        if (tag === 'macrosheet') add('old_macros', x.name);
        if (tag === 'taskpanes' || tag === 'webextension') add('web_addins', x.name);
      }
      if (tag === 'datamashup') add('data_connections', x.name);
      if (root === 'xml') for (const [k, v] of Object.entries(attributes(body))) if (/(^|:)(src|href|althref)$/.test(k) && /^\s*(https?:|ftp:|file:|[\\/]{2})/i.test(v)) add('server_links', v.trim());
      if (tag === 'ddelink') { dde = true; add('dde', x.name); }
      if (root === 'connections' && tag === 'connection') add('data_connections', x.name);
      if (root === 'types' && (tag === 'override' || tag === 'default')) {
        const type = attributes(body).contenttype || '';
        if (/vbaProject/i.test(type)) add('macros', 'named in the list of parts');
        if (/macrosheet\+xml/i.test(type)) add('old_macros', 'named in the list of parts');
        if (/activeX/i.test(type)) add('active_x', 'named in the list of parts');
      }
      if (root === 'relationships' && tag === 'relationship') {
        const a = attributes(body), to = (a.target || '').trim(), type = (a.type || '').trim();
        if (!/^\s*External\s*$/i.test(a.targetmode || '')) {
          const kind = type.replace(/^.*\//, '').toLowerCase();
          const k = { vbaproject: 'macros', xlmacrosheet: 'old_macros', xlintlmacrosheet: 'old_macros', oleobject: 'embedded', package: 'embedded', control: 'active_x', activexcontrolbinary: 'active_x', webextension: 'web_addins', webextensiontaskpanes: 'web_addins' }[kind];
          if (k) { const part = to.replace(/^.*\//, ''); if (!risks[k] || risks[k].size < 200 && ![...risks[k]].some(v => v.endsWith(part))) add(k, to); used.add(part.toLowerCase()); }
        }
        else if (/\/hyperlink$/i.test(type) && /^(https?|mailto|ftp|tel):/i.test(to)) add('web_links', to);
        else if (/\/externalLinkPath|\/xlExternalLinkPath|\/externalLink/i.test(type) && !/^(https?:|ftp:|file:\/\/[^/]|[\\/]{2})/i.test(to)) add('other_workbooks', to);
        else if (/\/hyperlink$/i.test(type) && !/^(file:|[\\/]{2}|[a-z][a-z0-9+.-]+:)/i.test(to)) add('web_links', to);
        else add('server_links', to);
      }
    }, raw => {
      // Sheet names stand in '...' and may hold a ", texts stand in "..." and may hold a ': take both in the order they come.
      const texts = [], f = raw.replace(/'(?:[^']|'')*'|"(?:[^"]|"")*"/g, q => {
        const v = q.slice(1, -1).trim();
        if (q[0] === '"') { texts.push(v); return '""'; }
        if (/^\[?(https?:|ftp:|file:|[\\/]{2})/i.test(v)) add('server_links', v); else if (/^[a-z]:[\\/].*\[/i.test(v)) add('other_workbooks', v);
        return "''";
      });
      if (/\b(?:WEBSERVICE|IMAGE|IMPORTDATA|IMPORTXML|IMPORTHTML|IMPORTFEED|IMPORTRANGE|RTD|STOCKHISTORY|TRANSLATE|DETECTLANGUAGE|COPILOT|PY)\s*\(/i.test(f)) add('web_calls', x.name);
      if (/\b(?:EXEC|CALL|EVALUATE|REGISTER|REGISTER\.ID)\s*\(/i.test(f)) add('old_macros', x.name);
      // Outside of quotes and table columns a | has one meaning in a formula: program|topic!item.
      if (/\|[^|\[\]]*!/.test(f)) add('dde', x.name);
      if (/\bHYPERLINK\s*\(/i.test(f)) {
        const far = texts.find(v => /^(file:|[\\/]{2})/i.test(v)), web = texts.find(v => /^(https?|mailto|ftp|tel):/i.test(v));
        if (far) add('server_links', far); else if (web) add('web_links', web); else if (!/HYPERLINK\s*\(\s*"#/i.test(raw)) add('web_links', 'HYPERLINK formula in ' + x.name);
      }
    });
    if (root === 'externallink' && !dde) add('other_workbooks', x.name);
    if (!whole || !fine) unread.push(x.name);
  }
  // A part that is neither XML nor a known quiet kind: a binary workbook (.xlsb), or something this check does not know.
  for (const o of other) if (!used.has(o.replace(/^.*\//, '').toLowerCase())) unread.push(o);
  const out = {}; for (const k of Object.keys(TEXT)) if (risks[k]) out[k] = [...risks[k]];
  const keys = Object.keys(out), only_links = !unread.length && keys.length === 1 && keys[0] === 'web_links';
  const base = { format_ok: true, risks: out, only_links, unread_parts: unread };
  if (keys.length) return { ...base, verdict: 'risks_found', summary: 'Found: ' + keys.map(k => TEXT[k]).join('; ') };
  if (unread.length) return { ...base, verdict: 'not_fully_read', summary: `${unread.length} part(s) could not be fully read.` };
  return { ...base, verdict: 'clean', summary: 'Nothing found by these checks.' };
}
