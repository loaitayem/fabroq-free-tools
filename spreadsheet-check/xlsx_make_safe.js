/* (c) 2026 FABROQ LLC. Terms of use: https://loaitayem.github.io/fabroq-free-tools/terms/ */
// Client-side spreadsheet Make-Safe sanitizer. Runs 100% in the visitor's browser (zero network calls).
// Pairs directly with ./xlsx_check.js: strips macros, Excel 4 macro sheets, external relationships, DDE/external links,
// embedded OLE/ActiveX/web-addins/connections, and external/web/DDE/XLM formulas while keeping cell values and normal formulas,
// then re-verifies the output bytes through checkXlsx() before offering a download. Any part that cannot be read or proven
// clean causes an explicit refusal rather than a partial or uncertain file.
import { inflate } from './inflate.js';
import { checkXlsx, TEXT } from './xlsx_check.js';

const MAX_ENTRIES = 4096;
const MAX_PART = 64 * 1024 * 1024;
const MAX_ALL = 256 * 1024 * 1024;
const MAX_RATIO = 200;
const LONG = 65536;

const FORMULA = new Set([
  'f', 'formula', 'formula1', 'formula2', 'definedname',
  'calculatedcolumnformula', 'totalsrowformula', 'oldformula',
]);

const DROP_REL_KINDS = {
  vbaproject: 'macros',
  xlmacrosheet: 'old_macros',
  xlintlmacrosheet: 'old_macros',
  oleobject: 'embedded',
  package: 'embedded',
  control: 'active_x',
  activexcontrolbinary: 'active_x',
  webextension: 'web_addins',
  webextensiontaskpanes: 'web_addins',
  externallink: 'other_workbooks',
  externallinkpath: 'other_workbooks',
  xlexternallinkpath: 'other_workbooks',
  connections: 'data_connections',
  querytable: 'data_connections',
};

const QUIET = /\.(png|jpe?g|gif|bmp|tiff?|emf|wmf|ico|webp|wdp|svg|fntdata|odttf)$|(^|\/)(printersettings|customproperty)[^/]*\.bin$/;

const CRC = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n;
});

const crc32 = b => {
  let c = 0xffffffff;
  for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};

const dec = b => {
  if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder('utf-16le').decode(b);
  if (b[0] === 0xfe && b[1] === 0xff) return new TextDecoder('utf-16be').decode(b);
  if (b[0] === 0x3c && b[1] === 0) return new TextDecoder('utf-16le').decode(b);
  if (b[0] === 0 && b[1] === 0x3c) return new TextDecoder('utf-16be').decode(b);
  return new TextDecoder('utf-8').decode(b);
};

const encUtf8 = s => new TextEncoder().encode(s);

