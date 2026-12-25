/* (c) 2026 FABROQ LLC. Terms of use: https://loaitayem.github.io/fabroq-free-tools/terms/ */
// What Excel with American settings writes back when it opens a CSV and saves it. Checked line by line against Excel itself (test/truth.tsv).
export const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const FULL = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const month = w => { w = w.toLowerCase(); return w === 'sept' ? 9 : w.length === 3 ? MON.findIndex(m => m.toLowerCase() === w) + 1 : FULL.indexOf(w) + 1 };
const YEAR = new Date().getFullYear(), length = (m, y = YEAR) => new Date(Date.UTC(y, m, 0)).getUTCDate(), two = n => String(n).padStart(2, '0');
const full = y => y.length > 2 ? +y : +y < 50 ? 2000 + +y : 1900 + +y;
function up(d, n) { // the first n digits of d, rounded; one digit longer when it carries over
  let s = d.slice(0, n).padEnd(n, '0');
  return +(d[n] || 0) >= 5 ? String(BigInt(s) + 1n).padStart(n, '0') : s; // release check 34: the zeros in front stay (0.0123456785 is 0.012345679, never 1234567.12345679)
}
export function general(sign, whole, part = '') { // a number in a column nobody formatted
  whole = whole.replace(/^0+(?=\d)/, '') || '0';
  const all = (whole === '0' ? '' : whole) + part, lead = all.search(/[1-9]/); if (lead < 0) return '0';
  if (whole.length > 11) {
    let m = up(whole.slice(0, 15), 6), e = whole.length - 1; if (m.length > 6) { m = m.slice(0, 6); e++ }
    const rest = m.slice(1).replace(/0+$/, ''); return `${sign}${m[0]}${rest ? '.' + rest : ''}E+${two(e)}`;
  }
  if (whole === '0' && lead > 3 && part.replace(/0+$/, '').length > 9) { let m = up(all.slice(lead), 6), e = lead + 1; if (m.length > 6) { m = m.slice(0, 6); e-- } const rest = m.slice(1).replace(/0+$/, ''); return `${sign}${m[0]}${rest ? '.' + rest : ''}E-${two(e)}` }
  const keep = Math.max(0, 10 - whole.length); let p = part;
  if (p.length > keep) { const n = up(whole + p, whole.length + keep); if (n.length - keep > 11) return general(sign, n.slice(0, n.length - keep)); whole = n.slice(0, n.length - keep) || '0'; p = keep ? n.slice(-keep) : '' }
  p = p.replace(/0+$/, ''); return sign + whole + (p ? '.' + p : '');
}
const when = (m, b, B) => B.length <= 2 && b >= 1 && b <= length(m) ? `${b}-${MON[m - 1]}` : B.length === 4 ? +B >= 1900 ? `${MON[m - 1]}-${B.slice(2)}` : null : B.length < 3 ? `${MON[m - 1]}-${two(b)}` : null;
// An entry that begins with = + or - and names other cells (=B2, +abc1, -A1, =A1+B1) is a formula, and what Excel saves for it depends on what those cells hold:
// the entry alone does not say. The model accepts only references whose cells are given (cell(ref) returns the content, undefined when the cell is empty). One
// reference with = or + gives the content itself, 0 for an empty cell. Anything else is a sum: an empty cell counts 0, a number counts, text makes #VALUE!.
// Without the cells the model gives no answer (null), never a guess.
const TERM = String.raw`(?:\$?[a-z]{1,3}\$?\d{1,7}|\d+(?:\.\d+)?)`, REFS = new RegExp(`^[=+-] ?${TERM}(?: ?[+-] ?${TERM})*$`, 'i'), colNo = s => [...s.toUpperCase()].reduce((a, c) => a * 26 + c.charCodeAt(0) - 64, 0);
function refs(t, cell) {
  const terms = [...t.replace(/^=/, '').matchAll(/([+-]?) ?(?:\$?([a-z]{1,3})\$?(\d{1,7})|(\d+(?:\.\d+)?))/gi)];
  // release check 28: A0 and ZZZ1 are names nobody gave (#NAME?). With a $ in them they are no names either, and Excel reads no formula at all: undefined
  // release check 31: the model has no record of what Excel does with a row number that has a zero in front ($A$01), and a number past what Excel holds is no number in a formula: no formula is read, undefined
  if (terms.some(m => m[2] && /^(?:r|c|rc)$/i.test(m[2]) && !+m[3])) return undefined; // release check 34, note 3: R0 and C0 stand beside R, C and R1C1, Excel's own words for rows and columns: no record, no formula read
  if (terms.some(m => m[2] ? /^0\d/.test(m[3]) : !(+m[4] < 1e308 && (+m[4] >= 1e-307 || !/[1-9]/.test(m[4]))))) return undefined; // release check 32, note 1: closer to zero than Excel holds is no number in a formula either
  const off = terms.filter(m => m[2] && !(colNo(m[2]) <= 16384 && +m[3] >= 1 && +m[3] <= 1048576)); if (off.some(m => m[0].includes('$'))) return undefined; if (off.length) return '#NAME?';
  if (!cell) return null;
  const val = m => m[4] ?? cell(m[2].toUpperCase() + m[3]) ?? '', num = v => v === '' ? 0 : /^[+-]?(\d+\.?\d*|\.\d+)$/.test(v) && Math.abs(+v) < 1e308 ? +v : NaN;
  if (terms.length === 1 && terms[0][1] !== '-') return val(terms[0]) === '' ? '0' : val(terms[0]);
  const n = terms.reduce((a, m) => a + (m[1] === '-' ? -1 : 1) * num(val(m)), 0);
  if (!Number.isNaN(n) && !(Math.abs(n) < 1e308)) return null; // past what Excel holds: no answer, never a guess
  return Number.isNaN(n) ? '#VALUE!' : /e/.test(String(n)) ? general(n < 0 ? '-' : '', ...laid(n)) : saved(String(n));
}
// release check 29: JavaScript writes 1e+21 for a number this long, and Excel writes 1E+21. The digits are laid out in full before general() reads them
const laid = n => { const a = Math.abs(n), s = String(a); if (!/e/.test(s)) return s.split('.'); const [m, e] = a.toExponential(14).split('e'), d = m.replace('.', ''), k = +e; return k >= 0 ? [d.slice(0, k + 1).padEnd(k + 1, '0'), d.slice(k + 1).replace(/0+$/, '')] : ['0', ('0'.repeat(-k - 1) + d).replace(/0+$/, '')] };
export function saved(text, cell) {
  const t = text.replace(/^ +| +$/g, ''); let m;
  if (!t) return text;
  // release check 30: Excel holds no number of 1E+308 or more and none under 1E-307, however it is written. An entry like that stays text
  const fits = (w, p) => { const a = +`${w || 0}.${p || 0}`; return a < 1e308 && (a >= 1e-307 || !/[1-9]/.test(w + p)) };
  // found by the builder before check 35: a number under 0.0001 with more than twelve decimals whose first twelve, rounded, need nine or fewer (0.0000120000000001). Excel shows it as 0.000012 or as 1.2E-05,
  // and there is no record of which. The entry is left as written, so the page says nothing of it
  const dim = (w, p) => { if (/[1-9]/.test(w || '')) return false; const d = (p || '').replace(/0+$/, ''), z = d.search(/[1-9]/); return z > 3 && z < 9 && d.length > 12 && up(d, 12).replace(/0+$/, '').length <= 9 }; /* with nine or more zeros after the point the form with E is the only one that fits */
  const edge = g => /E-04$/.test(g) ? text : g; /* release check 35, note 3: 0.00009999995 rounds up to 0.0001; whether Excel shows 1E-04 or 0.0001 is not on record */
  if ((m = /^([+-]?)(\d+)\.?$/.exec(t)) || (m = /^([+-]?)(\d*)\.(\d+)$/.exec(t))) return fits(m[2], m[3] || '') && !dim(m[2], m[3]) ? edge(general(m[1] === '-' ? '-' : '', m[2] || '0', m[3] || '')) : text;
  if (m = /^\((\d+)(?:\.(\d+))?\)$/.exec(t)) return fits(m[1], m[2] || '') && !dim(m[1], m[2]) ? edge(general('-', m[1], m[2] || '')) : text;
  if (m = /^([+-]?)(\d+)(?:\.(\d*))?E([+-]?\d{1,3})$/i.exec(t)) {
    const d = (m[2] + (m[3] || '')).replace(/^0+/, ''), lost = m[2].length + (m[3] || '').length - d.length; if (!d) return Math.abs(+m[4]) > 307 ? text : '0.00E+00';
    let e = m[2].length - 1 - lost + +m[4], k = up(d, 3); if (k.length > 3) { k = k.slice(0, 3); e++ }
    return e > 307 || e < -307 ? text : `${m[1] === '-' ? '-' : ''}${k[0]}.${k.slice(1)}E${e < 0 ? '-' : '+'}${two(Math.abs(e))}`;
  }
  if (m = /^(\d{1,2}) ?([-/]) ?(\d{1,4})$/.exec(t)) return +m[1] >= 1 && +m[1] <= 12 ? when(+m[1], +m[3], m[3]) ?? text : text;
  // release check 31: a date has the same sign between its parts. 1-1/2 (a size in inches) and 2026-03/04 have two, and the model has no record of Excel reading them as dates: they stay text
  if (m = /^(\d{1,2})([-/])(\d{1,2})\2(\d{4}|\d{1,2})$/.exec(t)) { const y = full(m[4]); return +m[1] >= 1 && +m[1] <= 12 && +m[3] >= 1 && +m[3] <= length(+m[1], y) && y >= 1900 ? `${+m[1]}/${+m[3]}/${y}` : text }
  if ((m = /^(\d{4})([-/])(\d{1,2})\2(\d{1,2})$/.exec(t)) && +m[1] >= 1900 && +m[3] >= 1 && +m[3] <= 12 && +m[4] >= 1 && +m[4] <= length(+m[3], +m[1])) return `${+m[3]}/${+m[4]}/${m[1]}`;
  if (m = /^([a-z]{3,9})[-/ ]?(\d{1,4})$/i.exec(t)) { const k = month(m[1]); if (k) return when(k, +m[2], m[2]) ?? text }
  if (m = /^(\d{1,2})[-/ ]?([a-z]{3,9})$/i.exec(t)) { const k = month(m[2]); if (k && +m[1] >= 1 && +m[1] <= length(k)) return `${+m[1]}-${MON[k - 1]}` }
  if (/^(true|false)$/i.test(t)) return t.toUpperCase();
  // release check 31: every number in the sum must be one Excel can hold, not only the result. =1 with 308 zeros, minus the same, is text to Excel and no 0
  // found by the builder before check 35: Excel keeps 15 digits of each number in the sum and of its result. The sum is worked out exactly. Where a number in it has more than 15 digits, or the result lies so close
  // to a rounding edge that the digits after the fifteenth decide (=1234565000000000000-1), there is no record of what Excel shows: no result is named
  if (/^[=+-]\d+( ?[+-]\d+)+$/.test(t)) { const ns = t.replace(/^=| /g, '').match(/[+-]?\d+/g); if (!ns.every(b => Math.abs(+b) < 1e308)) return text;
    const abs = x => x < 0n ? -x : x, cut = b => { const [, sg, g] = /^([+-]?)0*(\d*)$/.exec(b); return BigInt(sg + (g.length > 15 ? g.slice(0, 15) + '0'.repeat(g.length - 15) : g || '0')) };
    const sum = ns.reduce((a, b) => a + BigInt(b), 0n), kept = ns.reduce((a, b) => a + cut(b), 0n), most = ns.reduce((a, b) => a + abs(BigInt(b)), 0n), size = abs(sum), d = String(size); if (!(+d < 1e308)) return text;
    const rough = abs(sum - kept) + (most >= 2n ** 53n ? most * BigInt(ns.length) / 10n ** 15n + 1n : 0n), shown = d.length > 15 ? size / 10n ** 14n + 1n : 0n, lo = size - rough - shown, hi = size + rough + shown;
    const six = x => { const s = String(x); let m = up(s, 6), e = s.length - 1; if (m.length > 6) { m = m.slice(0, 6); e++ } return m + 'E' + e };
    if (ns.length === 2 && sum === 0n) return '0'; /* a number minus the same number: 0 in any arithmetic */
    return rough + shown > 0n && (lo <= 0n || String(lo).length < 12 || six(lo) !== six(hi)) ? text : general(sum < 0n ? '-' : '', d) }
  // release check 28: TRUE and FALSE are Excel's own values: =TRUE and +TRUE give TRUE, -TRUE gives -1, -FALSE gives 0
  if (m = /^([=+-]) ?(true|false)$/i.exec(t)) return m[1] === '-' ? (/^t/i.test(m[2]) ? '-1' : '0') : m[2].toUpperCase();
  if (/[a-z]/i.test(t) && REFS.test(t)) { const r = refs(t, cell); return r === undefined ? text : r }
  // release check 33: R, C, RC and R1C1 are Excel's own words for rows and columns, no names a person can give. The model has no record of what Excel does with =R or =R1C1, so it says nothing
  if (/^[=+-] ?(r\d*c\d*|r\d*|c\d*)$/i.test(t)) return text;
  if (/^[=+-] ?[a-z]\w*$/i.test(t)) return '#NAME?';
  return text;
}
const ANSI = new Map([...'€\x81‚ƒ„…†‡ˆ‰Š‹Œ\x8dŽ\x8f\x90‘’“”•–—˜™š›œ\x9džŸ'].map((c, i) => [c, 128 + i]));
export function accents(v) { // "JosÃ©" was "José": the same bytes read the wrong way. Null when it isn't that.
  if (!/[\u00c2-\u00f4]/.test(v)) return null;
  const b = []; for (const ch of v) { const k = ch.codePointAt(0), x = ANSI.get(ch) ?? (k < 256 ? k : -1); if (x < 0) return null; b.push(x) }
  try { const s = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(new Uint8Array(b)); return s === v ? null : s } catch { return null }
}
