/* (c) 2026 FABROQ LLC. Terms of use: https://loaitayem.github.io/fabroq-free-tools/terms/ */
// report.js: the report a person can send on (eighth release). The page tells a person what Excel did to a file; the person who has to act on it is often someone else,
// the supplier or colleague who made the file. The report is what the screen holds, in full, as an Excel workbook: every cell of every card with the row's own name beside it,
// and the rows that hold an entry the page can't repair, complete. Nothing in it is worked out anew: app.js hands over the same findings and the same words it shows.
// Every cell is written as text, so Excel shows 00544 as 00544 and runs nothing that starts with = (an entry of a file is never a formula here).
import { rezip, colName, at } from './book.js';

const esc = v => String(v ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '').replace(/[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g, '\ufffd').replace(/_(?=x[0-9A-Fa-f]{4}_)/g, '_x005F_').replace(/[&<>"\r]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', '\r': '&#13;' })[c]);
export const LONG = 32767; // the most characters a cell of Excel holds. A longer entry is cut, and the cell says so where it ends
const fit = t => { if (t.length <= LONG) return t; const m = ` … (cut here: the entry has ${t.length.toLocaleString('en-US')} characters, and an Excel cell holds 32,767)`; const s = t.slice(0, LONG - m.length); return (/[\ud800-\udbff]$/.test(s) ? s.slice(0, -1) : s) + m };
export const ROWS = 1000000; // a sheet of Excel has 1,048,576 rows; a list longer than this is cut, and the caller says so on the first sheet

// The name of a tab: Excel allows 31 characters, none of : \ / ? * [ ], no quote mark at either end, and no name twice
export function tabNames(names) {
  const used = new Set(), out = [];
  for (const n of names) { let s = String(n).replace(/[:\\/?*[\]]/g, ' ').replace(/^'+|'+$/g, '').trim().slice(0, 31).trim() || 'Sheet', k = 1; const base = s; while (used.has(s.toLowerCase())) { const tail = ` ${++k}`; s = base.slice(0, 31 - tail.length).trim() + tail } used.add(s.toLowerCase()); out.push(s) }
  return out;
}

// The column that names a row: the first one from the left in which every row has an entry and no entry comes twice. A person with the same list in another order finds the row by it.
// A column Excel damaged into one repeated value (7.20579E+11 down the column) is passed over by the same rule. null where the table has no such column, or one row only
export function nameCol(t) {
  if (!t || t.rows.length < 2) return null;
  for (let c = 0; c < t.head.length; c++) { const seen = new Set(); let ok = true; for (const x of t.rows) { const y = x.cells[c], s = y ? String(y.v ?? '').trim() : ''; if (!s || seen.has(s)) { ok = false; break } seen.add(s) } if (ok) return c }
  return null;
}
export const heading = (t, c) => (t.head[c] || '').trim() || `column ${colName(c)}`;

// sheets: [{ name, rows: [[text, ...], ...], bold: [row numbers from 0], freeze: rows that stay at the top, wide: the widest a column gets }]. Returns the bytes of an .xlsx file
export async function reportBook(sheets) {
  const N = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"', R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', H = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n', P = 'application/vnd.openxmlformats-officedocument.spreadsheetml.', Q = 'http://schemas.openxmlformats.org/package/2006/';
  const names = tabNames(sheets.map(s => s.name)), files = {};
  files['[Content_Types].xml'] = `<Types xmlns="${Q}content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${P}sheet.main+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="${P}worksheet+xml"/>`).join('')}<Override PartName="/xl/styles.xml" ContentType="${P}styles+xml"/></Types>`;
  files['_rels/.rels'] = `<Relationships xmlns="${Q}relationships"><Relationship Id="rId1" Type="${R}/officeDocument" Target="xl/workbook.xml"/></Relationships>`;
  files['xl/workbook.xml'] = `<workbook ${N} xmlns:r="${R}"><sheets>${names.map((n, i) => `<sheet name="${esc(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`;
  files['xl/_rels/workbook.xml.rels'] = `<Relationships xmlns="${Q}relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${R}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length + 1}" Type="${R}/styles" Target="styles.xml"/></Relationships>`;
  // style 1: text. style 2: text in bold, for headings
  files['xl/styles.xml'] = `<styleSheet ${N}><fonts count="2"><font><sz val="11"/><name val="Calibri"/><family val="2"/></font><font><b/><sz val="11"/><name val="Calibri"/><family val="2"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="49" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="49" fontId="1" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
  sheets.forEach((s, i) => {
    const bold = new Set(s.bold || []), cap = s.wide || 48, width = []; let cols = 0;
    const rows = s.rows.map((row, r) => { cols = Math.max(cols, row.length); return `<row r="${r + 1}">${row.map((v, c) => { const t = fit(String(v ?? '')); if (r < 2000) width[c] = Math.max(width[c] || 0, t.length); return t === '' ? '' : `<c r="${at(r, c)}" s="${bold.has(r) ? 2 : 1}" t="inlineStr"><is><t xml:space="preserve">${esc(t)}</t></is></c>` }).join('')}</row>` });
    const w = Array.from({ length: cols }, (_, c) => Math.min(cap, Math.max(8, width[c] || 0) + 2));
    files[`xl/worksheets/sheet${i + 1}.xml`] = `<worksheet ${N}>${s.freeze ? `<sheetViews><sheetView workbookViewId="0"><pane ySplit="${s.freeze}" topLeftCell="A${s.freeze + 1}" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>` : ''}${cols ? `<cols>${w.map((x, c) => `<col min="${c + 1}" max="${c + 1}" width="${x}" customWidth="1"/>`).join('')}</cols>` : ''}<sheetData>${rows.join('')}</sheetData>${cols && s.rows.length ? `<ignoredErrors><ignoredError sqref="A1:${at(s.rows.length - 1, cols - 1)}" numberStoredAsText="1" twoDigitTextYear="1"/></ignoredErrors>` : ''}</worksheet>`;
  });
  const parts = new Map(), all = new Map(); for (const k in files) { parts.set(k.toLowerCase(), { name: k }); all.set(k.toLowerCase(), H + files[k]) }
  return rezip({ parts }, all);
}

// The rows of one table that the report lists whole. marks: Map of row number -> text for the first column after the row number. first: the heading of that column
export function wholeRows(t, marks, first) {
  const cols = [...marks.keys()].reduce((m, r) => Math.max(m, (t.byRow.get(r) || []).length), t.head.length), out = [['Row', first, ...Array.from({ length: cols }, (_, c) => heading(t, c))]];
  for (const r of [...marks.keys()].sort((a, b) => a - b)) { const cells = t.byRow.get(r) || []; out.push([String(r + 1), marks.get(r), ...Array.from({ length: cols }, (_, c) => cells[c] ? String(cells[c].v ?? '') : '')]) }
  return out;
}
