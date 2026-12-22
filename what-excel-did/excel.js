// What Excel with American settings writes back when it opens a CSV and saves it. Checked line by line against Excel itself (test/truth.tsv).
export const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const FULL = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const month = w => { w = w.toLowerCase(); return w === 'sept' ? 9 : w.length === 3 ? MON.findIndex(m => m.toLowerCase() === w) + 1 : FULL.indexOf(w) + 1 };
const YEAR = new Date().getFullYear(), length = (m, y = YEAR) => new Date(Date.UTC(y, m, 0)).getUTCDate(), two = n => String(n).padStart(2, '0');
const full = y => y.length > 2 ? +y : +y < 50 ? 2000 + +y : 1900 + +y;
function up(d, n) { // the first n digits of d, rounded; one digit longer when it carries over
  let s = d.slice(0, n).padEnd(n, '0');
  return +(d[n] || 0) >= 5 ? String(BigInt(s) + 1n) : s;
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
const when = (m, b, B) => b >= 1 && b <= length(m) ? `${b}-${MON[m - 1]}` : B.length === 4 ? +B >= 1900 ? `${MON[m - 1]}-${B.slice(2)}` : null : B.length < 3 ? `${MON[m - 1]}-${two(b)}` : null;
// An entry that begins with = + or - and names other cells (=B2, +abc1, -A1, =A1+B1) is a formula, and what Excel saves for it depends on what those cells hold:
// the entry alone does not say. The model accepts only references whose cells are given (cell(ref) returns the content, undefined when the cell is empty). One
// reference with = or + gives the content itself, 0 for an empty cell. Anything else is a sum: an empty cell counts 0, a number counts, text makes #VALUE!.
// Without the cells the model gives no answer (null), never a guess.
const TERM = String.raw`(?:\$?[a-z]{1,3}\$?\d{1,7}|\d+(?:\.\d+)?)`, REFS = new RegExp(`^[=+-] ?${TERM}(?: ?[+-] ?${TERM})*$`, 'i'), colNo = s => [...s.toUpperCase()].reduce((a, c) => a * 26 + c.charCodeAt(0) - 64, 0);
function refs(t, cell) {
  const terms = [...t.replace(/^=/, '').matchAll(/([+-]?) ?(?:\$?([a-z]{1,3})\$?(\d{1,7})|(\d+(?:\.\d+)?))/gi)];
  if (terms.some(m => m[2] && !(colNo(m[2]) <= 16384 && +m[3] >= 1 && +m[3] <= 1048576))) return '#NAME?';
  if (!cell) return null;
  const val = m => m[4] ?? cell(m[2].toUpperCase() + m[3]) ?? '', num = v => v === '' ? 0 : /^[+-]?(\d+\.?\d*|\.\d+)$/.test(v) ? +v : NaN;
  if (terms.length === 1 && terms[0][1] !== '-') return val(terms[0]) === '' ? '0' : val(terms[0]);
  const n = terms.reduce((a, m) => a + (m[1] === '-' ? -1 : 1) * num(val(m)), 0);
  return Number.isNaN(n) ? '#VALUE!' : saved(String(n));
}
export function saved(text, cell) {
  const t = text.replace(/^ +| +$/g, ''); let m;
  if (!t) return text;
  if ((m = /^([+-]?)(\d+)\.?$/.exec(t)) || (m = /^([+-]?)(\d*)\.(\d+)$/.exec(t))) return general(m[1] === '-' ? '-' : '', m[2] || '0', m[3] || '');
  if (m = /^\((\d+)(?:\.(\d+))?\)$/.exec(t)) return general('-', m[1], m[2] || '');
  if (m = /^([+-]?)(\d+)(?:\.(\d*))?E([+-]?\d{1,3})$/i.exec(t)) {
    const d = (m[2] + (m[3] || '')).replace(/^0+/, ''), lost = m[2].length + (m[3] || '').length - d.length; if (!d) return '0.00E+00';
    let e = m[2].length - 1 - lost + +m[4], k = up(d, 3); if (k.length > 3) { k = k.slice(0, 3); e++ }
    return e > 307 || e < -307 ? text : `${m[1] === '-' ? '-' : ''}${k[0]}.${k.slice(1)}E${e < 0 ? '-' : '+'}${two(Math.abs(e))}`;
  }
  if (m = /^(\d{1,2}) ?([-/]) ?(\d{1,4})$/.exec(t)) return +m[1] >= 1 && +m[1] <= 12 ? when(+m[1], +m[3], m[3]) ?? text : text;
  if (m = /^(\d{1,2})[-/](\d{1,2})[-/](\d{4}|\d{1,2})$/.exec(t)) { const y = full(m[3]); return +m[1] >= 1 && +m[1] <= 12 && +m[2] >= 1 && +m[2] <= length(+m[1], y) && y >= 1900 ? `${+m[1]}/${+m[2]}/${y}` : text }
  if ((m = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/.exec(t)) && +m[1] >= 1900 && +m[2] >= 1 && +m[2] <= 12 && +m[3] >= 1 && +m[3] <= length(+m[2], +m[1])) return `${+m[2]}/${+m[3]}/${m[1]}`;
  if (m = /^([a-z]{3,9})[-/ ]?(\d{1,4})$/i.exec(t)) { const k = month(m[1]); if (k) return when(k, +m[2], m[2]) ?? text }
  if (m = /^(\d{1,2})[-/ ]?([a-z]{3,9})$/i.exec(t)) { const k = month(m[2]); if (k && +m[1] >= 1 && +m[1] <= length(k)) return `${+m[1]}-${MON[k - 1]}` }
  if (/^(true|false)$/i.test(t)) return t.toUpperCase();
  if (/^[=+-]\d+( ?[+-]\d+)+$/.test(t)) return general(...((n) => [n < 0 ? '-' : '', String(Math.abs(n))])(t.replace(/^=| /g, '').match(/[+-]?\d+/g).reduce((a, b) => a + +b, 0)));
  if (/[a-z]/i.test(t) && REFS.test(t)) return refs(t, cell);
  if (/^[=+-] ?[a-z]\w*$/i.test(t)) return '#NAME?';
  return text;
}
const ANSI = new Map([...'€\x81‚ƒ„…†‡ˆ‰Š‹Œ\x8dŽ\x8f\x90‘’“”•–—˜™š›œ\x9džŸ'].map((c, i) => [c, 128 + i]));
export function accents(v) { // "JosÃ©" was "José": the same bytes read the wrong way. Null when it isn't that.
  if (!/[\u00c2-\u00f4]/.test(v)) return null;
  const b = []; for (const ch of v) { const k = ch.codePointAt(0), x = ANSI.get(ch) ?? (k < 256 ? k : -1); if (x < 0) return null; b.push(x) }
  try { const s = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(new Uint8Array(b)); return s === v ? null : s } catch { return null }
}
