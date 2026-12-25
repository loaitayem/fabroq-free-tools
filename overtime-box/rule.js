/* (c) 2026 FABROQ LLC. Terms of use: https://loaitayem.github.io/fabroq-free-tools/terms/ */
// What belongs in box 12 next to TT, and which slip gives the number that was printed instead. All money in cents.
// Source: IRS fact sheet FS-2026-13 (August 2026), questions 10, 12, 16, 17, 20 to 23.

export const CAP = 1250000, CAP2 = 2500000;
const r = Math.round;

// "1,234.50", "$1,234.5", "1234" -> cents; '' -> null; anything else -> NaN
export function money(t) {
  const s = String(t ?? '').replace(/[\s$\u00a0]/g, ''); if (!s) return null;
  return /^(\d+|\d{1,3}(,\d{3})+)?(\.\d{0,2})?$/.test(s) && /\d/.test(s) ? r(parseFloat(s.replace(/,/g, '')) * 100) : NaN;
}
// "212.5", "1,960", "48:30" -> hours
export function hours(t) {
  const s = String(t ?? '').replace(/\s|h(ou)?rs?\.?$/gi, ''); if (!s) return null;
  const m = /^(\d+):([0-5]\d)$/.exec(s); if (m) return +m[1] + m[2] / 60;
  return /^(\d+|\d{1,3}(,\d{3})+)?(\.\d+)?$/.test(s) && /\d/.test(s) ? parseFloat(s.replace(/,/g, '')) : NaN;
}

// One week a line: hours worked, then the hourly rate, then other pay of that week (shift pay, bonus). A date in front is skipped.
const MON = '(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\\.?';
const DAY1 = new RegExp(`\\b\\d{1,2}(?:st|nd|rd|th)?[ -]${MON}(?:[ ,-]+(?:20\\d\\d|2[5-7](?=\\s+\\S+\\s+\\S)))?(?=[\\s:,;-]|$)`, 'gi'), DAY2 = new RegExp(`\\b${MON} \\d{1,2}(?:st|nd|rd|th)?\\b(?:,? 20\\d\\d\\b)?`, 'gi');
const SKIP = /^\d{1,4}[-/.]\d{1,2}[-/.]\d{1,4}$|^\d{1,2}[-/]\d{1,2}$|^\d{1,2}\/\d{1,2}(\/\d{2,4})?[-–]\d{1,2}\/\d{1,2}(\/\d{2,4})?$|^[-–—]$|^[a-z.:#]+$/i;
const cells = t => t.split(/\t|;|\s+|,(?!\d{3}(?:\D|$))/).filter(x => x && !SKIP.test(x));
export function weeks(text, rate = null) {
  const list = [], bad = []; let last = rate;
  String(text || '').split(/\r?\n/).forEach((line, i) => {
    if (!line.trim()) return;
    const plain = line.trim().replace(DAY1, ' ').replace(DAY2, ' '); let parts = cells(plain);
    // "Week 3 46 24.00": the 3 is the number of the week, when hours and a rate still follow it
    const m = /^\W*(?:week|wk|w|pay period|period)\b\W*\d{1,2}\b[:.)]?/i.exec(plain) || /^\W*(?:wk|w)\d{1,2}\b[:.)]?/i.exec(plain);
    if (m) { const rest = cells(plain.slice(m[0].length)); if (rest.length > 1 || rest.length === 1 && last !== null && money(rest[0]) !== last) parts = rest }
    const h = hours(parts[0]), p = parts[1] === undefined ? last : money(parts[1]), e = parts[2] === undefined ? 0 : money(parts[2]);
    if (!parts.length) { bad.push({ line: i + 1, text: line.trim(), why: 'no hours' }); return }
    if (h === null || isNaN(h) || h > 168) bad.push({ line: i + 1, text: line.trim(), why: 'hours' });
    else if (p === null) bad.push({ line: i + 1, text: line.trim(), why: 'rate' });
    else if (isNaN(p) || isNaN(e) || parts.length > 3) bad.push({ line: i + 1, text: line.trim(), why: 'money' });
    else { list.push({ hours: h, rate: p, extra: e }); last = p }
  });
  return { list, bad };
}

// The federal half for one week: half the regular rate for each hour over 40. The regular rate is all pay of the week by all hours of the week.
export const week = w => w.hours > 40 ? r((w.hours * w.rate + w.extra) / w.hours / 2 * (w.hours - 40)) : 0;

