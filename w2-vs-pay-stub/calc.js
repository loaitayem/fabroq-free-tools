// Every amount is a whole number of cents. The page reads only the fields below; it never reads a line name, so it never has to guess what an amount is.
export const YEARS = [2026, 2025, 2024, 2023];
const WAGES = { 2026: 18450000, 2025: 17610000, 2024: 16860000, 2023: 16020000 }; // the most pay that counts for Social Security, boxes 3 and 7 together
const CARE = { 2026: 750000, 2025: 500000, 2024: 500000, 2023: 500000 }; // the most dependent care money that stays untaxed
export const cap = y => WAGES[y], careCap = y => CARE[y];
export const usd = c => (c < 0 ? '−$' : '$') + String(Math.floor(Math.abs(c) / 100)).replace(/\B(?=(\d{3})+$)/g, ',') + '.' + String(Math.abs(c) % 100).padStart(2, '0');
// An amount is digits, with or without $, commas in the right places and cents. '' is null (left blank); anything else is false
export function money(s) {
  const t = String(s).trim(); if (!t) return null;
  const m = /^\$? ?(\d{1,3}(?:,\d{3}){1,2}|\d{1,9})(?:\.(\d{1,2}))?$/.exec(t); if (!m) return false;
  return +m[1].replace(/,/g, '') * 100 + +(m[2] || '0').padEnd(2, '0');
}
export const OFF = ['health', 'hsa', 'fsa', 'care', 'ride', 'untaxed']; // these lower boxes 1, 3 and 5; retirement savings lower box 1 only
// s: cents by field name, blank fields as 0; life counts only when it is not in the gross pay already
export function estimate(s, year) {
  const care = Math.min(s.care, careCap(year)), add = s.life && !s.lifeIn ? s.life : 0;
  const five = s.gross + add - s.health - s.hsa - s.fsa - care - s.ride - s.untaxed, three = Math.min(five, cap(year)), one = five - s.ret;
  return { one, three, five, care, add, capped: five > cap(year) };
}