const plain = s => s.replace(/&(?:#(\d+)|#x([0-9a-f]+)|(amp|lt|gt|quot|apos));/gi, (_, d, h, n) =>
  n ? { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }[n.toLowerCase()]
    : String.fromCodePoint(Math.min(0x10ffff, d ? +d : parseInt(h, 16))));

function attributes(s) {
  const o = {};
  for (const m of s.matchAll(/([^\s=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'))?/g)) {
    if ((m[2] ?? m[3]) !== undefined) o[m[1].toLowerCase()] = plain(m[2] ?? m[3]);
  }
  return o;
}

const looksXml = b => {
  for (let i = 0; i < Math.min(b.length, 64); i++) {
    if (b[i] === 0x3c) return true;
    if (![0, 9, 10, 13, 32, 0xef, 0xbb, 0xbf, 0xfe, 0xff].includes(b[i])) return false;
  }
  return b.length > 0;
};

function unsafeRawName(raw) {
  if (!raw || raw.startsWith('/') || raw.startsWith('\\') || /^[a-z]:/i.test(raw)) return true;
  return raw.replace(/\\/g, '/').split('/').includes('..');
}

function resolveRelTarget(relsPartName, target) {
  if (!target) return '';
  const clean = target.replace(/\\/g, '/').trim();
  if (clean.startsWith('/')) return clean.replace(/^\/+/, '');
  const idx = relsPartName.toLowerCase().lastIndexOf('/_rels/');
  const baseDir = idx >= 0 ? relsPartName.slice(0, idx) : '';
  const segs = (baseDir ? baseDir.split('/') : []).concat(clean.split('/'));
  const out = [];
  for (const s of segs) {
    if (!s || s === '.') continue;
    if (s === '..') out.pop();
    else out.push(s);
  }
  return out.join('/');
}

function ownerPartForRels(relsPartName) {
  const m = relsPartName.match(/^(.*\/)?_rels\/(.*)\.rels$/i);
  if (!m) return '';
  return ((m[1] || '') + m[2]).toLowerCase();
}

function parseZipEntries(b) {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const u16 = o => v.getUint16(o, true), u32 = o => v.getUint32(o, true);
  let e = -1;
  for (let i = b.length - 22; i >= Math.max(0, b.length - 65557); i--) {
    if (u32(i) === 0x06054b50) { e = i; break; }
  }
  if (e < 0) return null;
  let ends = 0;
  for (let i = b.length - 22; i >= Math.max(0, b.length - 65557); i--) {
    if (u32(i) === 0x06054b50) ends++;
  }
  const n = u16(e + 10);
  if (n > MAX_ENTRIES) return { bomb: `Too many parts (${n} > ${MAX_ENTRIES}).` };
  const list = [];
  let o = u32(e + 16), totalSize = 0;
  for (let i = 0; i < n && o + 46 <= b.length && u32(o) === 0x02014b50; i++) {
    const nl = u16(o + 28), at = u32(o + 42);
    const rawName = new TextDecoder().decode(b.subarray(o + 46, o + 46 + nl));
    const name = rawName.replace(/\\/g, '/').replace(/^\/+/, '');
    const packed = u32(o + 20), size = u32(o + 24);
    totalSize += size;
    if (size > MAX_PART || totalSize > MAX_ALL) {
      return { bomb: `Decompressed size exceeds browser safety limit.` };
    }
    if (packed > 0 && size / packed > MAX_RATIO) {
      return { bomb: `Part ${name} expands ${Math.floor(size / packed)}x (zip-bomb guard).` };
    }
    list.push({
      rawName, name, method: u16(o + 10), secret: (u16(o + 8) & 1) === 1,
      crc: u32(o + 16), packed, size, at,
    });
    o += 46 + nl + u16(o + 30) + u16(o + 32);
  }
  list.complete = list.length === n && ends === 1 && e + 22 + u16(e + 20) === b.length;
  for (const x of list) {
    x.start = x.at + 30 <= b.length && u32(x.at) === 0x04034b50
      ? x.at + 30 + u16(x.at + 26) + u16(x.at + 28) : -1;
  }
  return list;
}

function classifyFormulaRisks(raw) {
  const hits = new Set();
  const texts = [];
  const f = raw.replace(/'(?:[^']|'')*'|"(?:[^"]|"")*"/g, q => {
    const v = q.slice(1, -1).trim();
    if (q[0] === '"') { texts.push(v); return '""'; }
    if (/^\[?(https?:|ftp:|file:|[\\/]{2})/i.test(v)) hits.add('server_links');
    else if (/^[a-z]:[\\/].*\[/i.test(v)) hits.add('other_workbooks');
    return "''";
  });
  if (/\b(?:WEBSERVICE|IMAGE|IMPORTDATA|IMPORTXML|IMPORTHTML|IMPORTFEED|IMPORTRANGE|RTD|STOCKHISTORY|TRANSLATE|DETECTLANGUAGE|COPILOT|PY)\s*\(/i.test(f)) {
    hits.add('web_calls');
  }
  if (/\b(?:EXEC|CALL|EVALUATE|REGISTER|REGISTER\.ID)\s*\(/i.test(f)) {
    hits.add('old_macros');
  }
  if (/\|[^|\[\]]*!/.test(f)) hits.add('dde');
  if (/\bHYPERLINK\s*\(/i.test(f)) {
    const far = texts.find(v => /^(file:|[\\/]{2})/i.test(v));
    const web = texts.find(v => /^(https?|mailto|ftp|tel):/i.test(v));
    if (far) hits.add('server_links');
    else if (web) hits.add('web_links');
    else if (!/HYPERLINK\s*\(\s*"#/i.test(raw)) hits.add('web_links');
  }
  return [...hits];
}

function scanXmlStructure(t, onOpen, onFormula) {
  let i = 0, first = true, inside = '', text = '';
  const coding = (t.slice(0, 200).match(/^\s*<\?xml[^>]*\bencoding\s*=\s*["']([^"']+)/i) || [])[1];
  let ok = !coding || /^(utf-?8|utf-?16(le|be)?|us-ascii|iso-8859-\d+|windows-125\d)$/i.test(coding);
  while (i < t.length) {
    if (t[i] !== '<') {
      let j = t.indexOf('<', i); if (j < 0) j = t.length;
      if (inside) text += plain(t.slice(i, j));
      i = j; continue;
    }
    if (t.startsWith('<!--', i)) { const j = t.indexOf('-->', i + 4); if (j < 0) return false; i = j + 3; continue; }
    if (t.startsWith('<![CDATA[', i)) {
      const j = t.indexOf(']]>', i); if (j < 0) return false;
      if (inside) text += t.slice(i + 9, j);
      i = j + 3; continue;
    }
    if (t.startsWith('<?', i)) { const j = t.indexOf('?>', i); if (j < 0) return false; i = j + 2; continue; }
    if (t[i + 1] === '!') ok = false;
    let j = i + 1;
    for (; j < t.length && t[j] !== '>'; j++) {
      if (t[j] === '"' || t[j] === "'") { j = t.indexOf(t[j], j + 1); if (j < 0) return false; }
    }
    if (j >= t.length || j - i > LONG) return false;
    const close = t[i + 1] === '/', body = t.slice(i + (close ? 2 : 1), j);
    const name = body.match(/^[^\s\/]*/)[0].replace(/^.*:/, '').toLowerCase();
    if (close) {
      if (name === inside) {
        if (text.length > LONG) ok = false;
        else if (onFormula) onFormula(text, name);
        inside = '';
      }
    } else if (body[0] !== '!') {
      if (onOpen) onOpen(name, body, first);
      first = false;
      if (!inside && FORMULA.has(name) && !body.endsWith('/')) { inside = name; text = ''; }
    }
    i = j + 1;
  }
  return ok && !inside && !first && !t.includes('\0');
}

function isExternalAttrMap(a) {
  return Object.entries(a).some(([k, v]) => /(^|:)targetmode$/i.test(k) && /^\s*External\s*$/i.test(v));
}

function stripDangerousVmlAttrs(openTagSlice) {
  let removedUrls = [];
  const cleaned = openTagSlice.replace(/\s+([^\s=]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g, (full, k, dq, sq) => {
    const val = plain(dq ?? sq ?? '');
    if (/(^|:)(src|href|althref)$/i.test(k) && /^\s*(https?:|ftp:|file:|[\\/]{2})/i.test(val)) {
      removedUrls.push(val.trim());
      return '';
    }
    return full;
  });
  return { cleaned, removedUrls };
}

function rewriteXmlPart(t, partName, dropParts, droppedRelsByOwner, recordRemoved, hasDroppedMacros) {
  let out = '';
  let i = 0, first = true, root = '';
  let skipTag = '', skipDepth = 0;
  let formulaTag = '', formulaOpenRaw = '', formulaStartOut = -1, formulaText = '', formulaBuffer = '';
  const ownerDroppedIds = droppedRelsByOwner.get(partName.toLowerCase()) || new Set();

  while (i < t.length) {
    if (t[i] !== '<') {
      let j = t.indexOf('<', i); if (j < 0) j = t.length;
      const chunk = t.slice(i, j);
      if (skipDepth === 0) {
        if (formulaTag) { formulaText += plain(chunk); formulaBuffer += chunk; }
        else out += chunk;
      }
      i = j; continue;
    }
    if (t.startsWith('<!--', i)) {
      const j = t.indexOf('-->', i + 4);
      if (skipDepth === 0 && !formulaTag) out += t.slice(i, j + 3);
      i = j + 3; continue;
    }
    if (t.startsWith('<![CDATA[', i)) {
      const j = t.indexOf(']]>', i);
      if (skipDepth === 0) {
        if (formulaTag) { formulaText += t.slice(i + 9, j); formulaBuffer += t.slice(i, j + 3); }
        else out += t.slice(i, j + 3);
      }
      i = j + 3; continue;
    }
    if (t.startsWith('<?', i)) {
      const j = t.indexOf('?>', i);
      let pi = t.slice(i, j + 2);
      if (/^\s*<\?xml\b/i.test(pi)) {
        pi = pi.replace(/\bencoding\s*=\s*["'][^"']+["']/i, 'encoding="UTF-8"');
      }
      if (skipDepth === 0 && !formulaTag) out += pi;
      i = j + 2; continue;
    }

    let j = i + 1;
    for (; j < t.length && t[j] !== '>'; j++) {
      if (t[j] === '"' || t[j] === "'") j = t.indexOf(t[j], j + 1);
    }
    const rawTag = t.slice(i, j + 1);
    const close = t[i + 1] === '/';
    const body = t.slice(i + (close ? 2 : 1), j);
    const fullName = body.match(/^[^\s\/]*/)[0];
    const name = fullName.replace(/^.*:/, '').toLowerCase();
    const selfClose = !close && body.trimEnd().endsWith('/');

    if (skipDepth > 0) {
      if (close && name === skipTag) skipDepth--;
      else if (!close && !selfClose && name === skipTag) skipDepth++;
      i = j + 1; continue;
    }

    if (formulaTag) {
      if (close && name === formulaTag) {
        const risks = classifyFormulaRisks(formulaText);
        if (risks.length) {
          for (const rk of risks) recordRemoved(rk, `${partName}: ${formulaText.slice(0, 80)}`);
          if (formulaTag === 'f' || formulaTag === 'oldformula' || formulaTag === 'definedname') {
            // Drop the dangerous formula element completely; any sibling <v> cached value remains intact!
          } else {
            out += `${formulaOpenRaw}""${rawTag}`;
          }
        } else {
          out += formulaOpenRaw + formulaBuffer + rawTag;
        }
        formulaTag = ''; formulaOpenRaw = ''; formulaBuffer = ''; formulaText = '';
      } else {
        formulaBuffer += rawTag;
      }
      i = j + 1; continue;
    }

    if (!close) {
      if (first) { root = name; first = false; }

      // 1. [Content_Types].xml cleanup
      if (root === 'types' && (name === 'override' || name === 'default')) {
        const a = attributes(body), ct = a.contenttype || '';
        const pn = (a.partname || '').replace(/^\/+/, '').toLowerCase();
        const dropCt = /vbaProject|macrosheet\+xml|activeX/i.test(ct)
          || (pn && dropParts.has(pn))
          || (name === 'default' && (a.extension || '').toLowerCase() === 'bin' && /vbaProject/i.test(ct));
        if (dropCt) {
          if (/vbaProject/i.test(ct)) recordRemoved('macros', '[Content_Types].xml vbaProject declaration');
          if (/macrosheet\+xml/i.test(ct)) recordRemoved('old_macros', '[Content_Types].xml macrosheet declaration');
          if (/activeX/i.test(ct)) recordRemoved('active_x', '[Content_Types].xml activeX declaration');
          if (!selfClose) { skipTag = name; skipDepth = 1; }
          i = j + 1; continue;
        }
      }

      // 2. .rels cleanup
      if (root === 'relationships' && name === 'relationship') {
        const a = attributes(body), to = (a.target || '').trim(), type = (a.type || '').trim();
        const kind = type.replace(/^.*\//, '').toLowerCase();
        const ext = isExternalAttrMap(a);
        const resolved = !ext ? resolveRelTarget(partName, to).toLowerCase() : '';
        if (ext || DROP_REL_KINDS[kind] || (resolved && dropParts.has(resolved))) {
          if (ext) {
            const cat = (/\/hyperlink$/i.test(type) && /^(https?|mailto|ftp|tel):/i.test(to)) ? 'web_links' : 'server_links';
            recordRemoved(cat, `${partName} -> ${to}`);
          } else if (DROP_REL_KINDS[kind]) {
            recordRemoved(DROP_REL_KINDS[kind], `${partName} -> ${to}`);
          }
          if (!selfClose) { skipTag = name; skipDepth = 1; }
          i = j + 1; continue;
        }
      }

      // 3. Worksheet / Workbook containers whose backing parts were removed
      if (name === 'externalreferences' || name === 'oleobjects' || name === 'controls' || name === 'webpublishitems') {
        if (!selfClose) { skipTag = name; skipDepth = 1; }
        i = j + 1; continue;
      }

      if ((name === 'sheet' || name === 'hyperlink') && ownerDroppedIds.size > 0) {
        const a = attributes(body);
        const rid = Object.entries(a).find(([k]) => /(^|:)id$/i.test(k))?.[1];
        if (rid && ownerDroppedIds.has(rid)) {
          if (name === 'sheet' || !a.location) {
            if (!selfClose) { skipTag = name; skipDepth = 1; }
            i = j + 1; continue;
          }
        }
      }

      // 4. VML external src/href/althref attributes
      if (root === 'xml') {
        const { cleaned, removedUrls } = stripDangerousVmlAttrs(rawTag);
        for (const u of removedUrls) recordRemoved('server_links', `${partName} -> ${u}`);
        out += cleaned;
        i = j + 1; continue;
      }

      // 5. Formula element start
      if (FORMULA.has(name) && !selfClose) {
        formulaTag = name;
        formulaOpenRaw = rawTag;
        formulaStartOut = out.length;
        formulaText = '';
        formulaBuffer = '';
        i = j + 1; continue;
      }
    }

    out += rawTag;
    i = j + 1;
  }
  return out;
}

export function buildZipFromParts(parts) {
  // parts: Array<{ name: string, data: Uint8Array, method?: number, rawPacked?: Uint8Array, crc?: number, origSize?: number }>
  const localChunks = [], cdChunks = [];
  let offset = 0;

  for (const p of parts) {
    const nameBytes = encUtf8(p.name);
    const method = p.method ?? 0;
    const rawData = p.data;
    const packed = p.rawPacked ?? rawData;
    const crc = p.crc ?? crc32(rawData);
    const origSize = p.origSize ?? rawData.length;

    const lh = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(lh.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true); // UTF-8 filename flag
    lv.setUint16(8, method, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, packed.length, true);
    lv.setUint32(22, origSize, true);
    lv.setUint16(26, nameBytes.length, true);
    lh.set(nameBytes, 30);

    const cd = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(cd.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, method, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, packed.length, true);
    cv.setUint32(24, origSize, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint32(42, offset, true);
    cd.set(nameBytes, 46);

    localChunks.push(lh, packed);
    cdChunks.push(cd);
    offset += lh.length + packed.length;
  }

  const cdSize = cdChunks.reduce((acc, c) => acc + c.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, parts.length, true);
  ev.setUint16(10, parts.length, true);
  ev.setUint32(12, cdSize, true);
  ev.setUint32(16, offset, true);

  const total = offset + cdSize + 22;
  const out = new Uint8Array(total);
  let pos = 0;
  for (const c of localChunks) { out.set(c, pos); pos += c.length; }
  for (const c of cdChunks) { out.set(c, pos); pos += c.length; }
  out.set(eocd, pos);
  return out;
}

// ---- The cleaned workbook must still agree with itself ----
const relIdOf = a => Object.entries(a).find(([k]) => /:id$/i.test(k))?.[1];
const tagsIn = (t, want) => {
  const found = [];
  scanXmlStructure(t, (name, body) => { if (!want || want.has(name)) found.push([name, attributes(body)]); }, null);
  return found;
};
const nameWord = n => new RegExp(`(?<![\\w.\\\\])${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w.(])`, 'i');
const CELL_FORMULA = /<((?:[\w.-]+:)?f)(\s(?:[^>"']|"[^"]*"|'[^']*')*?)?(?:\/>|>([\s\S]*?)<\/\1\s*>)/g;

// Compare worksheet formulas before and after cleaning.
const CELL = /<((?:[\w.-]+:)?c)(\s(?:[^>"']|"[^"]*"|'[^']*')*?)?(?:\/>|>([\s\S]*?)<\/\1\s*>)/g;
const ROW = /<((?:[\w.-]+:)?row)\b((?:[^>"']|"[^"]*"|'[^']*')*?)(?:\/>|>([\s\S]*?)<\/\1\s*>)/g;
function worksheetNames(before) {
  const relPath = 'xl/_rels/workbook.xml.rels';
  const targets = new Map();
  for (const [, a] of tagsIn(before.get(relPath) || '', new Set(['relationship']))) {
    if (/\/worksheet$/i.test(a.type || '')) targets.set(a.id, resolveRelTarget(relPath, a.target).toLowerCase());
  }
  const names = new Map();
  for (const [, a] of tagsIn(before.get('xl/workbook.xml') || '', new Set(['sheet']))) {
    const target = targets.get(relIdOf(a));
    if (target) names.set(target, a.name);
  }
  return names;
}

function cellFormulas(t) {
  const formulas = new Map();
  let row = 0;
  for (const [, , attrs, body] of t.matchAll(ROW)) {
    row = Number(attributes(attrs).r) || row + 1;
    let col = 0;
    for (const [, , fields, content = ''] of (body || '').matchAll(CELL)) {
      const a = attributes(fields || '');
      let ref = a.r;
      if (ref) {
        col = 0;
        for (const ch of ref.toUpperCase().match(/^[A-Z]+/)?.[0] || '') col = col * 26 + ch.charCodeAt(0) - 64;
      } else {
        ref = String(row);
        for (let i = ++col; i > 0; i = Math.floor((i - 1) / 26)) ref = String.fromCharCode(65 + (i - 1) % 26) + ref;
      }
      const f = content.matchAll(CELL_FORMULA).next().value;
      if (!f) continue;
      const v = content.match(/<((?:[\w.-]+:)?v)\b[^>]*>([\s\S]*?)<\/\1\s*>/);
      formulas.set(ref, { formula: plain(f[3] || ''), value: a.t === 's' ? '' : plain(v?.[2] || ''), hasValue: !!v?.[2] });
    }
  }
  return formulas;
}

export function frozenCells(before, parts) {
  const names = worksheetNames(before), out = [];
  for (const p of parts) {
    const n = p.name.toLowerCase();
    if (!before.has(n) || (!names.has(n) && !/(^|\/)worksheets\/[^/]+\.xml$/i.test(n))) continue;
    const now = cellFormulas(dec(p.data));
    for (const [cell, info] of cellFormulas(before.get(n))) {
      if (!now.has(cell)) out.push({ sheet: names.get(n) || p.name, cell, ...info });
    }
  }
  return out;
}

// Repair references left behind by removal.
function keepWhole(parts, before) {
  const at = n => parts.find(p => p.name.toLowerCase() === n);
  const get = p => dec(p.data), set = (p, t) => { p.data = encUtf8(t); };
  const old = [...before.keys()];

  // The list of calculation order is optional; Excel writes it again
  for (const p of parts.filter(p => /(^|\/)calcchain\.xml$/i.test(p.name))) parts.splice(parts.indexOf(p), 1);
  const types = at('[content_types].xml');
  set(types, get(types)
    .replace(/<(?:\w+:)?Override\b[^>]*calcChain\+xml[^>]*\/>/gi, '')
    .replace(/<(?:\w+:)?Override\b[^>]*queryTable\+xml[^>]*\/>/gi, '')
    .replace(/application\/vnd\.ms-excel\.sheet\.macroEnabled\.main\+xml/gi, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml')
    .replace(/application\/vnd\.ms-excel\.template\.macroEnabledTemplate\.main\+xml|application\/vnd\.ms-excel\.template\.macroEnabled\.main\+xml|application\/vnd\.openxmlformats-officedocument\.spreadsheetml\.template\.main\+xml/gi, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml'));
  for (const p of parts.filter(p => /\.rels$/i.test(p.name))) {
    set(p, get(p).replace(/<(?:\w+:)?Relationship\b[^>]*\/calcChain["'][^>]*\/>/gi, ''));
  }

  // Sheets that went away move the numbers of the others; names keep pointing at their own sheet
  const book = parts.find(p => /(^|\/)workbook\.xml$/i.test(p.name));
  const lostNames = [];
  if (book && before.has(book.name.toLowerCase())) {
    const was = before.get(book.name.toLowerCase()), now = get(book), S = new Set(['sheet']), D = new Set(['definedname']);
    const ids = t => tagsIn(t, S).map(([, a]) => relIdOf(a));
    const a = ids(was), b = ids(now);
    const kept = new Set(tagsIn(now, D).map(([, x]) => `${x.name}|${x.localsheetid ?? ''}`));
    for (const [, x] of tagsIn(was, D)) if (!kept.has(`${x.name}|${x.localsheetid ?? ''}`)) lostNames.push(x.name);
    let t = now;
    if (a.join('\n') !== b.join('\n')) {
      t = t.replace(/<((?:\w+:)?definedName)\b((?:[^>"']|"[^"]*"|'[^']*')*)>[\s\S]*?<\/\1\s*>/g, (all, tag, attrs) => {
        const m = attrs.match(/\blocalSheetId\s*=\s*["'](\d+)["']/);
        if (!m) return all;
        const to = b.indexOf(a[+m[1]]);
        return to < 0 ? '' : all.replace(m[0], `localSheetId="${to}"`);
      }).replace(/\s(?:activeTab|firstSheet)\s*=\s*["']\d+["']/g, '');
    }
    t = t.replace(/<((?:\w+:)?definedNames)\s*>\s*<\/\1\s*>/g, '');
    set(book, t);
  }

  // A formula that shared its text with a removed one, or uses a removed name, keeps its value only
  const gone = lostNames.filter(Boolean).map(nameWord);
  const worksheets = worksheetNames(before);
  for (const p of parts.filter(p => worksheets.has(p.name.toLowerCase()) || /(^|\/)worksheets\/[^/]+\.xml$/i.test(p.name))) {
    const t = get(p), owners = new Set(), lost = (f, text) => text && gone.some(g => g.test(plain(text).replace(/"(?:[^"]|"")*"/g, '""')));
    for (const m of t.matchAll(CELL_FORMULA)) {
      const a = attributes(m[2] || '');
      if (a.t === 'shared' && m[3] && !lost(m, m[3])) owners.add(a.si);
    }
    set(p, t.replace(CELL_FORMULA, (all, tag, attrs, text) => {
      const a = attributes(attrs || '');
      if (a.t === 'shared' ? !owners.has(a.si) : lost(all, text)) return '';
      return all;
    }));
  }

  // Tables filled by a removed query become ordinary tables
  if (old.some(n => /connections\.xml$/.test(n)) || old.some(n => /querytables\//.test(n))) {
    for (const p of parts.filter(p => /(^|\/)tables\/[^/]+\.xml$/i.test(p.name))) {
      set(p, get(p).replace(/\s(?:tableType\s*=\s*["']queryTable["']|queryTableFieldId\s*=\s*["']\d+["']|connectionId\s*=\s*["']\d+["'])/g, ''));
    }
  }
}

// What is still wrong between the parts; anything here withholds the download
function brokenPromises(parts) {
  const out = [], names = new Set(parts.map(p => p.name.toLowerCase())), xml = p => dec(p.data);
  const isXml = p => /\.(xml|rels|vml)$/i.test(p.name);
  const ends = new Set(), own = new Set();
  for (const [n, a] of tagsIn(xml(parts.find(p => p.name.toLowerCase() === '[content_types].xml')))) {
    if (n === 'default') ends.add((a.extension || '').toLowerCase());
    if (n === 'override') own.add((a.partname || '').replace(/^\/+/, '').toLowerCase());
  }
  for (const n of names) if (n !== '[content_types].xml' && !own.has(n) && !ends.has(n.split('.').pop())) out.push(`no type for ${n}`);
  for (const n of own) if (!names.has(n)) out.push(`a type for ${n}, which is gone`);
  const links = new Map();
  for (const p of parts) {
    if (!/\.rels$/i.test(p.name)) continue;
    const ids = new Set(); links.set(ownerPartForRels(p.name), ids);
    for (const [n, a] of tagsIn(xml(p))) {
      if (n !== 'relationship') continue;
      ids.add(a.id);
      const to = resolveRelTarget(p.name, a.target || '').replace(/#.*$/, '').toLowerCase();
      if (!isExternalAttrMap(a) && to && !(a.target || '').startsWith('#') && !names.has(to)) out.push(`${p.name} points to ${to}, which is gone`);
    }
  }
  let sheets = 0, gotConnections = [...names].some(n => /connections\.xml$/.test(n));
  for (const p of parts) {
    if (!isXml(p) || /\.rels$|\[content_types\]\.xml$/i.test(p.name)) continue;
    const t = xml(p), ids = links.get(p.name.toLowerCase()) || new Set(), tags = tagsIn(t);
    const prefixes = [...t.matchAll(/xmlns:([\w.-]+)\s*=\s*["']http:\/\/(?:schemas\.openxmlformats\.org\/officeDocument\/2006|purl\.oclc\.org\/ooxml\/officeDocument)\/relationships["']/g)].map(m => m[1].toLowerCase() + ':');
    for (const [n, a] of tags) {
      for (const [k, v] of Object.entries(a)) if (v && prefixes.some(x => k.startsWith(x)) && !ids.has(v)) out.push(`${p.name}: ${n} uses a link that is gone`);
      if (!gotConnections && a.connectionid !== undefined) out.push(`${p.name}: ${n} needs a data connection that is gone`);
    }
    if (/(^|\/)workbook\.xml$/i.test(p.name)) {
      sheets = tags.filter(([n]) => n === 'sheet').length;
      if (!sheets) out.push('no sheet is left');
      for (const [n, a] of tags) if (n === 'definedname' && a.localsheetid !== undefined && +a.localsheetid >= sheets) out.push(`name ${a.name} belongs to a sheet that is gone`);
    }
  }
  return out;
}

export function makeSafeXlsxSync(bytes) {
  const refuse = (verdict, summary) => ({
    ok: false, format_ok: false, verdict, summary, removed: {}, cleanedBytes: null, postCheck: null,
  });

  if (bytes.length > 8 && [0xd0, 0xcf, 0x11, 0xe0].every((x, i) => bytes[i] === x)) {
    return refuse('locked_or_old', 'Older .xls or password-encrypted workbook; cannot inspect or sanitize.');
  }

  let rawList = null;
  try { rawList = parseZipEntries(bytes); } catch { return refuse('unreadable', 'Not a readable .xlsx zip archive.'); }
  if (!rawList) return refuse('unreadable', 'Not an Excel workbook (.xlsx, .xlsm).');
  if (rawList.bomb) return { ...refuse('refused_unsafe_archive', rawList.bomb), format_ok: true };
  if (!rawList.complete) return refuse('refused_unreadable', 'Archive has multiple or incomplete zip directories; refused for safety.');

  const removedMap = {};
  const recordRemoved = (k, v) => { (removedMap[k] ||= new Set()).add(v); };

  const safeEntries = [];
  for (const x of rawList) {
    if (unsafeRawName(x.rawName)) {
      recordRemoved('unsafe_paths', x.rawName);
      continue;
    }
    if (!x.name.endsWith('/')) safeEntries.push(x);
  }

  if (!safeEntries.some(x => x.name.toLowerCase() === '[content_types].xml')) {
    return refuse('unreadable', 'Missing [Content_Types].xml; not an Office Open XML workbook.');
  }

  // Unpack & CRC-verify all non-directory entries upfront
  let room = MAX_ALL;
  const unpacked = [];
  for (const x of safeEntries) {
    if (x.start < 0 || x.secret || room <= 0) {
      return refuse('refused_unreadable', `Part ${x.name} is encrypted or unreadable.`);
    }
    const body = bytes.subarray(x.start, Math.min(bytes.length, x.start + (x.packed || 0)));
    let data = null;
    if (x.method === 0) data = body;
    else if (x.method === 8) data = inflate(body, Math.min(MAX_PART, room), true).data;
    if (!data || crc32(data) !== x.crc) {
      return refuse('refused_unreadable', `Part ${x.name} failed decompression or CRC integrity check.`);
    }
    room -= data.length;
    const nLow = x.name.toLowerCase();
    const head = data.subarray(0, Math.min(64, data.length));
    const isXml = /\.(xml|rels|vml)$/.test(nLow) || looksXml(head);
    unpacked.push({ ...x, nLow, data, isXml });
  }

  // Pass 1: Identify whole parts to drop (by path, Content-Type, relationship Type, or root/child XML element)
  const dropParts = new Map(); // lowerPath -> category
  const markDrop = (lowerPath, cat, display) => {
    if (!lowerPath) return;
    if (!dropParts.has(lowerPath)) dropParts.set(lowerPath, cat);
    if (display) recordRemoved(cat, display);
  };

  for (const u of unpacked) {
    if (/vbaproject[^/]*\.bin$/.test(u.nLow)) markDrop(u.nLow, 'macros', u.name);
    else if (/(^|\/)macrosheets\//.test(u.nLow)) markDrop(u.nLow, 'old_macros', u.name);
    else if (/(^|\/)(embeddings\/|oleobject[^/]*\.bin$)/.test(u.nLow)) markDrop(u.nLow, 'embedded', u.name);
    else if (/(^|\/)activex\//.test(u.nLow)) markDrop(u.nLow, 'active_x', u.name);
    else if (/(^|\/)webextensions\//.test(u.nLow)) markDrop(u.nLow, 'web_addins', u.name);
    else if (/(^|\/)externallinks\//.test(u.nLow)) markDrop(u.nLow, 'other_workbooks', u.name);
    else if (/(^|\/)connections\.xml$/.test(u.nLow)) markDrop(u.nLow, 'data_connections', u.name);
  }

  // Inspect XML parts in Pass 1 (both to catch renamed macro/DDE/OLE/connection parts and to reject malformed/EBCDIC/DOCTYPE XML)
  const decodedXml = new Map();
  for (const u of unpacked) {
    if (!u.isXml) continue;
    const text = dec(u.data);
    let root = '';
    const fine = scanXmlStructure(text, (tag, body, isRoot) => {
      if (isRoot) {
        root = tag;
        if (tag === 'macrosheet') markDrop(u.nLow, 'old_macros', u.name);
        if (tag === 'taskpanes' || tag === 'webextension') markDrop(u.nLow, 'web_addins', u.name);
        if (tag === 'connections') markDrop(u.nLow, 'data_connections', u.name);
        if (tag === 'externallink') markDrop(u.nLow, 'other_workbooks', u.name);
      }
      if (tag === 'ddelink') markDrop(u.nLow, 'dde', u.name);
      if (tag === 'datamashup') markDrop(u.nLow, 'data_connections', u.name);
      if (root === 'types' && (tag === 'override' || tag === 'default')) {
        const a = attributes(body), ct = a.contenttype || '';
        const pn = (a.partname || '').replace(/^\/+/, '').toLowerCase();
        if (/vbaProject/i.test(ct) && pn) markDrop(pn, 'macros', pn);
        if (/macrosheet\+xml/i.test(ct) && pn) markDrop(pn, 'old_macros', pn);
        if (/activeX/i.test(ct) && pn) markDrop(pn, 'active_x', pn);
      }
      if (root === 'relationships' && tag === 'relationship') {
        const a = attributes(body), to = (a.target || '').trim(), type = (a.type || '').trim();
        if (!isExternalAttrMap(a)) {
          const kind = type.replace(/^.*\//, '').toLowerCase();
          if (DROP_REL_KINDS[kind] && to) {
            const resolved = resolveRelTarget(u.name, to).toLowerCase();
            markDrop(resolved, DROP_REL_KINDS[kind], resolved);
          }
        }
      }
    }, null);

    if (!fine) {
      if (dropParts.has(u.nLow)) continue;
      return refuse('refused_unreadable', `XML part ${u.name} could not be parsed cleanly; refused rather than passing uncertain content.`);
    }
    decodedXml.set(u.nLow, text);
  }

  // Reject unknown binary parts (e.g. .xlsb xl/workbook.bin or xl/odd.bin) that were NOT dropped as macro/OLE/ActiveX parts!
  for (const u of unpacked) {
    if (dropParts.has(u.nLow)) continue;
    if (!u.isXml && !QUIET.test(u.nLow)) {
      return refuse('refused_unreadable', `Binary part ${u.name} cannot be inspected as XML (.xlsb or unknown binary).`);
    }
  }

  // Collect relationship IDs dropped per owner part so dangling <sheet> or <hyperlink> r:ids are cleaned too
  const droppedRelsByOwner = new Map();
  for (const u of unpacked) {
    if (!u.nLow.endsWith('.rels') || dropParts.has(u.nLow)) continue;
    const owner = ownerPartForRels(u.name);
    const ids = new Set();
    scanXmlStructure(decodedXml.get(u.nLow), (tag, body) => {
      if (tag !== 'relationship') return;
      const a = attributes(body), to = (a.target || '').trim(), type = (a.type || '').trim();
      const kind = type.replace(/^.*\//, '').toLowerCase();
      const ext = isExternalAttrMap(a);
      const resolved = !ext ? resolveRelTarget(u.name, to).toLowerCase() : '';
      if ((ext || DROP_REL_KINDS[kind] || (resolved && dropParts.has(resolved))) && a.id) {
        ids.add(a.id);
      }
    }, null);
    if (ids.size > 0) droppedRelsByOwner.set(owner, ids);
  }

  const hasDroppedMacros = [...dropParts.values()].includes('macros') || !!removedMap.macros;

  // Pass 2: Build cleaned parts list
  const outParts = [];
  for (const u of unpacked) {
    if (dropParts.has(u.nLow)) {
      recordRemoved(dropParts.get(u.nLow), u.name);
      continue;
    }
    if (!u.isXml) {
      outParts.push({ name: u.name, data: u.data });
      continue;
    }
    const cleanedXml = rewriteXmlPart(
      decodedXml.get(u.nLow), u.name, dropParts, droppedRelsByOwner, recordRemoved, hasDroppedMacros
    );
    outParts.push({ name: u.name, data: encUtf8(cleanedXml) });
  }

  const changedAnything = Object.keys(removedMap).length > 0;
  if (changedAnything) keepWhole(outParts, decodedXml);
  // Only damage done here counts: what did not fit before the cleaning is not ours to judge
  const already = changedAnything ? new Set(brokenPromises(unpacked.map(u => ({ name: u.name, data: u.data })))) : null;
  const broken = changedAnything ? brokenPromises(outParts).filter(x => !already.has(x)) : [];
  if (broken.length) {
    return refuse('refused_would_damage', `Removing these items would leave a damaged workbook (${broken[0]}); download withheld.`);
  }

  const cleanedBytes = buildZipFromParts(outParts);

  // Mandatory self-verification gate through the exact structural detector checkXlsx()!
  const postCheck = checkXlsx(cleanedBytes);
  if (postCheck.verdict !== 'clean' || postCheck.unread_parts.length > 0 || Object.keys(postCheck.risks).length > 0) {
    return {
      ok: false, format_ok: true, verdict: 'refused_cannot_prove_clean',
      summary: 'Sanitized output still triggered a safety or readability flag; download withheld.',
      removed: {}, cleanedBytes: null, postCheck,
    };
  }

  const frozen = changedAnything ? frozenCells(decodedXml, outParts) : [];
  const removed = {};
  for (const [k, set] of Object.entries(removedMap)) if (set.size) removed[k] = [...set];
  const changed = Object.keys(removed).length > 0;

  return {
    ok: true,
    format_ok: true,
    verdict: changed ? 'cleaned' : 'nothing_to_remove',
    summary: changed
      ? 'Removed ' + Object.keys(removed).map(k => TEXT[k] || k).join('; ') + ' — re-checked clean.'
      : 'Nothing risky found; workbook already passes all checks.',
    removed,
    frozen,
    outParts,
    cleanedBytes,
    postCheck,
  };
}

async function deflateRawBytes(u8) {
  if (typeof CompressionStream === 'undefined') return null;
  const cs = new CompressionStream('deflate-raw');
  const writer = cs.writable.getWriter();
  writer.write(u8);
  writer.close();
  const chunks = [];
  const reader = cs.readable.getReader();
  let total = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    chunks.push(value);
    total += value.length;
  }
  const out = new Uint8Array(total);
  let pos = 0;
  for (const c of chunks) { out.set(c, pos); pos += c.length; }
  return out;
}

export async function makeSafeXlsx(bytes) {
  const res = makeSafeXlsxSync(bytes);
  if (!res.ok || !res.outParts || typeof CompressionStream === 'undefined') {
    delete res.outParts;
    return res;
  }
  try {
    const compressedParts = [];
    for (const p of res.outParts) {
      const packed = p.data.length > 64 ? await deflateRawBytes(p.data) : null;
      if (packed && packed.length < p.data.length) {
        compressedParts.push({
          name: p.name, data: p.data, method: 8, rawPacked: packed,
          crc: crc32(p.data), origSize: p.data.length,
        });
      } else {
        compressedParts.push({ name: p.name, data: p.data, method: 0 });
      }
    }
    const deflatedZip = buildZipFromParts(compressedParts);
    const postCheck = checkXlsx(deflatedZip);
    if (postCheck.verdict === 'clean' && postCheck.unread_parts.length === 0) {
      res.cleanedBytes = deflatedZip;
      res.postCheck = postCheck;
    }
  } catch {
    // Keep verified STORE zip fallback if CompressionStream fails
  }
  delete res.outParts;
  return res;
}