// a15: pay at time and a half, a20: pay at double time, half: lines that hold only the extra half.
export function should({ a15 = 0, a20 = 0, half = 0, start = 'forty', list = [] }) {
  const lines = r(a15 / 3 + a20 / 4 + half), sure = start === 'forty' || start === 'eighty';
  if (!sure && list.length) {
    const sum = list.reduce((s, w) => s + week(w), 0), paid = r(a15 / 3 + a20 / 2 + half), capped = paid > 0 && sum > paid;
    return { value: capped ? paid : sum, kind: 'weeks', lines, sum, capped, over: list.filter(w => w.hours > 40).length, count: list.length };
  }
  return { value: lines, kind: sure ? 'lines' : 'most', lines };
}

export const near = (a, b) => Math.abs(a - b) <= Math.max(300, Math.abs(b) * .001);

// Ways a payroll gets to another number. Each gives the number it would print.
function slips(x, s) {
  const { a15 = 0, a20 = 0, half = 0 } = x, both = a15 > 0 && a20 > 0, all = a15 + a20 + half, out = [];
  const add = (id, v) => { v = r(v); if (v > 0 && !near(v, s.value)) out.push({ id, value: v }) };
  add('whole', all);
  if (both || (half && a15)) add('whole15', a15);
  if (a15) add(a20 ? 'halves' : 'half', a15 / 2 + a20 / 2 + half);
  if (a20) { add(a15 ? 'double-half' : 'double-half-only', a15 / 3 + a20 / 2 + half); add(a15 ? 'third-all' : 'third-double', (a15 + a20) / 3 + half) }
  if (both) { add('no-double', a15 / 3 + half); add('only-double', a20 / 4 + half) }
  if (half && (a15 || a20)) { add('no-half', a15 / 3 + a20 / 4); add('only-half', half) }
  add('straight', a15 * 2 / 3 + a20 / 2);
  if (half && !a15 && !a20) add('third-half', half / 3);
  if (a15) { add('twice', a15 / 9 + a20 / 16); add('quarter', (a15 + a20) / 4 + half) }
  if (s.value > CAP) { add('cap', CAP); if (s.value > CAP2) add('cap2', CAP2) }
  if (s.kind === 'weeks') add('every-hour', s.lines);
  return out;
}

// box: the number printed next to TT in cents, 0 when the line is missing, null when there is no W-2 yet
export function check(x, box = null) {
  const s = should(x), out = { should: s, box, why: [] };
  if (box === null) return { ...out, say: 'ahead' };
  const gap = box - s.value, part = x.a20 > 0 && s.kind === 'lines' && gap < 0 && box >= s.value - x.a20 / 4 - 300; out.gap = gap;
  if (box === 0 && s.value > 0) return { ...out, say: s.value <= 300 ? 'close' : part ? 'depends' : s.kind === 'most' ? 'none-maybe' : 'none' };
  if (near(box, s.value)) return { ...out, say: 'right' };
  // Shift pay or a bonus makes the extra half bigger than the stub's overtime line shows.
  if (s.capped && near(box, s.sum)) return { ...out, say: 'right', value: s.sum };
  out.why = slips(x, s).filter(c => c.id === 'cap' || c.id === 'cap2' ? box === c.value : near(box, c.value)).sort((a, b) => Math.abs(a.value - box) - Math.abs(b.value - box)).map(c => c.id);
  if (s.kind === 'most' && gap < 0) return { ...out, say: 'below-most', why: out.why.filter(id => id === 'cap' || id === 'cap2') };
  if (!out.why.length && Math.abs(gap) <= Math.min(5000, s.value * .01)) return { ...out, say: 'close' };
  // Double time for a holiday or a Sunday in a week without more than 40 hours stays out, all of it or some, and the stub doesn't say which weeks it was.
  if (part && !/^cap/.test(out.why[0] || '')) return { ...out, say: 'depends' };
  // Above the stub's lines, and no mistake fits: shift pay, commission or a bonus raises the rate, by any amount.
  if (gap > 0 && !out.why.length && s.value > 0) return { ...out, say: 'above' };
  return { ...out, say: gap < 0 ? 'low' : 'high' };
}

// What the gap changes on the return, before the income limit: how much more can be taken off, alone and on a joint return
export const worth = (value, box) => ({ alone: Math.min(value, CAP) - Math.min(box, CAP), joint: Math.min(value, CAP2) - Math.min(box, CAP2) });
