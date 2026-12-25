/* (c) 2026 FABROQ LLC. Terms of use: https://loaitayem.github.io/fabroq-free-tools/terms/ */
// What turns the gross pay on a stub into the boxes of a W-2. All amounts in cents.
// The rule of this file: a fact it calculates with is either an exact match of a whole label or a whole heading against one of the closed lists
// below, or the person’s own choice from a closed list. Anything else is asked, and stays open until answered. Some rules look at words inside a
// name or a title, or at amounts (a footnote mark, a word for deductions or hours in a title, a word for a refund, a tax above its top rate, signs
// that differ): those rules only ever ask more, never fill a line in (repair 28, reader 28's note 3).
export const CAPS = [18450000, 17610000, 16860000, 16020000]; // most that goes into box 3: 2026, 2025, 2024, 2023
export const YEARS = [2026, 2025, 2024, 2023]; // the years whose limits this page knows
export const CARE = y => y >= 2026 ? 750000 : 500000; // most dependent care money that stays untaxed: $7,500 from 2026, $5,000 before
export const usd = c => '$' + (Math.abs(c) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function money(s) {
  let t = String(s ?? '').trim().replace(/[\u2212\u2013]/g, '-').replace(/[\s$]/g, ''); if (!t) return null;
  // A minus before or after the amount, or brackets around it, is kept: a reversal, such as a clawed-back bonus, takes money back (repair 11).
  // ledger() reads the sign against the way the stub writes its deductions.
  // Repair 52, reader 48's B3: a minus and brackets together (“(-300.00)”, “-($300.00)”) are one minus, not two.
  const m = /^(-?)(\(?)(-?)([^()-]+)(-?)(\)?)(-?)$/.exec(t); if (!m || !m[2] !== !m[6]) return NaN; const minus = !!(m[1] || m[2] || m[3] || m[5] || m[7]); t = m[4];
  if (!/^(\d{1,3}(,\d{3})+|\d+)(\.\d{0,2})?$|^\.\d{1,2}$/.test(t)) return NaN;
  const c = Math.round(Number(t.replace(/,/g, '')) * 100); return minus && c ? -c : c;
}

// ---- The closed list of answers. Each one has a fixed effect, and nothing else has any effect.
// m: what it does to box 1 and to box 5, starting from gross pay. c: its box 12 code (DEGS and AABBEE: one of those codes, the plan isn’t named).
// cash: what it does to take-home pay (null: it depends, so the take-home check is skipped). er: an answer for the employer’s money.
export const TREAT = {
  gross: { text: 'Gross pay: my pay before taxes and deductions' }, // repair 23 (w2-reader-23)
  pay: { text: 'Part of my gross pay, like wages, overtime or a bonus' },
  payback: { text: 'Money my employer took back, like an earlier bonus, that hasn’t been subtracted from gross pay yet' }, // repair 11; repair 23: says it is still in gross pay (w2-reader-23)
  paybackin: { text: 'Money my employer took back that’s already subtracted from gross pay' }, // repair 23, reader 23's #6: a gross pay line can be written before or after it
  payout: { text: 'Taxable pay or a benefit that isn’t in gross pay (for money my employer put into my HSA, choose an HSA answer under Health and benefits)', m: [1, 1], cash: null },
  untaxed: { text: 'Money in gross pay that isn’t taxed, like a reimbursement for work expenses', m: [-1, -1] },
  repaid: { text: 'Tax-free money paid to me outside gross pay, like my employer paying me back for driving on the job', cash: 1 },
  tips: { text: 'Tips, already in gross pay', tip: true, cash: null },
  tipsout: { text: 'Tips, not in gross pay', m: [1, 1], tip: true, cash: null },
  alloc: { text: 'Allocated tips (box 8)' },
  k: { text: '401(k) or TSP from my pay, before tax (not Roth)', m: [-1, 0], c: 'D', cash: -1 },
  sk: { text: 'SIMPLE 401(k) from my pay, before tax', m: [-1, 0], c: 'D', cash: -1 },
  b: { text: '403(b) from my pay, before tax (not Roth)', m: [-1, 0], c: 'E', cash: -1 },
  g: { text: '457(b) from my pay, before tax (not Roth)', m: [-1, 0], c: 'G', cash: -1 },
  s: { text: 'SIMPLE IRA from my pay, before tax (not Roth)', m: [-1, 0], c: 'S', cash: -1 },
  any: { text: 'Before-tax savings from my pay in a 401(k), 403(b), 457(b), TSP or SIMPLE IRA, but I don’t know which', m: [-1, 0], c: 'DEGS', cash: -1 },
  pension: { text: 'Required pension contribution from my pay, before income tax', m: [-1, 0], cash: -1 },
  kback: { text: 'Payroll reversed a before-tax 401(k) or TSP deduction from this year’s pay', m: [1, 0], c: 'D', back: true, cash: 1 },
  bback: { text: 'Payroll reversed a before-tax 403(b) deduction from this year’s pay', m: [1, 0], c: 'E', back: true, cash: 1 },
  gback: { text: 'Payroll reversed a before-tax 457(b) deduction from this year’s pay', m: [1, 0], c: 'G', back: true, cash: 1 },
  sback: { text: 'Payroll reversed a before-tax SIMPLE IRA deduction from this year’s pay', m: [1, 0], c: 'S', back: true, cash: 1 },
  dist: { text: 'Money my retirement plan paid me directly, reported on Form 1099-R instead of my W-2' }, // repair 12: it changes no box of the W-2
  rk: { text: 'My own pay put into a Roth 401(k) or Roth TSP', c: 'AA', cash: -1 },
  rb: { text: 'My own pay put into a Roth 403(b)', c: 'BB', cash: -1 },
  rg: { text: 'My own pay put into a Roth 457(b)', c: 'EE', cash: -1 },
  rs: { text: 'My own pay put into a Roth SIMPLE IRA', c: 'S', cash: -1 },
  rany: { text: 'Roth 401(k), 403(b) or 457(b) savings, when I’m not sure which of those plans I have', c: 'AABBEE', cash: -1 },
  gv: { text: 'Money my employer put into my 457(b) that I keep if I leave the job (vested)', m: [0, 1], c: 'G', er: true },
  gn: { text: 'Money my employer put into my 457(b) that I could lose if I leave the job (not vested)', er: true },
  pre: { text: 'Health, dental or vision premium or health FSA, before tax', m: [-1, -1], cash: -1 },
  prerefund: { text: 'Payroll gave back a before-tax health, dental or vision premium or health FSA amount it took from my pay', m: [1, 1], cash: 1 },
  ride: { text: 'Parking or transit pass, before tax', m: [-1, -1], cash: -1 },
  care: { text: 'Dependent care FSA, before tax', m: [-1, -1], care: true, cash: -1 },
  careback: { text: 'Payroll gave back dependent care FSA money it took from my pay', m: [1, 1], care: true, back: true, cash: 1 }, // repair 21, reader 21's #11
  hsa: { text: 'HSA from my pay, before tax', m: [-1, -1], c: 'W', cash: -1 },
  hsarefund: { text: 'Payroll gave back before-tax HSA money it took from my pay', m: [1, 1], c: 'W', back: true, cash: 1 },
  hsaer: { text: 'Tax-free money my employer put into my HSA', c: 'W', er: true },
  hsaertax: { text: 'Money my employer put into my HSA that is taxed as pay and isn’t in gross pay', m: [1, 1], c: 'W', er: true }, // repair 15: a deposit that isn’t through a cafeteria plan
  hsaafter: { text: 'HSA from my pay, after tax', cash: -1 },
  hsaafterback: { text: 'Payroll gave back after-tax HSA money it took from my pay', cash: 1 }, // repair 28, reader 28's #3
  life: { text: 'Taxable cost of group-term life coverage above $50,000, not in gross pay', m: [1, 1], c: 'C' },
  lifein: { text: 'Taxable cost of group-term life coverage above $50,000, already in gross pay', c: 'C', cash: -1 },
  after: { text: 'After-tax deduction for insurance, a loan, dues or a Roth IRA I opened myself', cash: -1 },
  afterback: { text: 'Payroll gave back an after-tax payment it took from my pay, like dues or an insurance payment', cash: 1 }, // repair 28, reader 28's #3
  tax: { text: 'Tax withheld' },
  taxback: { text: 'Tax that payroll gave back to me, like a refund or a correction of tax withheld', cash: 1 }, // repair 28, reader 28's #3: a choice of its own, never worked out from the take-home gap
  net: { text: 'Year-to-date net pay: what I took home' },
  netnow: { text: 'Net pay for this check: what I took home' },
  skip: { text: 'Leave it out: hours, a rate, a date, a memo, an amount already counted on another line, or a cost my employer paid that isn’t on my W-2', short: 'Leave it out', er: true },
  head: { text: 'A heading for the lines under it' },
};
// What each number on a line with several numbers can be
export const ROLES = { ytd: 'My year-to-date amount in dollars', now: 'My amount for this check in dollars', erytd: 'My employer’s year-to-date amount in dollars', ernow: 'My employer’s amount for this check in dollars', no: 'Hours, a pay rate, or another number to leave out' };

// ---- The closed lists the page fills in from. A label is matched whole, after this one reading: lower case, no brackets, dots, colons or stars,
// a space for each hyphen, slash, comma and underscore. “Roth 401(k):” is “roth 401k”. A label with one more word in it is not on a list.
export const norm = s => String(s).toLowerCase().replace(/[().:;*'’"“”]/g, '').replace(/[-/,_]/g, ' ').replace(/\s+/g, ' ').trim();
const words = (id, s) => s.split('|').map(w => [w, id]);
export const LABELS = Object.fromEntries([
  ...words('gross', 'gross pay|gross|gross wages|gross earnings|total gross|total gross pay'),
  ...words('pay', 'regular|regular pay|regular earnings|overtime|overtime pay|bonus|commission'),
  ...words('net', 'net pay|net|take home pay|net amount'), // repair 38, reader 37's #3: “Net Check” beside “Direct Deposit” can be the part paid by paper check: asked
  ...words('tax', 'federal income tax|federal tax|federal withholding|federal withholding tax|fed tax|fed withholding|fed income tax|fit|fitw|social security|social security tax|oasdi|soc sec|ss tax|fica|fica ss|fica oasdi|fica social security|medicare|medicare tax|fica medicare|fica med|med tax|additional medicare tax|state income tax|state tax|state withholding|sit|local tax|local income tax|city tax|sdi|state disability|state disability insurance|federal income tax withheld|state income tax withheld|federal income tax wh|federal income tax w h|social security tax wh|social security tax w h|medicare tax wh|medicare tax w h|state income tax wh|state income tax w h'),
  ...words('ride', 'parking pre tax|pre tax parking|transit pre tax|pre tax transit'), /* repair 50, reader 46's note on L3 */ ...words('rk', 'roth 401k|401k roth|roth 401 k|roth 401k catch up'), ...words('rb', 'roth 403b|403b roth|roth 403 b|roth 403b catch up'), ...words('rg', 'roth 457b|457b roth|roth 457 b|roth 457b catch up'),
  ...words('rs', 'roth simple ira|simple ira roth'),
  ...words('after', 'union dues|garnishment|child support|401k loan|401k loan repayment'), // repair 60: a loan from the plan is paid back with after-tax money
  // repair 26, reader 26's note 4: a line that names its plan and says before tax, matched whole
  ...words('k', '401k pre tax|pre tax 401k|401k pre tax catch up|traditional 401k|401k traditional|401k pretax|pretax 401k|401k ee pre tax|401k pre tax ee'), ...words('b', '403b pre tax|pre tax 403b|traditional 403b|403b traditional|403b pretax|pretax 403b|403b ee pre tax|403b pre tax ee|403b pre tax catch up'), ...words('g', '457b pre tax|pre tax 457b|traditional 457b|457b traditional|457b pretax|pretax 457b|457b ee pre tax|457b pre tax ee|457b pre tax catch up'), /* repair 32, reader 32's note 1: plan before “traditional” */ /* repair 31, reader 31's note 3 */ ...words('s', 'pre tax simple ira|simple ira pre tax|simple ira ee pre tax|simple ira pre tax ee'), // repair 30, reader 30's note 3
  ...words('pre', 'medical ppo pre tax|dental ppo pre tax|medical pre tax|dental pre tax|vision pre tax|pre tax medical|pre tax dental|pre tax vision|medical pretax|dental pretax|vision pretax|pretax medical|pretax dental|pretax vision|medical pre tax ee|dental pre tax ee|vision pre tax ee|medical ee pre tax|dental ee pre tax|vision ee pre tax|health insurance pre tax|medical insurance pre tax|dental insurance pre tax|vision insurance pre tax|pre tax health insurance|pre tax medical insurance|pre tax dental insurance|pre tax vision insurance'), ...words('hsa', 'hsa ee pre tax|hsa pre tax ee|hsa pre tax|pre tax hsa|hsa pretax|pretax hsa|pre tax hsa employee|hsa pre tax employee|hsa employee pre tax'), // repair 31, reader 31's note 3
  ...words('skip', 'check number|check no|advice number|employee id|employee number|hours|total hours|rate|pay rate|hourly rate|your federal taxable wages this period are'), // repair 64: ADP’s sentence under the deductions, about this check only
]);
// A line with no amount on it whose name, without its digits, is exactly one of these is a date or a reference (the empty name: a line of digits alone). It is shown, and not counted.
export const DATES = ['', 'pay date', 'check date', 'advice date', 'deposit date', 'pay period', 'period ending', 'period end', 'period beginning', 'period start', 'pay period end', 'pay period ending', 'pay period begin', 'pay begin date', 'pay end date'];
// A heading that names columns (see CELLS) is a column heading. Any other heading is a title, and it stays the title of the lines under it when a
// column heading follows it. A name on the lists above settles what a line is, and a column heading settles what its numbers are, only where no
// title says otherwise: under no title, or under one of these. Under any other title (“Employer taxes”, “Memo”) everything is asked.
// “Hours and Earnings” is not on it: under a title that names hours, a column can hold hours as well as dollars, so nothing there is filled in (repair 14).
const TITLEW = 'benefits benefit deductions deduction earnings taxes tax contributions withholdings your my employee pre post before after other voluntary statutory company paid and'.split(' '); // repair 66: the words of section titles off HEADS (“Benefits”, “Your Deductions”)
export const HEADS = ['', 'earnings', 'pay', 'deductions', 'employee deductions', 'taxes', 'employee taxes', 'tax deductions', 'statutory deductions', 'deductions statutory', 'statutory', 'before tax deductions', 'pre tax deductions', 'before tax benefits', 'pre tax benefits', 'after tax deductions', 'post tax deductions', 'other deductions', 'voluntary deductions', 'withholdings'];
// Repair 24: titles off the list that name only the person's own hours and pay, matched whole: a pay or earnings title after one still ends the caution
const MINE = ['hours and earnings', 'earnings and hours', 'hours', 'hours worked', 'earnings and hours worked'];
const OWN = ['earnings', 'pay', 'employee deductions', 'employee taxes']; // repair 18: titles that name the person's own pay, deductions or taxes end a
// section off the list (an employer's section has no earnings of its own; its “Deductions” or “Taxes” can still be the employer's)
// A label on this list, in a column that is the employer’s, is HSA money from the employer. Every other label in an employer’s column is asked.
export const HSANAMES = ['hsa', 'health savings account', 'health savings', 'h s a'];
// No name of an employer’s or an employee’s column is on this list: whose money a column holds is always asked, never read from a heading.
export const CELLS = Object.fromEntries([
  ...words('ytd', 'ytd|year to date|ytd amount|ytd amt|y t d|year to date amount|year to date amt|y t d amount|y t d amt' /* repair 53: the longer names of the one column */), ...words('now', 'current|this period|this check|current amount|current period|this pay period|pay period|current amt|current check|this paycheck|this pay|current paycheck|current pay period|curr|curr amt|this period amount|this period amt|pay period amount|pay period amt|this check amount|this check amt'), // repair 31, reader 31's #6: “Curr”, “This Period Amount” // repair 30, reader 30's #5: “Current Paycheck” // repair 29, reader 29's #5: “This Paycheck” // repair 28, reader 28's #5: “Pay Period”, “Current Amt”, “Current Check”
  ...words('no', 'hours|hrs|rate|hours worked|units'),
]);
// The columns a heading names: only when the whole heading is cells of the list, in one way.
// The name of the column of names (“Description This Check Year To Date”) is left out: it names no column of numbers (repair 13).
const NAMECOL = ['description', 'item', 'items', 'type', 'name'];
export function cells(head) {
  const t = norm(head).split(' ').filter(w => w && !NAMECOL.includes(w)), found = new Map(); if (!t.length) return null;
  if (CELLS[t.join(' ')]) return [CELLS[t.join(' ')]]; // repair 49, reader 45's note 1: a heading that is on the list whole is one column (“Current Pay Period”)
  const go = (i, got) => { if (i === t.length) { found.set(got.join(), got); return }
    for (let k = 1; k <= 4 && i + k <= t.length; k++) { const role = CELLS[t.slice(i, i + k).join(' ')]; if (role) go(i + k, [...got, role]) } };
  go(0, []); const ways = [...found.values()], once = ways.filter(g => new Set(g).size === g.length); // repair 50, reader 46's U02: “Current Pay Period YTD” can be split in two ways, and only one of them names no column twice
  return ways.length === 1 ? ways[0] : once.length === 1 ? once[0] : null;
}
// The roles a heading gives to n numbers: only when it names exactly n columns, and no column twice.
// A heading where a word for hours is followed only by pay period words (“Hours YTD”, “Hours Current YTD”) can name hours for this check and for
// the year: its columns are asked, never filled in (repair 15: “Hours YTD” over “Overtime 3.00 67.50” read 67.50 hours as dollars).
const HOURWORDS = ['hours', 'hrs', 'units', 'hours worked'];
// Repair 16: so can one with period words only before it (“YTD Hours” over “Overtime 106.00 3.00” read 106 hours as dollars).
const PERWORD = w => CELLS[w] === 'ytd' || CELLS[w] === 'now' || ['year', 'to', 'date', 'this', 'period', 'check', 'paycheck', 'current', 'pay', 'amount', 'amt', 'y', 't', 'd'].includes(w); // repair 30, reader 30's #3: “Hours This Paycheck YTD” // repair 27, reader 27's #3: “Hours Current YTD Amt”
export const hourCols = head => { const t = norm(head).replace(/\bhours worked\b/g, 'hours').split(' ').filter(w => w && !NAMECOL.includes(w)), money = x => x.some(w => CELLS[w] && CELLS[w] !== 'no') /* repair 29, reader 29's #3: “Hours Worked” is one hours word */;
  // repair 32, reader 32's #6: each hours word is read, not only the first (“Units Hours Current YTD”)
  return t.some((w, k) => HOURWORDS.includes(w) && one(t, k, money)) };
const one = (t, k, money) => { const a = t.slice(0, k), b = t.slice(k + 1);
  return b.length > 0 && b.every(PERWORD) && !money(a) || a.length > 0 && a.every(PERWORD) /* repair 30, reader 30's #3: period words before the hours word ask the columns whatever follows (“This Period Hours Rate YTD”) */ || [1, 2, 3, 4].some(n => [t.slice(k + 1, k + 1 + n), t.slice(Math.max(0, k - n), k)].some(p => p.length === n && CELLS[p.join(' ')] && CELLS[p.join(' ')] !== 'no')) }; // repair 31, reader 31's #4: a period phrase of several words beside the hours word (“Hours This Period Rate YTD”, “Hours Year to Date Rate”) // repair 28, reader 28's #4: a period word right beside the hours word (“Current Hours YTD”)
// Repair 18, reader 18's #12 and #13: a year-to-date column beside a column to leave out (a rate, hours) can be a count of hours or units for the
// year, not dollars (“Overtime 42.00 113.00” under “Rate YTD”), so those two columns are asked
export function headRoles(head, n) { const r = cells(head); return r && r.length === n && rolesOk(r) && !hourCols(head) && !(r.includes('no') && r.includes('ytd') && !r.includes('now')) ? r : null } // repair 28, reader 28's #4: “Hours Rate YTD” too, any count of columns
// Is the line under a title on the list? And, for a line with one number: is any column heading over it one of the person’s own money alone?
// Under a heading of hours alone (“Hours”, then “YTD”), up to the next title, nothing is filled in: the numbers there can be hours (repair 12).
// A title with a footnote mark (“Deductions*”) points to a note the paste may have left out, such as “*employer contributions”, and a title that
// comes right after a column heading under another title (“Employer contributions”, “YTD”, “Deductions”) can sit inside that title: under either,
// nothing is filled in unless both titles are on the list (repair 15).
const MARK = /[*†‡§¹²³⁴⁵⁶⁷⁸⁹]/; export const onList = t => HEADS.includes(norm(t)) && !MARK.test(String(t));
// Repair 17: every title over the line is on the list, and the column heading over it has no footnote mark (“Current YTD*”: the mark can say the
// columns are the employer’s), so its columns are asked.
const safe = l => onList(l.title) && (l.outers || (l.outer ? [l.outer] : [])).every(onList) && !l.hours && !MARK.test(String(l.head));
// For numbers whose columns the person named, a heading that is also the title is read without its column words: “TAXES CURRENT YTD” is under
// “taxes”, “Employer taxes” stays “employer taxes”, and a heading of column words alone (“Employee YTD Employer YTD”, “EE YTD ER YTD”) is under
// the title before it. So is “Description YTD Current” (repair 11).
const WHO = ['employee', 'employer', 'ee', 'er', 'description', 'item', 'items', 'type', 'name']; // whose column it is, and the column of names
// Repair 26, reader 26's #1: a title of column words and the person's own who-words (“EE Current YTD”, “Employee Current YTD”) is a column heading
// of the section above it: a pay word there sits in that section (“Deductions”), and a section above it I can't place marks it too
// Repair 27, reader 27's #1: the employer's who-words too (“EE YTD ER YTD” under “Deductions”): which column is whose is asked anyway, and the title is the section above
const ERW = ['employer', 'er'], erT = l => { const t = norm(l.title).split(' '); return whoT(l) && t.some(w => ERW.includes(w)) && !t.some(w => ['employee', 'ee'].includes(w)) }; /* repair 60, reader 54's note 1: a heading that names your columns and your employer's is no section of the employer's */ // repair 28, reader 28's #1: “Employer YTD” under “Earnings” is the employer's section
const whoT = l => { const t = norm(l.title).split(' ').filter(Boolean); return t.some(w => CELLS[w]) && t.filter(w => !CELLS[w]).every(w => WHO.includes(w)) }, eff = l => whoT(l) ? l.above : l.title;
// Repair 16: a heading with a footnote mark (“Deductions* Current YTD”), or one under a title that isn’t on the list, is asked about here too.
const safeCols = l => { if (l.title !== l.head || MARK.test(String(l.head))) return safe(l); if (MARK.test(String(l.head)) || !(l.outers || (l.outer ? [l.outer] : [])).every(onList) || l.hours) return false; const t = norm(l.head).split(' '); if (!t.some(w => CELLS[w])) return safe(l);
  const rest = t.filter(w => !CELLS[w] && !NAMECOL.includes(w)), who = rest.every(w => WHO.includes(w)); return who ? listed(l.above) : HEADS.includes(rest.join(' ')) }; // repair 26: “Deductions*” above is not on the list // repair 25: “Employer Pay Current YTD” is not “pay”
// Two lines that both name Social Security, or both name Medicare (“Social Security” and “SS Tax”), are asked about: one of them can be the wages the
// tax is taken from (repair 12). twice is set by build() for the stub it reads.
const KINDS = [['social security', 'social security tax', 'oasdi', 'soc sec', 'ss tax', 'fica ss', 'fica oasdi', 'fica social security', 'socsec', 'soc sec tax', 'social security ee', 'oasdi ee', 'fed oasdi', 'fica social security ee', 'social security tax ee', 'social security tax wh', 'social security tax w h'], ['medicare', 'medicare tax', 'fica medicare', 'fica med', 'med tax', 'medtax', 'medicare ee', 'fed med', 'fica medicare ee', 'medicare tax ee', 'medicare tax wh', 'medicare tax w h']]; // repair 27: “SocSec”, “MedTax” // repair 33, reader 33's note 1: “Social Security EE”, “Medicare EE”
let twice = new Set();
const FICA = ['fica', 'fica tax', 'fica taxes', 'fica withholding']; // both taxes on one line (repair 23)
// Repair 25, reader 25's #4: income tax names, federal and state. A line above the top rate of the gross pay (37% federal, 13.3% state, the
// highest state rate) can't be the tax withheld: it can be the wages the tax is taken from (“Federal Income Tax 78500” beside “Federal Tax 9420”)
const FED = ['federal income tax', 'federal tax', 'federal withholding', 'federal withholding tax', 'fed tax', 'fed withholding', 'fed income tax', 'fit', 'fitw', 'fit tax', 'fed w h', 'federal w h', 'fed wh', 'fed income tax w h', 'federal tax withholding', 'fed income tax wh', 'federal income tax wh', 'federal income tax w h', 'federal income tax withheld'], STATE = ['state income tax', 'state tax', 'state withholding', 'sit', 'sit tax', 'state w h', 'state wh', 'state withholding tax', 'swt', 'state tax withholding', 'state income tax wh', 'state income tax w h', 'state tax w h', 'state income tax withheld',
  ...'al ar az ca co ct dc de ga hi ia id il in ks ky la ma md me mi mn mo ms mt nc nd ne nj nm ny oh ok or pa ri sc ut va vt wi wv'.split(' ').flatMap(c => [`${c} state income tax`, `${c} state tax`, `${c} state withholding`])]; // repair 64: the name with the state’s letters before it, as ADP prints it // repair 27, reader 27's #4: “State W/H”
// Repair 26, reader 26's #4: local taxes (5% of the pay is above any city's rate) and state disability insurance (2% is above any state's rate).
// And two lines of one kind of tax (“Local Tax” and “City Tax”, “SDI” and “State Disability”, “State Income Tax” and “State Tax”) are both asked,
// like two Social Security lines: one of them can be the wages the tax is taken from, at any amount
const LOCAL = ['local tax', 'local income tax', 'city tax', 'city income tax', 'nyc tax', 'nyc income tax', 'local w h'], SDI = ['sdi', 'state disability', 'state disability insurance', 'ca sdi', 'casdi', 'ca sdi tax', ...['ca', 'hi', 'nj', 'ny', 'ri'].map(c => `${c} sui sdi tax`) /* repair 64 */, 'ny sdi', 'nj sdi', 'ny sdi tax', 'nj sdi tax' /* repair 65, reader 60's note 2 */], // repair 27, reader 27's #4: “CA SDI”, “NYC Tax”
      ADDMED = ['additional medicare tax'], ALIKE = [...KINDS, FED, STATE, LOCAL, SDI, ADDMED];
// Repair 32, reader 32's note 1: every tax name on these lists (“Fed WH”, “SWT”, “CA SDI”, “NYC Tax”, “SocSec”) is on the closed list as tax
for (const n of [...ALIKE.flat(), ...FICA]) if (!LABELS[n]) LABELS[n] = 'tax'; // repair 27, reader 27's #4: the extra Medicare tax is 0.9% of pay above $200,000, so a line above 0.9% of the pay is the wages
// A label with a footnote mark (“Roth 401(k)*”, “Match†”) points to a note the paste may have left out, such as “*employer contribution”: it is
// asked, never filled in, and it isn’t a copy of the same name without the mark (repair 14).
export const MARKS = /[*†‡§¹²³⁴⁵⁶⁷⁸⁹]/g;
const marked = l => !!l.foot || /[*†‡§¹²³⁴⁵⁶⁷⁸⁹]/.test(String(l.label));
// Under a title that names hours (“Hours and Earnings”), a line with one number can be hours as well as money: asked (repair 13).
// repair 20, reader 20's #1: a pay word under a title that names deductions or taxes (“Employee deductions”, then “Bonus 384”) can be a basis or a
// deduction named after the pay it comes from, not pay: asked, never filled in
const CUTS = /\b(deductions?|taxes|withholdings?|statutory)\b/ /* repair 64: “Bonus” under “Statutory” is no pay line */, PERKS = t => /\bbenefits?\b/.test(t) && !/\b(earnings|pay|wages)\b/.test(t); // repair 54, reader 50's B4: “Bonus” under “Pre-Tax Benefits” is no pay line
// The title without its column words, when the rest is on the list (“Pay Current YTD” is “pay”), else the title (repair 24)
const bareTitle = h => { const n = norm(h), t = n.split(' ').filter(w => w && !NAMECOL.includes(w)); for (let k = 1; k < t.length; k++) { const a = t.slice(0, k).join(' '), b = t.slice(k).join(' ');
  if (HEADS.includes(a) && cells(b)) return a; if (HEADS.includes(b) && cells(a)) return b } return n };
// Repair 25, reader 25's #1: a list title with column words (“Pay Current YTD”, “Description Pay Current YTD”) is a list title, so a section
// above it that I can't place still marks its lines
const listed = t => onList(t) || !MARK.test(String(t)) && HEADS.includes(bareTitle(t));
// Repair 43, reader 40's B3: “Net” or “Net Amount” under a title of deductions or taxes can be the total of that part: asked. “Net Pay” is take-home by its name
const isNet = l => !marked(l) /* repair 44, reader 41's B3: “Net Pay*” has a note, so it is asked */ && ['net pay', 'take home pay'].includes(norm(l.label)); // take-home by its name: never a title, and its period is the one answered for the lines with one number (reader 40's N2)
const sumNet = l => ['net', 'net amount'].includes(norm(l.label)); // repair 44, reader 41's B2: “Net” and “Net Amount” name no pay: under “Earnings” they can be pay less pay taken back, so they are asked wherever they stand
const TAXHEAD = ['', 'taxes', 'employee taxes', 'tax deductions', 'statutory deductions', 'deductions statutory', 'statutory', 'withholdings'];
const sure = l => { const a = LABELS[norm(l.label)]; return marked(l) || ['fit', 'sit', 'sdi', 'state disability', 'state disability insurance'].includes(norm(l.label)) && !TAXHEAD.includes(bareTitle(eff(l))) /* repair 56 */ /* repair 51, reader 47's note 3: “FIT” under “Pre-Tax Benefits” can be a fitness benefit */ || (CUTS.test(norm(eff(l))) || l.late || (a !== 'gross' || !/\b(pay|earnings|wages)\b/.test(norm(l.label))) /* repair 56, reader 52's B4: “Gross” under “Pre-Tax Benefits” is asked; “Gross Pay” says what it is */ && (l.lateP || PERKS(norm(eff(l))))) && EARN.includes(a) || a === 'net' && (l.nums.length === 1 || sumNet(l)) || twice.has(norm(l.label)) || l.nums.length === 1 && /\bhours?\b/.test(norm(l.title)) ? undefined : a }; // “Net Pay” with one number: this check’s or the year’s? The label can’t say, so it is asked
export const plain = l => safe(l) && (l.head === l.title || !!cells(l.head)?.every(r => r === 'ytd' || r === 'now' || r === 'no'));
// A line with one number is a year-to-date amount only under no column heading, or under a heading that names one column, the year to date.
// Under “Current”, “Rate” or “Current YTD” its one number is this check’s amount, a rate, or one of two columns: the line is kept out of the sums,
// and the boxes it goes into are not checked (repair 11).
// A title made of column words and the name of the column of names (“Description Current”) names its columns too (repair 12).
// A heading read without its who-words names its columns only when no column comes twice: “Employee YTD Employer YTD” read as “YTD YTD” names none (repair 12).
// A title made of a title on the list and column words (“Deductions Current”, “Earnings This Period”) names its columns too: what a line is doesn’t
// settle which pay period its amount is for (repair 15).
export function period(h) { const t = norm(h).split(' ').filter(w => w && !NAMECOL.includes(w)); // repair 26, reader 26's #2: “Description Deductions Current”
  for (let k = 1; k < t.length; k++) { const a = t.slice(0, k).join(' '), b = t.slice(k).join(' ');
    if (HEADS.includes(a) && cells(b)) return cells(b); if (HEADS.includes(b) && cells(a)) return cells(a) } return null }
const named = h => cells(h) || (c => c && new Set(c).size === c.length ? c : null)(cells(norm(h).split(' ').filter(w => !WHO.includes(w)).join(' '))) || period(h);
const colHead = h => !!named(h); // for build(), which has a `named` of its own
// Repair 27, reader 27's #2: a heading whose columns, read without who-words, are all this check's (“Employee Current Employer Current”), or this
// check's and hours (“Hours Current”), names no year-to-date column: a line with one number under it is this check's amount, and so is one under a title after it
const nowCols = h => { const c = named(h) || cells(norm(h).split(' ').filter(w => !WHO.includes(w)).join(' ')); return c && c.includes('now') && c.every(r => r === 'now' || r === 'no') ? c : null };
export const yearly = l => { const c = named(l.head) || nowCols(l.head); return l.nums.length !== 1 || !c && l.head === l.title || c?.join() === 'ytd' };
// Repair 42: which lines need the question “is this amount for the year so far?”. Repairs 11 to 41 worked it out from what stood above each line, and
// every reader found another way past (reader 39: “Benefits”, “Current Period 0.00”, “Batch 120”, a date span, “Hours YTD”, “YTD*”). Nothing on the
// stub settles it, so no rule here tries: every line with one number is asked about, all of them in one question. Left out are only lines under a
// heading of this check’s columns or of hours alone (their amounts are kept out of the boxes) and lines that count as nothing: a check’s number, hours.
const ASIDE = ['check no', 'check number', 'check #', 'advice', 'advice no', 'advice number', 'voucher no', 'voucher number', 'employee id', 'employee no', 'employee number', 'file number'];
const YEARS1 = ['ytd', 'erytd'], money0 = a => !!TREAT[a] && a !== 'skip' && a !== 'head';
export const asked1 = (l, a) => l.nums.length === 1 && (yearly(l) || (named(l.head) || []).some(r => YEARS1.includes(r))) && (money0(a) || LABELS[norm(l.label)] !== 'skip' && !ASIDE.includes(norm(l.label)));
const gk = (title, head, n) => (title && title !== head ? norm(title) + ' > ' : '') + norm(head) + '|' + n; // the lines asked about together: same title, same heading, same count of numbers
// Lines with several numbers are asked about together only when, on each, the numbers are the last things on the line and each is written with
// cents (reg). Any other line with several numbers is asked about by itself. A line is read by its heading only when, besides, its year-to-date
// amount isn’t smaller than its amount for the check.
const CENTS = /\.\d\d\)?-?$/;
function fits(l, roles) {
  const at = r => { const i = roles.indexOf(r); return i < 0 ? null : Math.abs(l.nums[i].cents) }, low = (a, b) => at(a) !== null && at(b) !== null && at(a) < at(b);
  return l.reg && !low('ytd', 'now') && !low('erytd', 'ernow');
}
// The empty name is a line of digits alone, such as a date or a reference: “1.234,50” isn’t one, and is asked about (repair 12).
// repair 25: a date written with its month's name ("Pay Date 31 Dec 2025") is a date too; the month names are a closed list. A date line
// answered "not an amount" twice is not a heading (none() in build), so the lines under it are not held.
const SECW = [...new Set(HEADS.flatMap(h => h.split(' ')).filter(Boolean))]; // repair 34: the words of the section titles on the list (“Deductions”, “Employee Taxes”)
const MONTHS = ['jan', 'january', 'feb', 'february', 'mar', 'march', 'apr', 'april', 'may', 'jun', 'june', 'jul', 'july', 'aug', 'august', 'sep', 'sept', 'september', 'oct', 'october', 'nov', 'november', 'dec', 'december'];
const SPAN = ['to', 'thru', 'through', '\u2013', '\u2014']; // repair 30, reader 30's note 1: “12/01/2026 – 12/15/2026”, “12/01/2026 to 12/15/2026”
// Repair 49, reader 45's B7: how often pay comes, written after the dates (“12/01/2026 - 12/15/2026 (Biweekly)”), is part of the dates
const OFTEN = ['weekly', 'biweekly', 'bi-weekly', 'semimonthly', 'semi-monthly', 'monthly'], oft = t => OFTEN.includes(t.toLowerCase().replace(/[().,]/g, ''));
const DATEW = [...new Set(DATES.flatMap(d => d.split(' ')).filter(Boolean))]; // the words of the names of dates (“Pay Date”, “Period Ending”)
const isDate = l0 => { const l = { label: String(l0.label).split(/\s+/).filter(t => !oft(t)).join(' ') }; return !!l.label.trim() === !!String(l0.label).trim() && isDate0(l) };
const isDate0 = l => { const k = norm(l.label).replace(/[\u2013\u2014]/g, ' ' /* repair 31, reader 31's note 1: “12/01/2026–12/15/2026” */).split(' ').filter(t => t && !/^\d+$/.test(t) && !MONTHS.includes(t) && !SPAN.includes(t)).join(' '); return DATES.includes(k) && (k !== '' || String(l.label).split(/[\s\u2013\u2014]+/).every(t => /^[\d/,\-\u2013\u2014]*$/.test(t) || SPAN.includes(t.toLowerCase()) || MONTHS.includes(t.toLowerCase().replace(/[.,]/g, '')))) };
// Roles a person or a heading gave: usable when no column is named twice and, unless every number is “not an amount”, one is a year-to-date amount.
// A line with no year-to-date column (“Hours Current”) can be answered too: its amount is this check’s, and it is kept out of the sums (repair 12).
export function rolesOk(r) { const named = r.filter(x => x !== 'no'); return r.every(x => ROLES[x]) && new Set(named).size === named.length }

// ---- Reading the lines. Every token that is wholly a number is a number; everything else on the line is its label. A line with a digit in it is
// a row, shown to the person. A line with no digit is a heading: it is shown beside the rows under it and decides nothing but column names.
// A minus, a bracket or a dollar sign written apart from its amount belongs to it: “Bonus - 600.00”, “( 360.00 )”, “475.00 -”, “$ 560.00 -”
// (repair 12). A minus between two amounts belongs to the one that isn’t zero: “0.00 - 450.00” is −450.00 and “1600.00 - 0.00” is −1600.00, and
// brackets around one amount belong to it: “0.00 ( 800.00 )” is −800.00. A minus between two amounts that aren’t zero can belong to either: the
// line is marked loose, and no amount on it is read until the minus is written next to its amount (repair 13).
const SIGN = /^[-\u2212\u2013($]+$/, END = /^[-\u2212\u2013)]+$/, isNum = t => { const c = money(t); return c !== null && Number.isFinite(c) };
// Repair 45, reader 42's B1 and B2: brackets around one amount belong to it however they are spaced (“($ 200.00)”, “( 200.00)”, “$( 200.00 )”), a minus
// written onto a dollar sign belongs to the amount after it (“200.00 -$ 5,200.00”), and so does a minus after a closed bracket (“( 100.00 ) - $ 2,600.00”)
// Repair 47, reader 43's B4: a spreadsheet prints zero as “$ -” (“Dental $ - $ 2,850.00”), and a minus after an amount that ends with its own minus
// belongs to the next amount (“125.00- - $ 3,250.00”). “$ - 600.00” stays −600.00.
// Repair 48, reader 44's B3 and B4: also before an amount with its own minus (“$ - - 2,850.00”), and a name followed only by such zeros (“Reported Tips $ - $ -”,
// “Vision Pre-Tax - -”) is a line of zeros, not a title.
// Repair 49, reader 45's B6: a long dash is a zero too, alone or after a dollar sign (“Reported Tips —”, “Reported Tips $ — $ —”), each dash is one zero
// (“$ - $ -” is two), and dashes around a title (“– Deductions –”), after a title's words or after the name of a date (“Pay Date -”) are no amount.
// Repair 55, reader 51's B1 and B2: whichever rule reads a dash or “n/a” as a zero, the zero is written as NIL, which no stub prints, so read() knows that the
// column is empty (“401(k) Pre-Tax ($ 250.00) --”, “401(k) Pre-Tax $ 250.00 $ -” in a table of three columns). Each rule marked its own dashes before, or forgot to.
const NIL = '0000000.00', close = line => line.replace(/(^|\s)(\$?\s*\(\s*[-\u2212\u2013]?\s*\$?\s*[-\u2212\u2013]?\s*(?:\d[\d,]*(?:\.\d*)?|\.\d+)\s*[-\u2212\u2013]?\s*\))(?=\s|$)/g, (_, a, b) => a + b.replace(/\s+/g, '')); // close: “( 250.00 )” is one word
const dashes = line => { const m = /^([*\u2020\u2021\u00a7]?[^\s\-\u2212\u2013\u2014*=_].*[^\s\-\u2212\u2013\u2014$])((?:\s+(?:(?:\$\s*)?[-\u2212\u2013\u2014]+|n\/a)){1,8})$/i.exec(line), t = m && norm(m[1]); return !m || DATES.includes(t) || t.split(' ').every(w => SECW.includes(w)) || isNum(m[1].split(/\s+/).at(-1)) /* “Bonus 475.00 -” is an amount with its minus */ || HEADS.includes(t) || cells(t) ? line : m[1] + m[2].replace(/\s+(?:(?:\$\s*)?[-\u2212\u2013\u2014]+|n\/a)/gi, ' ' + NIL) }; // repair 50, reader 46's U21: a dash of any length (“Reported Tips ---”), and “n/a”
const tie = line => close(dashes(line).replace(/(^|\s)\$\s*[-\u2212\u2013\u2014]+(?=\s*\$|\s*[-\u2212\u2013\u2014]\s*\$|\s+[-\u2212\u2013]\s*[\d.]|\s+\(|\s*$)/g, (_, a) => a + '$' + NIL + ' '))
  .replace(/(^|\s)([-\u2212\u2013]\$)\s+(?=[\d.])/g, '$1$2').replace(/(\d\.?[)\-\u2212\u2013]\s+)([-\u2212\u2013])\s*(\$?)\s*(?=[\d.])/g, '$1$2$3');
// Repair 50, reader 46's U22 and U23: a dash standing alone beside an amount is an empty column when the table has exactly that many more columns
// (“401(k) Pre-Tax - 5,400.00” under “Current YTD”). columns: how many the heading names, or the lines under it have. Without such a table, a long
// dash beside an amount is no minus and no part of the name. A pay line with a short dash can be pay taken back, so its columns are asked (ask).
const LONE = /(^|\s)((\$\s*)?[-\u2212\u2013\u2014]+|n\/a)(?=\s|$)/gi;
// Repair 60, reader 54's B5: the employer's column has other names too (“Company YTD”, “Co. Match YTD”)
const PAYER = ['employer', 'er', 'company', 'co', 'firm', 'agency', 'match', 'matching'], PAIDBY = ['paid', 'contribution', 'contributions', 'contrib', 'share', 'cost', 'portion'];
const wide = h => { const w = norm(h).split(' ').filter(x => x), er = w.filter((x, i) => PAYER.includes(x) && !PAYER.includes(w[i - 1])).length, c = cells(w.filter(x => !WHO.includes(x) && !PAYER.includes(x) && !PAIDBY.includes(x)).join(' ')); return !c || c.length < 2 || er >= c.length ? null : er ? [c.length, c.length - er] : [c.length] }; // “Employee Current Employee YTD” has two columns, whatever “- 26.66 -” looks like
function empties(line0, columns) {
  const line = close(line0); // repair 55: brackets with a space inside are one amount before the columns are counted
  // Repair 51, reader 47's V23: only the amounts and dashes at the end of the line are columns. A dash with a word after it is part of the name (“Medical - Pre-Tax 120.00 3,120.00”).
  const t = line.split(/\s+/); let first = t.length; while (first > 0 && (isNum(t[first - 1]) || /^(\$?[-\u2212\u2013\u2014]+|\$|n\/a)$/i.test(t[first - 1]))) first--;
  const fits0 = n => [].concat(columns).includes(n);
  // repair 55, the seat's own check: a whole number at the end of the name (“Health Plan 125 1,643.08 n/a 3,286.27”) is no column when every amount after it has cents
  if (first && /^[-\u2212\u2013\u2014]$/.test(t[first]) && /^(\d{3}|\(\d{3}\))$/.test(t[first + 1]) && t.slice(first + 2).some(isNum) && t.slice(first + 2).every(x => !isNum(x) || /\.\d\d\b/.test(x)) && fits0(t.slice(first + 2).length)) first++; // repair 60, the seat's own check: “Health Plan – 125 -- 0.00”: the dash before the 125 is part of the name too
  const after = t.slice(first + 1).filter(isNum), empty = t.slice(first).length - after.length - 1, fits = n => [].concat(columns).includes(n);
  if (first && /^(\d{1,4}|\(\d{1,4}\))$/.test(t[first]) /* repair 60, reader 54's note 2: “Health (125) - 2,600.00” */ && after.length && after.every(x => /\.\d\d\b/.test(x)) && (fits(after.length + empty) || /(^|\s)(?:[-\u2212\u2013]{2,}|\u2014+|n\/a)(\s|$)/i.test(t.slice(first + 1).join(' ')) && /\d\s+[-\u2212\u2013]\s+\$?\s*[\d.]/.test(t.slice(first + 1).join(' ')) && fits(after.length + empty - 1)) && (Array.isArray(columns) || !fits(after.length + 1 + empty))) first++;
  const k = t.slice(first).filter(isNum).length; if (!k || first < 1) return { line };
  const name = t.slice(0, first).join(' '); let rest = t.slice(first).join(' '), d = (rest.match(LONE) || []).length; if (!d || t.slice(first).some(x => /[()]/.test(x) && !isNum(x)) || /\(\s*\$?\s*$|\(\s*\$?\s*[\d.,]*[.,]\d+\s*\)/.test(name)) return { line }; // amounts in brackets are read by join
  // Repair 52: with more dashes than the table has empty columns, the dash right at the amount is its minus (“HSA Pre-Tax -- - 422.67” and
  // “HSA Pre-Tax 422.67 - --” under “Current YTD”). Both dashes stayed in the name and the amount counted as money taken out.
  if (Array.isArray(columns)) columns = columns.includes(k + d) ? k + d : columns[0];
  const was = d; if (k + d !== columns) { rest = rest.replace(/^((?:(?:\$\s*)?(?:[-\u2212\u2013\u2014]+|n\/a)\s+)+)([-\u2212\u2013])\s+(?=\$?\s*[\d.])/i, '$1$2').replace(/(\d)\s+([-\u2212\u2013])((?:\s+(?:\$\s*)?(?:[-\u2212\u2013\u2014]+|n\/a))+)$/i, '$1$2$3')
    // an empty column on one side and a minus on the other (“-- 914.47 -”, “- 914.47 --”): the long dash or “n/a” is the empty one
    .replace(/^((?:\$\s*)?(?:[-\u2212\u2013]{2,}|\u2014+|n\/a)\s+\$?\s*[\d.,]+)\s+([-\u2212\u2013])$/i, '$1$2').replace(/^([-\u2212\u2013])\s+(\$?\s*[\d.,]+\s+(?:\$\s*)?(?:[-\u2212\u2013]{2,}|\u2014+|n\/a))$/i, '$1$2'); d = (rest.match(LONE) || []).length;
    // repair 55: “-- 409.74 - 7,375.49” under three columns: the short dash between two amounts is the minus of the one before it
    if (k + d === columns + 1 && /(^|\s)(?:[-\u2212\u2013]{2,}|\u2014+|n\/a)(\s|$)/i.test(rest)) { rest = rest.replace(/(\d)\s+([-\u2212\u2013])\s+(?=\$?\s*[\d.])/, '$1$2 '); d = (rest.match(LONE) || []).length } } const sure = d < was; // one reading is left: nothing to ask
  // Repair 51, reader 47's V24: a short dash beside an amount can also be its minus (“Dental Pre-Tax 300.00 -”): dash marks the line, so what it is gets
  // asked (build). A dash before two amounts or more can be part of the name too, so the columns are asked (ask). at: which numbers are dashes, from the end.
  if (columns > 1 && k + d === columns) { const cells1 = rest.replace(/\$\s+/g, '$').split(/\s+/).map(x => !isNum(x)).reverse();
    return { line: name + ' ' + rest.replace(LONE, ' ' + NIL).trim(), at: cells1.map((x, i) => x ? i : -1).filter(i => i >= 0), dash: !sure && /(^|\s)[-\u2212\u2013](\s|$)/.test(rest), ask: /(^|\s)[-\u2212\u2013](\s|$)/.test(rest) && LABELS[norm(name)] === 'gross' || k > 1 && cells1.at(-1) } }
  return { line: name + ' ' + rest.replace(/(^|\s)(\$?\s*(?:\u2014+|[-\u2212\u2013]{2,})|n\/a)(?=\s|$)/gi, ' ').trim() }; // repair 53, the seat's own check: “--” is an empty column too, never a minus (“Vision Pre-Tax -- 369.39”)
}
// Repair 61, reader 55's B1 and B2: a footnote mark can stand at an amount instead of at the name (“401K -144.00* 3,744.00”, “3,744.00†”, “(80.00)**”, “* 80.00”).
// Such an amount was left in the name, so the other amount on the line was read alone, as the year's. The mark is taken off before the line is read, and foot
// marks the line: what it is gets asked. Stars before a number with no cents, comma or dollar sign stay (“****1234” is an account, “125*” a section on a stub line written with cents).
const FM = '*†‡§¹²³⁴⁵⁶⁷⁸⁹', FMS = new RegExp(`[${FM}]`, 'g'), ALLM = new RegExp(`^[${FM}]+$`), INM = new RegExp(`\\d[${FM}]+[\\d.,]`);
function unfoot(line) {
  if (!line.match(FMS)) return { line, foot: false };
  const t = line.split(/\s+/), whole = !/\d\.\d\d/.test(line), money1 = x => !!x && /\d/.test(x) && isNum(x) && (whole || /\.\d\d|[$,]/.test(x)); let foot = false;
  const bare = t.map(x => { const c = x.replace(FMS, ''); if (c === x || !c || INM.test(x)) return x; const star = /^[^\d]*\*{2,}/.test(x) && !/\.\d\d|[$,]/.test(c); if (!star && money1(c) || /^\$?[-\u2212\u2013\u2014]+$|^n\/a$/i.test(c) && t.length > 1) { foot = true; return c } return x });
  const out = bare.filter((x, i) => { const alone = ALLM.test(x) && (money1(bare[i - 1]) || money1(bare[i + 1])); if (alone) foot = true; return !alone });
  return { line: out.join(' '), foot };
}
// An amount I can't read as one (“144.00CR”, “<300.00>”, “+300.00”, “144.00a”, “144.00|3,744.00”) is never passed over as a part of the name: no amount on that
// line is read until it is written in plain digits (repair 61). Rates, hours and dates (“6.00%”, “25.00/hr”, “80.00hrs”, “1.50x”, “12.15.26”) are no such amount.
const ODD = t => !isNum(t) && (/^[^\d%\/]*\d[\d,]*\.\d\d([^\d.%\/][^%\/]{0,4})?$/.test(t) && !/^[x@×]|\d(x|h|hrs?|hours?)\.?\)?$/i.test(t) || /\d\.\d\d[^\dx@×%\/.]{1,3}\$?\d[\d,]*\.\d\d(?!\d)/.test(t)
  || /^[$(−-]*\d{1,3}(,\d{3})+\.(\d\d([.%]|\/ytd)|\d[o])$/i.test(t)); // repair 62, reader 56's N1: “3,744.00.”, “3,744.00%”, “3,744.00/YTD”, “3,744.0O”; a rate or hours never has thousands and one of these
function join(toks) {
  const n = toks.map(isNum), used = toks.map(() => false), at = new Map(), out = [];
  for (let k = 0; k < toks.length; k++) if (n[k]) {
    const zero = j => money(toks[j]) === 0, me = zero(k);
    let s = k; while (s > 0 && !used[s - 1] && !n[s - 1] && SIGN.test(toks[s - 1])) s--;
    let e = k; while (e + 1 < toks.length && !n[e + 1] && END.test(toks[e + 1])) e++;
    const wrap = toks.slice(s, k).some(t => t.includes('(')) && toks.slice(k + 1, e + 1).some(t => t.includes(')')); // brackets around this amount alone (repair 44, reader 41's B1: also behind a dollar sign, “$ ( 200.00 ) $ 5,200.00”)
    if (s < k && s > 0 && n[s - 1] && !wrap && !toks[s].startsWith('$') /* repair 43, reader 40's B2: a dollar sign opens the amount after it (“$ 3,000.00 $ 78,000.00”) */ && (me || !zero(s - 1))) s = k;
    const nx = toks[e + 1] === '$' ? e + 2 : e + 1; if (e > k && nx < toks.length && n[nx] && !wrap && (me || !zero(nx))) e = k; // repair 43: also when a dollar sign stands before the next amount
    const text = toks.slice(s, e + 1).join(''); if ((s < k || e > k) && isNum(text)) { for (let j = s; j <= e; j++) used[j] = true; at.set(s, { e, text }) }
  }
  for (let i = 0; i < toks.length; i++) { const m = at.get(i); if (m) { out.push(m.text); i = m.e } else out.push(toks[i]) }
  // repair 13; repair 43: a run of signs between two amounts too (“3,000.00 - $ 78,000.00”), and never a dollar sign alone
  out.loose = out.some((t, i) => { if (!isNum(t)) return false; let j = i + 1, sign = false; while (j < out.length && !isNum(out[j]) && (SIGN.test(out[j]) || END.test(out[j]))) { if (out[j] !== '$') sign = true; j++ } return sign && j < out.length && isNum(out[j]) })
    || out.some((t, i) => i > 0 && /^\$?[\d.,]+$/.test(out[i - 1]) && isNum(out[i - 1]) && /^[-\u2212\u2013]\$?[\d.,]+[-\u2212\u2013]$/.test(t)); // repair 52: “438.13 -219.07 -”: a minus on both sides of an amount, so the first can belong to the amount before it
  return out;
}
export function parse(text) {
  const first = read(text, new Map()), most = {}, want = new Map(); for (const l of first) if (l.nums.length > 1) most[l.headAt] = Math.max(most[l.headAt] || 0, l.nums.length);
  // repair 55, the seat's own check: “Employee Current Employee YTD Employer YTD” over lines that all leave a column empty (“Medical 141.81 — 7,374.37”): the longest line
  // has two numbers, so the dash was dropped, and one question covered lines of two kinds. The heading says how many columns there are; a line can leave the employer's out
  for (const l of first) want.set(l.i, cells(l.head)?.length || wide(l.head) || most[l.headAt] || 0);
  return read(text, want);
}
function read(text, want) {
  const out = [], seen = {}; let head = '', title = '', headAt = -1, titleAt = -1, above = '', hours = false, fresh = false, outer = '', outers = [], bare = false, dh = null, prev = -1, before = '';
  const raw = [], pos = new Map(); // the lines as printed, without the page numbers and the like that are left out below
  String(text ?? '').split(/\r?\n/).forEach((line, i) => {
    if (/^(page\s*\d{1,3}|(pg|p)\.?\s*\d{1,3}(?=\s*(of|\/)))(\s*(of|\/)\s*\d{1,3})?$/i.test(line.trim())) return; // repair 40, reader 38's #9: a page number (“Page 1 of 2”) is the paper's, not a line or a title; repair 45: “PG 250” alone can be a parking garage
    if (/^(pay\s+)?(frequency|freq\.?)\s*:[^\d]*(\(\d{1,3}\)|\d{1,3})?$/i.test(line.trim())) return; // and “Pay Frequency: Biweekly” says how often pay comes, over the whole stub: no section's title
    // repair 42, reader 39's note 2: the person's own savings rate (“401(k) Rate 6%”) and the last digits of a bank account (“Checking ****4521”) have no
    // dollar amount and are no section's title. A rate of the employer's (“Employer Match Rate 4%”) isn't on this list: it can be the title of the employer's money
    if (/^((my|employee|ee)\s+)?((pre-?\s?tax|roth|after-?\s?tax|traditional)\s+)?((401\s?\(?k\)?|403\s?\(?b\)?|457\s?\(?b\)?|retirement|savings|deferral|contribution)\s+){0,3}(rate|percent|percentage|pct\.?)\s*:?\s*\d{1,3}(\.\d{1,4})?\s?%$/i.test(line.trim())) return;
    if (/^(checking|account|acct\.?|savings\s+(account|acct\.?))(\s+(account|acct\.?))?\s*:?\s*[*x•·]{2,}\d{3,4}$/i.test(line.trim())) return; // repair 43, reader 40's B1: only a real mask right before three or four digits, and never the bare word “Savings”: “Savings ..... 2500” is money put away, and was dropped without a word
    const un = unfoot(line.trim()), gaps = empties(un.line, want.get(i)), toks = join(tie(gaps.line).split(/\s+/).filter(Boolean)); if (!toks.length) return; pos.set(i, raw.length); raw.push(line.trim()); const last = prev, over = before; prev = i; before = line.trim();
    const odd = toks.find(ODD), nums = [], label = []; toks.forEach((t, ti) => { const c = money(t); if (c !== null && Number.isFinite(c) && !toks.loose && !odd) nums.push({ text: t, cents: c, ti }); else label.push(t) });
    // A line with no digit is a heading, unless it is the name of a date. A title right after a heading of this check’s columns alone (“Current”,
    // then “Deductions”) is a section of that heading: its lines keep the heading, and a line with one number there is this check’s amount, not
    // the year’s. A line in between ends the heading (“Current”, a line, then “Earnings”). A title right after a column heading that is under
    // another title is kept with that title as outer (repair 15).
    // Repair 16: a title right after another title, with no line between them, sits inside it too (“Employer contributions”, then “Deductions”),
    // and a run of titles right after this check’s columns all keep them (“Current”, “Deductions”, “After tax deductions”). A title after a line
    // that was under this check’s columns (“This pay period”, “Taxes”, a tax, then “Deductions”) can still be under them: its lines are
    // in the one question about lines with one number (repair 42).
    // Repair 17: every title in such a run is kept (outers), not the one just above: “Employer contributions”, “Deductions”, “Other deductions” keeps
    // the employer title over the lines of the last one, and a line is filled in only when every title over it is on the list.
    for (const n of nums) if (String(n.text).includes(NIL)) Object.assign(n, { text: '\u2013', dash: true }); // repair 55: whichever rule read the dash
    const law = /^sec(tion|\.)?\s*125(\s+(cafeteria|plan|deductions?|benefits?|pre-?\s?tax))*\s*:?$|^(pay(\s+(period|run))?|period|check|paycheck)\s*(#|no\.?)?\s*\d{1,2}\s+of\s+\d{1,2}$|^(roth\s+)?(401\s?\(?k\)?|403\s?\(?b\)?|457\s?\(?b\)?)$/i.test(line.trim()); // repair 42: “Section 125 Plan” is a title, 125 the section of the tax law, and so is “Pay 26 of 26”
    if (law || !/\d/.test(toks.join(' '))) { dh = DATES.includes(norm(line)) || cells(line)?.join() === 'now' /* repair 49, reader 45's B7: any heading of this check alone (“This Period”, “Current”) right above dates with no name of their own can be the name of those dates */ ? { head, headAt, fresh, hours, at: i, bare: !DATES.includes(norm(line)), col: !!cells(line) } : null; if (!DATES.includes(norm(line)) || cells(line)) { /* repair 28, reader 28's #5: “Pay Period” alone is a column heading, not the name of a date */ const h = law ? line.trim() : label.join(' '), c = cells(h);
      if (!c) { const keep = fresh && !!cells(head)?.every(r => r === 'now') && !period(h); outers = (fresh || bare) && title ? [...outers, title] : []; outer = outers.at(-1) || ''; above = title; title = h; titleAt = i; hours = false; if (!keep) { head = h; headAt = i } fresh = keep; bare = true }
      else { head = h; headAt = i; fresh = true; bare = false; if (c.every(r => r === 'no')) hours = true } } return }
    // repair 29, reader 29's #4: “Pay Period” over the dates it names (“12/01/2026 - 12/15/2026”) was the name of those dates, not a column heading
    // repair 30, reader 30's #4: it can also be this check's column with the dates of the check under it (“Deductions”, “Pay Period”, the dates,
    // “Roth 401(k) 180.00”), and the stub can't say which: under a column heading (“Current YTD”) the heading comes back; otherwise the heading
    // above comes back, and the lines with one number are asked about anyway (reader 29's “Gross Pay 74500.00” is the year's, reader 30's
    // Roth line this check's)
    if (dh && dh.at === last && isDate({ label: label.join(' ') }) && !(dh.bare && norm(label.join(' ')).split(/[ \u2013\u2014]/).some(w => DATEW.includes(w)))) { ({ head, headAt, fresh, hours } = dh); if ((dh.bare || dh.col) && named(head)?.join() === 'ytd' /* repair 52, reader 48's P2: “Current” stays, it is this check's column either way */) { if (named(title)?.join() === 'ytd') title = title.replace(/\b((employee|ee)\s+)?(y[\s./_-]*t[\s./_-]*d|year[\s-]+to[\s-]+date)\b\.?(\s+(amount|amt)\b\.?)?/gi, ' ') /* repair 53, reader 49's B6: “Y-T-D” and “YTD Amount” too */.replace(/\s+/g, ' ').trim() /* “Deductions YTD” over this period's lines is “Deductions” */; head = title; headAt = titleAt } } dh = null; /* repair 51, reader 47's V26 and P6: “Employee YTD” too, and only when the name over the dates can be this check's column: after “Pay Date” the heading above holds */ // repair 50, reader 46's U27: a heading of one column (“YTD”) doesn't come back over a line that can be this check's: the line shows no column heading
    fresh = false; bare = false;
    const k = norm(label.join(' ')) + '|' + nums.map(n => n.cents).join(','), key = k + '|' + (seen[k] = (seen[k] || 0) + 1);
    const reg = !gaps.ask && nums.every((n, j) => n.ti === toks.length - nums.length + j && (n.dash || CENTS.test(n.text)));
    out.push({ i, over, raw: line.trim(), toks, label: label.join(' '), nums, foot: un.foot, odd, loose: !!toks.loose, dash: !!gaps.dash, reg, head, title, above, outer, outers, headAt, titleAt, hours, key, gkey: nums.length > 1 ? (reg ? gk(title, head, nums.length) : 'line:' + key) : null });
  });
  // repair 67, readers 60 to 62: names and amounts on separate lines. An amount on a line of its own can belong to the line above it or to the line
  // under it, and no list of titles tells which. Both are kept, and build() asks. An amount right beside another one gets no name
  const bareA = s => s !== undefined && (/\d/.test(s) && /^[\s$()\-\u2212\u2013\d.,]+$/.test(s) || /^\$?\s*[\-\u2212\u2013\u2014]+$/.test(s)), nameA = s => s !== undefined && !bareA(s) && !/\d\.\d\d|\d,\d{3}|\d\/\d/.test(s);
  const dollars = !raw.some(s => /\d\.\d\d(?!\d)/.test(s)); // a stub written without cents
  for (const l of out) { l.row = pos.get(l.i); l.ck = l.key }
  for (const l of out) if (!norm(l.label) && l.nums.length) { const j = l.row, beside = bareA(raw[j - 1]) || bareA(raw[j + 1]);
    l.up = !beside && nameA(raw[j - 1]) ? raw[j - 1] : ''; l.down = !beside && nameA(raw[j + 1]) ? raw[j + 1] : ''; l.cash = l.nums.some(n => n.cents && (dollars || /\.\d\d|[$,]/.test(n.text)));
    // repair 68, a reviewer's second paste: the same amounts with their names on the other side kept the first paste's answer, and every name moved on by one.
    // ck: the line with the names on both sides of it. The question about the order and the answers about columns are kept by it
    if (l.up || l.down) { l.ck = `${l.key}|${norm(l.up)}<>${norm(l.down)}`; if (l.gkey === 'line:' + l.key) l.gkey = 'line:' + l.ck } }
  // short: another line under the same heading has more numbers written the same way, so the table has a column this line leaves blank or the
  // heading doesn’t name. Such a line is never read by its heading.
  const most = {}; for (const l of out) if (l.reg && l.nums.length > 1) most[l.headAt] = Math.max(most[l.headAt] || 0, l.nums.length);
  for (const l of out) l.short = l.nums.length > 1 && l.nums.length < (most[l.headAt] || 0);
  // repair 55, the seat's own check: under “Employee Current Employee YTD Employer YTD” a line with two numbers can leave out the employer's column or this
  // check's (“457(b) 136.49 3,548.74”, “Vision 3,036.49 6,073.09”). A line whose numbers stand to each other in another way than the first one's gets its own question
  const pairOf = l => l.nums.some(n => n.dash || !n.cents) ? null : l.nums[0].cents / l.nums[1].cents, firsts = {};
  for (const l of out) if (l.reg && l.nums.length === 2 && wide(l.head)?.[0] >= 3 && pairOf(l) !== null) { const r = pairOf(l), f = firsts[l.gkey] ??= r; if (r < 0 || r * f < 0 || Math.max(r / f, f / r) > 1.25 || Math.max(r, 1 / r) < 3 /* repair 56, reader 52's AA27: two amounts this close can be yours and your employer's, not one check and the year */ || out.some(x => x.reg && x.gkey === l.gkey && x.nums.some(n => n.dash)) && !out.some(x => x !== l && x.reg && x.gkey === l.gkey && pairOf(x) !== null) /* only lines with a dash beside it: nothing to compare it with */) l.lone = true }
  // repair 59, reader 53's B4: under a heading with a column of the employer's, a line with fewer numbers than the heading has columns can leave out any of them,
  // and its amounts don't show which (“100.00 2,600.00” can be this check and the year, or yours and the employer's): each such line gets its own question
  for (const l of out) if (l.reg && l.nums.length > 1) { const w = wide(l.head); if (w?.length === 2 && l.nums.length < w[0]) l.lone = true }
  // repair 60: and so can a line that is shorter than another one under a heading with a word I don't know beside its columns (“Employee Current Employee YTD Plan YTD”)
  const strange = h => { const t = norm(h).split(' ').filter(Boolean); return t.some(w => CELLS[w]) && t.some(w => !CELLS[w] && !PERWORD(w) && ![...WHO, ...NAMECOL, ...HOURWORDS, ...SECW].includes(w)) };
  for (const l of out) if (l.reg && l.short && strange(l.head)) l.lone = true;
  for (const l of out) if (l.lone) { l.reg = false; l.gkey = 'line:' + l.ck }
  return out;
}
// What a heading on the lists says each number of a line is, or null
const byHeading = l => safe(l) && !l.short ? headRoles(l.head, l.nums.length) : null;

/** Turns the lines and the answers into what is counted. ans: { treat: Map(key → answer), cols: Map(gkey → [role]), dup: Map(dkey → 'all' | index), names: Map(key → 'above' | 'below' | 'none') }.
 * hand: rows typed by hand, [{ key, label, amount, treat }].
 * Returns { entries, groups, dups, open }. An entry is one amount: { key, label, head, amount, payer, treat, auto, now, low, dropped, unread, line }.
 * open lists what is still to be answered: rows (entries with no answer), groups (columns with no usable answer), dups (names that come up twice). */
// The key a line with a minus is answered under, in a question about corrections (repair 14)
// The answers that have an answer of their own for money given back, and those answers. Lines with any other answer get a sign question when there are two or more.
const OWNBACK = ['k', 'b', 'g', 's', 'pre', 'care', 'hsa', 'kback', 'bback', 'gback', 'sback', 'prerefund', 'careback', 'hsarefund', 'after', 'hsaafter', 'gn', 'tax', 'taxback', 'afterback', 'hsaafterback'];
// Repair 53, reader 49's B2: life insurance cost already in the gross pay is no money taken from the pay, so its sign says nothing about a deduction's
const CUT = k => TREAT[k]?.cash === -1 && k !== 'lifein';
export const lineKey = e => 'back|' + (e.hand ? 'hand:' + norm(e.label) + ':' + e.signed.amount : e.key);
const BACK = /\b(void|voided|cancel|cancelled|canceled|cancellation|reversal|reversed|reverse|refund|refunds|refunded|correction|corrections|adjustment|adjustments|adj|recredit|credit(?! card| tips)|credits|return|returned|recovery|clawback|rev|rfd|overpayment|overpayments|overpaid|ovpmt|repay|repaid|repayment|rfnd|cxl|cxld|cncl|canc|corr|rebate|cr)\b/; // repair 27, reader 27's #5: RFND, CXL, CNCL // repair 26, reader 26's #5: RFD, overpayment // repair 65, reader 60's note 3: “Credit Card Tips” is pay, not money given back
// Repair 32, reader 32's #1 and #5: two lines of one plan: one kind, and for taxes one tax (“Federal Income Tax” and “Fed WH”), for health premiums
// one benefit (“Medical Pre-Tax” and “Pre-Tax Medical”), or one name with more words or a word for money given back
const ben = e => norm(e.label).split(' ').filter(w => !['pre', 'tax', 'pretax', 'before', 'ee', 'employee'].includes(w)).sort().join(' '); /* repair 35, reader 35's #4: “Medical Pre-Tax EE” is the plan of “Medical Pre-Tax” */
const taxOf = e => { const n = norm(e.label), k = ALIKE.findIndex(x => x.includes(n)); return k < 0 ? n : 'alike' + k };
const onePlan = (x, e, k) => k !== 'tax' && k !== 'pre' || (k === 'tax' ? taxOf(x) === taxOf(e) : ben(x) === ben(e)) || [x, e].some(y => BACK.test(norm(y.label))) || [[x, e], [e, x]].some(([a, b]) => norm(b.label).startsWith(norm(a.label) + ' '));
export function build(lines, ans = {}, hand = []) {
  const cols = ans.cols || new Map();
  const treat = ans.treat || new Map(), dupAns = ans.dup || new Map(), signAns = ans.sign || new Map(), entries = [], groups = new Map();
  // Repair 67 and 68: which name each amount on a line of its own has comes first. What an amount is, and whether it was given back, is kept by the amount
  // and the name it really gets, so an answer never moves to another name when the order, the paste or a line beside it changes. With no name yet, it is
  // kept by the lines beside it
  const alike = lines.filter(l => l.up !== undefined), eg = alike.find(l => l.cash && l.up && l.down);
  const nkey = 'names|' + alike.map(l => l.ck).join('||'), na = ans.names?.get(nkey), order = eg ? { key: nkey, line: eg, answer: ['above', 'below', 'none'].includes(na) ? na : null } : null;
  const calls = l => { if (order) return order.answer === 'above' ? l.up : order.answer === 'below' ? l.down : ''; const one = l.up || l.down; return one && !onList(one) && !colHead(one) ? one : '' };
  for (const l of alike) l.called = calls(l) || '';
  // the order can change on one stub (net pay under its name after amounts over theirs): a line this page knows as the name of an amount, right beside
  // this one and used by no other amount, can be its name, so this amount gets none
  if (order?.answer && order.answer !== 'none') { const up = order.answer === 'above', taken = new Set(alike.filter(l => l.called).map(l => l.row + (up ? -1 : 1)));
    for (const l of alike) { const other = up ? l.down : l.up; if (l.called && other && LABELS[norm(other)] && !taken.has(l.row + (up ? 1 : -1))) l.called = '' } }
  if (alike.length) lines = lines.map(l => l.up === undefined ? l : { ...l, key: l.called ? `${l.key}|=${l.called.trim().toLowerCase()}` : l.ck });
  // Repair 52 (the seat's own check, seed 347 #127): “Mileage - 104.38” under a year-to-date and a this-check column. The year holds this check, so a dash
  // can't be an empty year beside an amount for this check: it is a minus, or the amount is the year's. The line's own columns are asked
  const noYear = l => { const r = cols.get(l.gkey) || byHeading(l); return !!r && r.length === l.nums.length && [['ytd', 'now'], ['erytd', 'ernow']] /* repair 53, reader 49's B3: the employer's columns too */.some(([a, b]) => { const y = r.indexOf(a), n = r.indexOf(b); return y >= 0 && n >= 0 && !!l.nums[y].dash && !l.nums[n].dash && !!l.nums[n].cents }) };
  // Repair 51, reader 47's V24: once the person says a line with a dash gave money back, the dash was a minus and a column is blank: which one is asked
  lines = lines.map(l => l.reg && (l.dash && (['payback', 'paybackin'].includes(treat.get(l.key)) || /(back|refund)$/.test(treat.get(l.key) || '') || ['', '#er'].some(x => signAns.get('back|' + l.key + x) === 'back') /* repair 53, reader 49's B4: the employer's side of a line too */) || noYear(l) /* repair 54, reader 50's B1: “--”, “—” and “n/a” too */) ? { ...l, reg: false, gkey: 'line:' + l.ck } : l);
  // Which lines could be headings. A line with a digit and no amount I can read, unless it is a date on the list, is a title I don’t know for the
  // lines after it, up to the next title, whatever is answered for it. So is a line with one number that the person marks as a heading.
  // And while a line with numbers is neither filled in nor answered, it could still be a heading: nothing after it, up to the next title, is
  // filled in from a list (wait). A column heading after such a title keeps it as its title.
  const told = l => { const r = cols.get('line:' + l.ck) || l.reg && cols.get(l.gkey); return !!r && r.length === l.nums.length && rolesOk(r) };
  // repair 25, reader 25's #2: a line whose numbers are all answered “not an amount” (“2026 Tier 2 Employer Match”) is a heading too
  // only a line asked by itself: lines answered together under a column heading that holds hours stay lines (reader 14's case 1)
  // repair 26, reader 26's #3: or a line answered with the lines like it under a title with no column heading (“Earnings”, then “Employer Match 50.00 6.00”)
  const none = l => (l.nums.length > 1 || l.nums.length === 1 && !/\b(hours?|hrs)\b/.test(norm(l.label)) /* repair 43, reader 40's B4: “Employer Plan 2026” answered “not an amount” is a title too; hours are not */) && !isDate(l) && told(l) && (cols.get('line:' + l.ck) || (l.reg && l.head === l.title ? cols.get(l.gkey) : null))?.every(r => r === 'no');
  twice = new Set(ALIKE.flatMap(k => { const hit = lines.filter(l => l.nums.length && k.includes(norm(l.label))); return hit.length > 1 ? hit.map(l => norm(l.label)) : [] }));
  // Repair 18, reader 18's #8 to #10: a title off the list, or a line answered as a heading, can be a section over everything after it, not only
  // up to the next title (“Employer 401(k)”, then “Roth 401(k)”, then a cost line or a zero memo): until a title that names the person's own
  // pay, deductions or taxes, each later line keeps it in its titles, so a list name under it is asked, not filled in
  let over = null, scope = null, pend = false, brk = false, caution = false, held = false, cut = false, perk = false;
  for (const l of lines) {
    if (over && l.titleAt > over.i) over = null;
    // repair 19, reader 19's #3: once a line with an amount sits under a title that names the employer (“Employer plan”, then “Plan ID 876”), a bare
    // “Pay” or “Earnings” after it can be the employer's own working (a bonus basis): only “Employee deductions” or “Employee taxes” end the caution then
    // repair 23, reader 23's #3: the section a line sits in is known first, so a line under a title answered as a heading is read under that title
    if (over) { l.title = over.label; if (l.headAt < over.i) { l.head = over.label; } if (l.gkey && l.reg) l.gkey = gk(l.title, l.head, l.nums.length) }
    if (OWN.includes(norm(l.title)) && !(held && ['pay', 'earnings'].includes(norm(l.title)))) { caution = false; held = false }
    // repair 23, reader 23's #2: any title off the list can name the employer's side in words no list holds (“ER Plan”), so once a line with an amount
    // sits under one, a bare “Pay” or “Earnings” doesn't end the caution (it was only a title with “employer” or “company” in it). A title that names
    // the person's own hours or earnings, and no employer (“Hours and Earnings”), is still ended by “Earnings”, as before
    if (!listed(l.title) && !(whoT(l) && listed(l.above)) || erT(l) || treat.get(l.key) === 'head' || none(l)) { caution = true; const t = norm(treat.get(l.key) === 'head' || none(l) ? l.label : l.title); if (!MINE.includes(t)) held = true } // repair 24, reader 24's #3: any line under it holds the section, whatever words the title has (“Plan Code A1” under “Employer Plan”, “Match Eligible Wages”), unless the whole title is on MINE
    if (caution && (listed(l.title) || whoT(l) && listed(l.above)) && treat.get(l.key) !== 'head' && !none(l)) l.outers = [...(l.outers || []), 'a section above it I can’t place'];
    // repair 21, reader 21's #1: “Employee deductions”, then “Pay”, then “Bonus 217”: a pay title after a title that names deductions or taxes can
    // be a basis inside the deductions as well as more pay, so a pay word under it is asked, never filled in
    if (CUTS.test(norm(l.title)) || !l.nums.length && CUTS.test(norm(l.label)) || (l.outers || []).some(o => CUTS.test(norm(o)))) cut = true; l.late = cut && ['pay', 'earnings'].includes(bareTitle(eff(l)));
    if (PERKS(norm(l.title)) || !l.nums.length && PERKS(norm(l.label)) || (l.outers || []).some(o => PERKS(norm(o)))) perk = true; l.lateP = perk && ['pay', 'earnings'].includes(bareTitle(eff(l))); // repair 55, reader 51's B5: “Pay” after “Pre-Tax Benefits” too // repair 24, reader 24's #3: “Pay Current YTD” is a pay title too
    const sc = over ? 'over' + over.i : l.titleAt; if (sc !== scope) { scope = sc; pend = false; brk = false }
    l.wait = pend; l.brk = brk;
    if (l.nums.length && l.nums.every(n => n.cents === 0) && !LABELS[norm(l.label)] && (!TREAT[treat.get(l.key)] || treat.get(l.key) === 'skip')) brk = true; // repair 38: the lines after a line of zeros off the lists, answered or not, are read apart from the lines above it, up to the next title
    if (l.nums.length > 1 && l.nums.every(n => n.cents === 0) && !LABELS[norm(l.label)] && !TREAT[treat.get(l.key)]) { caution = true; held = true } // repair 35, reader 35's #7: “Employer Contributions 0.00 0.00” too
    if (!l.nums.length) { if (!isDate(l) && treat.get(l.key) !== 'skip') over = l /* repair 38, the generator's date titles: a line answered “not money” (“Run Date 12/15/2023”) is not a title, and the column above it holds */ }
    else if (l.nums.length === 1) { const a = treat.get(l.key); if (l.nums[0].cents === 0 /* repair 35, reader 35's #7: any line of 0 off the lists, with cents or not (“Co Paid Benefits 0.00”) */ && !LABELS[norm(l.label)] && !TREAT[a]) { caution = true; held = true } /* repair 28, reader 28's #6: “Employer Code 00” is a code, not an amount: the lines after it are asked */ if (a === 'head' || none(l)) over = l; else if (!TREAT[a] && !(isNet(l) && !l.wait && plain(l)) && (l.nums[0].cents !== 0 || !sure(l)) && !( /* repair 27, reader 27's note 2: a line of 0 with a name off the lists (“Employer Tier 0”) can be a heading, so the lines after it wait */!l.wait && plain(l) && sure(l) && !(l.nums[0].cents < 0 && EARN.includes(sure(l))))) pend = true }
    else if (none(l)) over = l;
    else if (!told(l)) { const by = l.wait ? null : byHeading(l); if (!by || !fits(l, by)) pend = true }
  }
  // The one question for every line with one number (repair 42): all for the year, all for this check, or answered line by line. Its key holds the lines
  // it was asked about, so an answer never covers a line pasted later. One line alone is asked by itself.
  const singles = lines.filter(l => asked1(l, treat.get(l.key))), okey = 'ones|' + singles.map(l => l.ck).join('||'), oa = singles.length > 1 ? cols.get(okey) : null, okOnes = !!oa && oa.length === 1 && ['ytd', 'now', 'each'].includes(oa[0]);
  const ones = singles.length > 1 ? { key: okey, alone: true, odd: false, held: false, head: '', n: 1, lines: singles, roles: okOnes ? oa : null, auto: false, ok: okOnes, one: true, all: true } : null, each = !ones || okOnes && oa[0] === 'each'; if (ones) groups.set(okey, ones);
  // repair 60, the seat's own check: “Dependent Care FSA 0.00 -” under “Amount YTD”: one number, 0.00 for this check, beside an empty column. The year's amount isn't on the stub, so the line isn't passed over
  const bare0 = l => l.nums.length === 1 && l.nums[0].cents === 0 && /(^|\s)(\$\s*)?([-\u2212\u2013\u2014]+|n\/a)\s+\$?\s*0*\.00$|(^|\s)\$?\s*0*\.00\s+(\$\s*)?([-\u2212\u2013\u2014]+|n\/a)$/i.test(String(l.raw).replace(/[*†‡§¹²³]+(?=\s|$)/g, '').trim()); // repair 62: a note mark behind the 0.00 or the n/a changes nothing (“0.00** n/a”)
  for (const l of lines) {
    if (!l.nums.length) { entries.push({ key: l.key, label: l.label, shown: l.label, head: l.head, amount: null, payer: 'you', unread: true, line: l }); continue }
    if (singles.includes(l) && ones && !each) { const role = ones.ok ? ones.roles[0] : 'ytd'; /* until it is answered the page shows no result, and asks what each line is at the same time */ entries.push({ key: l.key, label: l.label, shown: l.label, head: l.head, amount: l.nums[0].cents, at: 0, payer: 'you', line: l, nowOnly: role === 'now', noYear: role === 'now' && bare0(l), said: ones.ok, byOnes: ones.ok /* repair 44, reader 41's B9: a name of its own, “whole” says written without cents */ }); continue }
    if (singles.includes(l)) { // answered line by line: which column its one number is in (repair 11)
      const gk = 'line:' + l.ck, r = cols.get(gk), role = r && r.length === 1 && ROLES[r[0]] ? r[0] : null; groups.set(gk, { key: gk, alone: true, odd: false, held: false, head: l.head, n: 1, lines: [l], roles: r || null, auto: false, ok: !!role, one: true, mixed: !yearly(l) });
      if (role && role !== 'no') entries.push({ key: l.key + (role.startsWith('er') ? '#er' : ''), label: l.label, shown: l.label, head: l.head, amount: l.nums[0].cents, at: 0, payer: role.startsWith('er') ? 'er' : 'you', line: l, nowOnly: role === 'now' || role === 'ernow', noYear: (role === 'now' || role === 'ernow') && bare0(l), said: true });
      continue }
    if (l.nums.length === 1) { entries.push({ key: l.key, label: l.label, shown: l.label, head: l.head, amount: l.nums[0].cents, at: 0, payer: 'you', line: l, nowOnly: !yearly(l), noYear: !yearly(l) && bare0(l) }); continue }
    // one answer for the lines under one heading with the same count of numbers; a line answered by itself (under 'line:' and its key) is its own group
    // a line that waits on a line above it is not read by its heading yet, and doesn’t join the lines that are (later)
    const named = byHeading(l), byHead = l.wait ? null : named, later = l.reg && l.wait && !!(named || groups.get(l.gkey)?.auto) /* repair 35: a waiting line I can't read by its heading doesn't join the lines that were read by it either */ && !cols.has('line:' + l.ck) && !cols.has(l.gkey), odd = l.reg && !cols.has('line:' + l.ck) && !cols.has(l.gkey) && !!byHead && !fits(l, byHead); // odd: the heading names the columns, and this line doesn’t fit it
    const alone = odd || !l.reg || cols.has('line:' + l.ck) || noYear(l) /* repair 54, the seat's own check: the columns can be answered under a title that is known only now */, apart = !byHead && !later && !!groups.get(l.gkey)?.auto /* repair 36, reader 36's #5: a line I can't read by its heading (“Employer HSA” after “Employer Contributions 0.00 0.00”) never joins the lines that were */, gk = alone ? 'line:' + l.ck : later ? l.gkey + '|later' : apart ? l.gkey + '|apart' : l.brk ? l.gkey + '|brk' /* repair 38: a line after a line of zeros off the lists (“Employer Contributions 0.00”) is not answered with the lines above it either (“Employer HSA 2,033.05 2,869.19” under “EE Current EE YTD”): the zeros can be the title of a section with other columns */ : l.gkey;
    let g = groups.get(gk); if (!g) { const own = cols.get(gk), auto = alone ? null : byHead, roles = own || auto; groups.set(gk, g = { key: gk, alone, odd, held: later && !own, head: l.head, n: l.nums.length, lines: [], roles, auto: !own && !!auto, ok: !!roles && roles.length === l.nums.length && rolesOk(roles) }) }
    g.lines.push(l); if (!g.ok) continue;
    const at = r => { const i = g.roles.indexOf(r); return i < 0 ? null : l.nums[i].cents };
    // the name shown for the line keeps every number that was answered as not an amount, such as the 125 of “Section 125 Health”
    const shown = l.toks.filter((t, j) => !l.nums.some((n, i) => n.ti === j && (g.roles[i] !== 'no' || n.dash || n.cents === 0 /* repair 52, reader 48's B1: a dash is no part of the name; repair 59: nor is 0.00 */))).join(' ');
    // Repair 53, reader 49's B5: a dash for this check beside the year's net pay or gross pay is an amount the stub doesn't show, not 0.00
    const noNow = r => { const i = g.roles.indexOf(r); return i >= 0 && !!l.nums[i].dash }, hid = ['now', 'ernow'].some(noNow) /* the seat's own check: also when the net pay stands under the employer's columns */ && (isNet(l) || ['', '#er'].some(x => ['net', 'netnow', 'gross'].includes(treat.get(l.key + x))) || !treat.has(l.key) && LABELS[norm(l.label)] === 'gross');
    // Repair 54, the seat's own check: a year-to-date column that is a dash beside an amount for this check isn't zero, even when the person says which column it is
    const gone = (y, n) => { const i = g.roles.indexOf(y), j = g.roles.indexOf(n); return i >= 0 && j >= 0 && (!!l.nums[i].dash && !l.nums[j].dash /* repair 60, reader 54's B6: also beside 0.00 for this check (“401(k) Pre-Tax 0.00 n/a”): this stub writes zero as 0.00, so “n/a” or a dash is something else */ || l.nums[i].cents === 0 && !!at(n)) /* repair 56, the seat's own check: nor is the 0.00 the page asks for in place of such a dash; repair 59, reader 53's B1: also beside an amount with a minus */ };
    const none0 = l.nums.some((n, i) => n.dash && g.roles[i] === 'no'); // the empty column was answered “not an amount”
    if (at('ytd') !== null && !gone('ytd', 'now')) entries.push({ key: l.key, label: l.label, shown, head: l.head, amount: at('ytd'), cols: true, at: g.roles.indexOf('ytd'), noNow: noNow('now'), now: hid ? null : at('now'), low: at('now') !== null && Math.abs(at('ytd')) < Math.abs(at('now')), payer: 'you', line: l });
    else if (at('now') !== null) entries.push({ key: l.key, label: l.label, shown, head: l.head, amount: at('now'), cols: true, at: g.roles.indexOf('now'), now: at('now'), payer: 'you', line: l, nowOnly: true, noYear: at('now') === 0 && (at('ytd') !== null || none0) }); // repair 12
    if (at('erytd') !== null && !gone('erytd', 'ernow')) entries.push({ key: l.key + '#er', label: l.label, shown, head: l.head, amount: at('erytd'), at: g.roles.indexOf('erytd'), now: hid ? null : at('ernow'), low: at('ernow') !== null && Math.abs(at('erytd')) < Math.abs(at('ernow')), payer: 'er', line: l });
    else if (at('ernow') !== null) entries.push({ key: l.key + '#er', label: l.label, shown, head: l.head, amount: at('ernow'), at: g.roles.indexOf('ernow'), now: at('ernow'), payer: 'er', line: l, nowOnly: true, noYear: at('ernow') === 0 && (at('erytd') !== null || none0) });
  }
  for (const h of hand) { const ok = Number.isFinite(h.amount) && h.amount !== null; entries.push({ key: h.key, label: h.label, shown: h.label, head: '', amount: ok ? h.amount : null, unread: !ok, payer: 'you', hand: true, own: h.treat }) }
  // repair 62, reader 56's N3: an amount on a line of its own (“401(k)”, then “3,480.00”) is called by its name on the page and in the note to payroll.
  // repair 67, readers 58 to 62: which line holds the name is asked once for the paste, never worked out: titles, dates and a “Net Pay” line at the end
  // made one order look like the other. With a name on one side only there is nothing to ask, unless that line is a section's title
  const bareE = entries.filter(e => !e.hand && !e.unread && !norm(e.shown || ''));
  // a name with a number in it (“401(k) Match”) is no line of its own once it names the amount beside it; until the question is answered it waits
  const near = new Map(); for (const l of alike) for (const [t, d] of [[l.up, -1], [l.down, 1]]) if (t && (order && !order.answer || l.called && l.called === t && (!order || order.answer === (d < 0 ? 'above' : 'below')))) near.set(l.row + d, true);
  const nameOnly = l => !l.nums.length && near.has(l.row), used = order && !order.answer ? [] : lines.filter(nameOnly);
  if (used.length) { lines = lines.filter(l => !used.includes(l)); for (let i = entries.length; i--;) if (used.includes(entries[i].line)) entries.splice(i, 1) }
  if (order && !order.answer) for (const e of entries) if (e.unread && nameOnly(e.line)) e.wait = true;
  for (const e of bareE) e.shown = e.line.called || 'Amount with no name';
  // Each amount is kept as its size, as it was before repair 11; the minus it was written with is kept beside it in `signed`, for ledger() (repair 11).
  for (const e of entries) if (e.amount !== null && e.amount !== undefined) { e.signed = { amount: e.amount, now: e.now }; e.amount = Math.abs(e.amount); if (e.now !== null && e.now !== undefined) e.now = Math.abs(e.now)
    // split: a minus on one of the line’s two amounts and not the other. Whether this check’s amount was taken out or given back can’t be read (repair 12).
    // A year-to-date amount of zero beside a check’s amount with a minus (“-100.00 0.00”) is a split too (repair 13).
    e.split = !e.nowOnly && !!e.now && Math.sign(e.signed.now) !== Math.sign(e.signed.amount);
    e.whole = !!e.line && e.line.nums.every(n => !n.text.includes('.')) } // written without cents
  // a name that comes up twice with an amount: asked, showing each amount
  const said = e => (e.hand ? e.own : treat.get(e.key)) || LABELS[norm(e.label)];
  const sets = new Map(); for (const e of entries) if (e.amount && norm(e.label) /* repair 61, reader 55's B3: lines with no name aren't one name twice */ && !['skip', 'head'].includes(e.hand ? e.own : treat.get(e.key) || LABELS[norm(e.label)]) /* reader 59: nor is a line the page itself leaves out */ /* reader 57: a line left out is never offered, and one line left is no question */) { const k = norm(e.label) + (String(e.label).match(MARKS) || []).join('') + '|' + e.payer; if (!sets.has(k)) sets.set(k, []); sets.get(k).push(e) }
  // Copies written both with and without a minus: 'all' takes the ones with a minus off the others, 'add' adds them all by size (repair 12).
  const dups = []; for (const [k, list] of sets) if (list.length > 1) { const key = k + '|' + list.map(e => e.amount).join(','), mixed = list.some(e => e.signed.amount < 0) && list.some(e => e.signed.amount > 0), a0 = dupAns.get(key), a = a0 === 'add' && !mixed ? undefined : a0, d = { key, list, mixed, answer: a ?? null }; dups.push(d);
    // 'all' keeps every copy; which of the ones with a minus give money back is then asked line by line, like any other line (repair 14: choosing
    // the copies used to decide the minus too, and a stub with one correction and one deduction written with a minus had no true answer).
    // 'add' is kept for answers filled in from outside the page: every copy, none of them a correction.
    if (a === 'all' || a === 'add') { if (mixed && a === 'add') list.forEach(e => e.way = 'add'); if (a === 'all') list.forEach(e => e.twin = true) }
    // repair 20: 'some:0,2' keeps those copies only (any two or three of three or four)
    else if (/^some:\d+(,\d+)+$/.test(a || '')) { const keep = new Set(a.slice(5).split(',').map(Number)); if ([...keep].every(i => i < list.length) && keep.size > 1 && keep.size < list.length) list.forEach((e, i) => { if (!keep.has(i)) e.dropped = true; else e.twin = true }); else d.answer = null }
    // repair 44, reader 41's B4: “count it once” over one amount shown for this check and for the year keeps the year's
    else if (a !== undefined) { const p = list[+a], y = p?.nowOnly ? list.findIndex(e => !e.nowOnly && e.signed.amount === p.signed.amount) : -1, one = y < 0 ? +a : y;
      // w2-reader-56: “Count it once” (one amount on every copy) kept the first line also when the person had left that one out, and dropped their own
      // 401(k), HSA or Social Security line. A line left out is never the one kept, and lines answered in two different ways are both kept
      const counts = list.filter(e => !['skip', 'head'].includes(said(e))), keep = new Set([list[one]]);
      if (list.every(e => e.signed.amount === list[0].signed.amount) && counts.length) { keep.clear(); const by = new Map(); for (const e of [...(counts.includes(list[one]) ? [list[one]] : []), ...counts]) if (!by.has(said(e))) by.set(said(e), e); for (const e of by.values()) keep.add(e); if (keep.size > 1) d.split = keep.size /* repair 64: the page says so */ }
      list.forEach(e => { if (!keep.has(e)) e.dropped = true }) } }
  // A Social Security line above 6.2% of the gross pay line, or a Medicare line above 2.35% of it, can’t be the tax: it can be the wages the tax is
  // taken from. It is asked, never filled in (repair 13).
  // Repair 23, reader 23's #4: with no gross pay line, the pay lines stand for it (“Regular 63200” and “Social Security 63200”); and a line named
  // only “FICA” is both taxes together, 7.65% of the pay, so one above that is the wages too (“FICA 68400” beside “Gross Pay 68400”)
  // Repair 24, reader 24's #1: a line answered as gross pay or pay counts as one too (“Salary” answered as gross pay beside “FICA 68400”), and while
  // no line is either yet, a Social Security, Medicare or FICA line waits: it is filled in once the pay is known, or asked when it never is
  const kind = e => TREAT[treat.get(e.key)] ? treat.get(e.key) : LABELS[norm(e.label)], mine = e => !e.hand && !e.unread && !e.dropped && e.payer === 'you' && e.line && e.amount > 0, byHand = e => e.hand && !e.unread && e.amount > 0, gl = entries.filter(e => mine(e) && kind(e) === 'gross' || byHand(e) && e.own === 'gross'), pl = entries.filter(e => mine(e) && kind(e) === 'pay' || byHand(e) && e.own === 'pay'); // repair 26, reader 26's probe B5e: a gross pay line added by hand counts too
  const gAmt = gl.length === 1 ? gl[0].amount : !gl.length && pl.length ? pl.reduce((t, e) => t + e.amount, 0) : null;
  const wage = n => KINDS[0].includes(n) || KINDS[1].includes(n) || FICA.includes(n);
  // repair 25, reader 25's #4: a FICA line beside a Social Security line and a Medicare line can be their sum shown again: asked
  // repair 26, reader 26's #4: any line whose name has a Social Security word and any with a Medicare word (“OASDI”, “Medicare EE”)
  const SSW = /\b(social security|soc sec|socsec|oasdi|ss|osadi)\b/, MEDW = /\b(medicare|med|medi|medtax)\b/ /* repair 27: “SocSec”, “MedTax” */, split = [SSW, MEDW].some(w => entries.some(e => mine(e) && !FICA.includes(norm(e.label)) && w.test(norm(e.label)))), /* repair 31, reader 31's #5: a FICA line beside a Social Security line alone or a Medicare line alone (“FICA 5900” beside “OASDI 365.80”) can be the wages: both are asked */ ficaHere = entries.some(e => mine(e) && FICA.includes(norm(e.label)) && kind(e) === 'tax') /* a FICA line answered as wages to leave out no longer counts */;
  const base = e => { const n = norm(e.label); return (KINDS[0].includes(n) || KINDS[1].includes(n)) && ficaHere || gAmt !== null && (KINDS[0].includes(n) && e.amount > Math.min(gAmt, CAPS[0]) * 0.062 + 100 /* repair 36, reader 36's #6: no more than 6.2% of the year's limit */ || KINDS[1].includes(n) && e.amount > gAmt * 0.0235 + 100 || FICA.includes(n) && (e.amount > Math.min(gAmt, CAPS[0]) * 0.062 + gAmt * 0.0145 + Math.max(0, gAmt - 20000000) * 0.009 + 100 || split) || FED.includes(n) && e.amount > gAmt * 0.37 + 100 || STATE.includes(n) && e.amount > gAmt * 0.133 + 100 || LOCAL.includes(n) && e.amount > gAmt * 0.05 + 100 || SDI.includes(n) && e.amount > gAmt * 0.02 + 100 || ADDMED.includes(n) && e.amount > Math.max(0, gAmt - 20000000) * 0.009 + 100 /* repair 28, reader 28's note 2: 0.9% of the pay above $200,000 */ || e.amount > gAmt * 0.5) };
  // Repairs 28 to 30, readers 28's to 30's sign blockers: a deduction can be written with a minus or without one, and money given back with the other
  // sign, and one stub can write its taxes one way and its deductions the other (reader 30's case 1). No line says which sign the stub uses, so once
  // deductions and taxes of both signs are on the stub, every deduction is asked. Lines answered by the person count, so a line off the lists
  // answered “401(k)” counts. Two lines of one kind with different signs are asked by their own sign question.
  const kd = e => treat.get(e.key) || LABELS[norm(e.label)], dedK = a => ['k', 'sk', 'b', 'g', 's', 'any', 'pension', 'rk', 'rb', 'rg', 'rs', 'rany', 'pre', 'ride', 'care', 'hsa', 'hsaafter', 'after', 'tax'].includes(a), /* money taken from the person's pay; money given back, the employer's money and pay are not */
    dedAll = entries.filter(e => !e.hand && !e.unread && e.payer === 'you' && e.signed?.amount && dedK(kd(e))), ded = dedAll.filter(e => !e.dropped), sg = e => Math.sign(e.signed.amount),
    pair = e => ded.some(x => x !== e && kd(x) === kd(e) && sg(x) !== sg(e) && onePlan(x, e, kd(e))), rest = ded.filter(x => !pair(x)),
    paired = ded.some(pair) /* repair 34, reader 34's #1: a pair of one plan with both signs (“401(k) Pre-Tax -3,650.00”, “Pre-Tax 401(k) 350.00”) can be either way round, whatever its names say (“Roth 401(k) Adjustment”), and a tax beside it doesn't show how the stub writes a deduction (taxes can be written one way and deductions the other): every other deduction is asked, and a tax outside the pairs is filled in when all such taxes have one sign */,
    // repair 47, reader 43's note 1: two or more taxes all written one way and two or more deductions all written the other show how this stub writes
    // each, unless a line not answered yet could be a deduction with the other sign: nothing is asked for that alone
    taxes = rest.filter(x => kd(x) === 'tax'), cutsAll = rest.filter(x => kd(x) !== 'tax'), signsOf = a => new Set(a.map(sg)).size,
    // Repair 50, reader 46's U25 and U26, in place of repairs 48 and 49: the signs are read only when the net pay on the stub proves them: the pay less
    // every tax and deduction comes to it, for the year or for this check, and for neither is it more than that. A line whose cash can go either way
    // (tips, benefits outside the pay), like no net pay at all, proves nothing.
    kd1 = e => e.hand ? e.own : kd(e), mine1 = entries.filter(e => !e.unread && !e.dropped && (e.hand || e.payer === 'you')),
    // Repair 52, reader 48's B2: the net pay proves the signs only when nothing else on the stub can go either way. A line that adds to the pay and is
    // written with a minus or a dash counts the way the person answered, and until then nothing is proven; an amount shown only for the other period,
    // or no tax line at all, leaves the sum incomplete, so it proves nothing either.
    way = e => { const a = signAns.get(lineKey(e)), k = kd1(e); return a === 'back' ? -1 : a === 'add' || k === 'tax' || CUT(k) || /(back|refund|backin)$/.test(k) || !(e.signed?.amount < 0 || e.signed?.now < 0 || e.line?.dash) ? 1 : 0 },
    fitsNet = [e => e.nowOnly ? 0 : e.amount, e => e.nowOnly ? e.amount : e.hand ? 0 : e.now || 0].map((of, col) => {
      const on = mine1.filter(e => of(e) > 0), is = a => on.filter(e => a.includes(kd1(e))), nets = is(['net', 'netnow']), g = is(['gross']), p = is(['pay']), sum = a => a.reduce((t, e) => t + way(e) * of(e), 0), pay = g.length === 1 ? sum(g) : !g.length && p.length ? sum(p) : null, cash = e => ['tax', 'payback'].includes(kd1(e)) || kd1(e) === 'paybackin' && !g.length ? -1 : TREAT[kd1(e)]?.cash || 0;
      if (pay === null || !nets.length) return null; if (on.some(e => TREAT[kd1(e)]?.cash === null)) return null; /* repair 59, reader 53's note 2: a line whose cash can go either way proves nothing, and doesn't say the lines fail */ if (nets.length > 1 || on.some(e => !way(e) && (cash(e) || g.includes(e) || !g.length && p.includes(e)))) return false;
      const part = !is(['tax']).length || mine1.some(e => e.amount && cash(e) && (col ? !e.nowOnly && (e.hand || e.now === null || e.now === undefined) : e.nowOnly)), takes = on.reduce((t, e) => t + way(e) * cash(e) * of(e), 0), gap = of(nets[0]) - pay - takes;
      return Math.abs(gap) <= (on.every(x => x.whole) ? 50 * on.length : 2) ? part ? null : true : gap > 0 ? false : null }), // Repair 51, reader 47's V21 and V22: this check's net pay proves only the minus signs of this check's amounts, so it counts only when every
    // deduction has an amount for this check, with the sign of its year-to-date amount
    proven = !fitsNet.includes(false) && !mine1.some(e => e.amount && TREAT[kd1(e)]?.cash === null) && (fitsNet[0] === true || fitsNet[1] === true && [...cutsAll, ...taxes].every(e => e.nowOnly || e.now > 0 && !e.split)),
    could = !paired && taxes.length > 1 && cutsAll.length > 1 && signsOf(taxes) === 1 && signsOf(cutsAll) === 1 && (proven || !!entries.find(e => !e.hand && !e.unread && !e.dropped && e.amount && e.payer === 'you' && !kd(e))) /* while a line isn't answered yet the net pay can't prove it: the lines wait */, steady = could && proven && !entries.some(x => !x.hand && !x.unread && !x.dropped && x.payer === 'you' && x.signed?.amount && !kd(x) && (x.signed.amount < 0 || sg(cutsAll[0]) < 0)),
    both = new Set(rest.map(sg)).size > 1 && !steady,
    // Repair 52, reader 48's W26: two deductions or more, all with a minus, and neither a tax line nor the net pay to show that the stub writes them so
    bare = !taxes.length && cutsAll.length > 1 && cutsAll.every(x => sg(x) < 0) && fitsNet[0] !== true, lone = entries.filter(x => !x.hand && !x.unread && !x.dropped && x.payer === 'you' && x.signed?.amount < 0 && (dedK(kd(x)) ? !pair(x) && !dedAll.some(y => y.dropped && kd(y) === kd(x) && sg(y) !== sg(x) && Math.abs(y.signed.amount) === Math.abs(x.signed.amount) && onePlan(y, x, kd(x))) /* repair 33, reader 33's #1d: only a copy of the same size */ : !kd(x))) /* a line not answered yet can be a deduction with a minus too; a copy answered “count only one” with the other sign shows it is one deduction printed twice (reader 15's case 9) */, flip = (e, a) => dedK(a) && !!e.signed?.amount && !ded.some(x => x !== e && kd(x) === a && sg(x) !== sg(e)) && ((both || paired || bare) && OWNBACK.includes(a) /* repair 53, reader 49's B1: any other answer has no answer for money given back, so its sign is asked instead (alone, below) */ /* repair 35, reader 35's #3: taxes too, a tax line can be tax given back */ || lone.length === 1 && lone[0] === e);
  // Repair 32, reader 32's #1: a pair is two lines of one plan (two taxes of different kinds, “Federal Income Tax” and “State Income Tax -320.00”, are
  // not a pair, and show that the stub uses both signs), and the larger line of a pair counts for the stub's sign (“401(k) Pre-Tax -4,800.00” beside
  // “Pre-Tax 401(k) 410.00” shows deductions with a minus, so “Dental Pre-Tax 320.00” can be money given back). A copy answered “count only one”
  // no longer counts: the line kept is asked by itself when the other lines show the other sign
  // Repair 31, reader 31's #1: taxes too (“State Income Tax -280.00” beside plain deductions can be tax given back), and a deduction that is the
  // only line of the stub with a minus (“Dental Pre-Tax -315.00”, “401(k) Pre-Tax -410.00” beside a refund) can be money given back: no other line
  // shows that the stub writes deductions with a minus, so it is asked. A pair of one kind with both signs (“457(b) Pre-Tax 3,800.00”, “Pre-Tax
  // 457(b) -325.00”) has its own sign question and says nothing about how the other lines are written, so the signs are read from the lines outside such pairs
  // Repairs 28 to 30, readers 28's #3, 29's #2 and 30's #2: a line off the lists answered as tax (“CA SIT”, “Fed Medi”) can be the tax itself, so a tax
  // filled in by its name on the same stub (“State Income Tax 11700”, “Medicare 1820”, “FICA 6150”) can be the wages that tax is taken from: every
  // tax on the lists is asked, at any amount. Which kind a name off the lists is was read from its words in repair 29, and “CA” and “Medi” misled it
  // Repair 54, reader 50's B2: two marks of money given back on one amount, wherever they stand (“- $-450.00”, “(450.00) -”), beside deductions
  // that have one mark or none: one of the two marks can be an empty column, and the other one says the money came back
  const marks = e => { const t = String(e.line?.nums[e.at]?.text ?? ''); return (t.match(/[-\u2212\u2013]/g) || []).length + (/\(/.test(t) ? 1 : 0) }, twice2 = (e, x) => marks(e) > 1 && marks(e) > marks(x) /* repair 56, reader 52's B2: “-(-450.00)” beside “(-5,200.00)”: more marks than the other line, not just two */,
    // repair 59, reader 53's B6: a stub that writes some amounts in brackets and others with a minus (“(5,200.00)”, “-450.00”) can mark money given back that way.
    // Unless the year's net pay proves the signs, every deduction with a minus is asked until those left are all written alike
    style = e => { const t = String(e.line?.nums[e.at]?.text ?? '').replace(/[\s$]/g, '').replace(/[\u2212\u2013]/g, '-'), o = /\(/.test(t); return o && t.includes('-') ? 'both' : o ? '()' : t.startsWith('-') ? '-1' : t.endsWith('-') ? '1-' : 'cr' },
    unlike = (e, x) => x.signed?.amount < 0 && style(x) !== style(e), // repair 60, reader 54's B1 and B2: also beside lines with more marks (“(-5,200.00)”, “-450.00”)
    mixed = e => fitsNet[0] !== true && !e.hand && e.signed?.amount < 0 && entries.some(x => x !== e && !x.hand && !x.unread && !x.dropped && x.payer === 'you' && dedK(kd(x)) && unlike(e, x)),
    odd2 = e => mixed(e) || !e.hand && entries.some(x => x !== e && !x.hand && !x.unread && !x.dropped && x.payer === 'you' && x.signed?.amount && dedK(kd(x)) && twice2(e, x));
  // repair 55, reader 51's B4: “Savings Plan Adj -538.41” was given back, so “Dental Pre-Tax -109.90” can be too: asked, unless the year's net pay proves the signs
  const backs = (e, a) => fitsNet[0] !== true && !dedAll.some(x => x !== e && kd(x) === a && sg(x) !== sg(e)) /* two lines of one plan with both signs have a sign question of their own */ && entries.some(x => x !== e && !x.hand && !x.unread && !x.dropped && x.payer === 'you' && x.signed?.amount < 0 && (/(back|refund)$/.test(treat.get(x.key) || '') && treat.get(x.key) !== 'payback' || dedK(kd(x)) && signAns.get(lineKey(x)) === 'back') && !twice2(x, e) /* a second mark of its own says it: the other lines have one */);
  const offT = entries.some(e => !e.hand && e.payer === 'you' && treat.get(e.key) === 'tax' && !LABELS[norm(e.label)]),
    offTax = n => offT && [...ALIKE, FICA].some(k => k.includes(n));
  for (const e of entries) {
    const own = e.hand ? e.own : treat.get(e.key), n = norm(e.label), auto = e.hand ? null : e.unread ? (isDate(e) ? 'skip' : null) : e.payer === 'er' ? null : (e.cols ? safeCols(e.line) : !e.line.wait && plain(e.line)) && (e.said && isNet(e.line) && !twice.has(norm(e.label)) ? (e.nowOnly ? 'netnow' : 'net') : e.nowOnly && sure(e.line) === 'net' ? 'netnow' /* repair 59, reader 53's B2: “Net Pay 2,400.00 --” shows this check's take-home only */ : sure(e.line)) || null; // cols: the amount comes from a column that is the person’s own. Under a title not on HEADS (“Memo”, “Administration fees”) nothing is filled in (repair 11)
    const minus = !e.hand && e.signed?.amount < 0; // a pay line written with a minus could be pay taken back: asked, never filled in (repair 11)
    const early = auto === 'tax' && gAmt === null && (wage(n) || [FED, STATE, LOCAL, SDI, ADDMED].some(k => k.includes(n))); // repair 24; repair 27, reader 27's #4: every tax that has a top rate waits for the gross pay, not only Social Security and Medicare
    const fill = minus && EARN.includes(auto) || e.line?.dash && (['pay', 'gross'].includes(auto) || fitsNet[0] !== true && ['k', 'b', 'g', 's', 'pre', 'care', 'hsa', 'hsaafter', 'after', 'tax'].includes(auto) /* repair 52, reader 48's B5: dues, taxes and gross pay too */) /* repair 51: the year's net pay on the stub settles it when every deduction taken off comes to it */ || flip(e, auto) || OWNBACK.includes(auto) && (odd2(e) || minus && (auto !== 'tax' || fitsNet.includes(false)) /* repair 56, reader 52's B3: a tax line too, when the net pay on the stub is higher than its lines come to; repair 59, reader 53's B3: the year's or this check's */ && backs(e, auto)) || auto === 'tax' && (base(e) || early || offTax(n)) ? null : auto;
    e.treat = TREAT[own] ? own : fill; e.auto = !TREAT[own] && !!fill; e.unlike = !e.treat && !!auto && OWNBACK.includes(auto) && odd2(e); // repair 61, reader 55's note 1
    e.held = !e.treat && !e.hand && !e.unread && e.payer === 'you' && (early || could && !steady && dedK(auto) && flip(e, auto) && !(auto === 'tax' && (base(e) || offTax(n))) /* repair 49, reader 45's note 4: only a line not answered yet keeps the signs from being read */ || !e.cols && e.line.wait && plain(e.line) && !!sure(e.line) && !(minus && EARN.includes(sure(e.line))) && !e.line.dash); // it will be filled in once the lines above it are answered
    if (e.unread ? e.treat !== 'skip' && e.treat !== 'head' : e.treat === 'head' && (e.hand || e.cols || e.payer === 'er')) e.treat = null; // a line with no amount I could read can only be left out, be a heading, or be typed again
  }
  // A line of 0.00 is asked about only when its name says tips and no line is marked as tips: marked as tips, it proves box 7 is zero (repair 11).
  const tipped = entries.some(e => !e.dropped && TREAT[e.treat]?.tip); for (const e of entries) e.tipZero = !tipped && !e.treat && e.amount === 0 && /\b(tips?|tipped|gratuit(y|ies))\b/.test(norm(e.label)) || !e.treat && e.amount === 0 && !!e.line?.dash && !!e.now /* repair 52: “Dental Pre-Tax Refund 725.05 -” under “Amount YTD”: a dash in the yearly column beside an amount can be that amount's minus, so what the line is gets asked */;
  const all = [...groups.values()], open = () => ({ rows: entries.filter(e => !e.dropped && !e.treat && !e.held && (e.unread || e.amount !== 0 || e.tipZero || e.noYear /* repair 60 */)), groups: all.filter(g => !g.ok && !g.held), dups: dups.filter(d => d.answer === null) });
  // repair 52: “Medical:” is shown as “Medical”, and a dash left behind by an empty column isn't part of the name (“Medical Adj -”)
  for (const e of entries) if (!e.hand) e.shown = String(e.shown).replace(/(\S)\s*\.{3,}$/, '$1') /* repair 54: the dots between a name and its amount are no part of the name */.replace(/(\S)(?:\s+n\/a(?:\s+cr)?)+$/i, '$1') /* repair 59: nor is “n/a” */.replace(/(\S)\s*:+$/, '$1').replace(/(\S)\s+[-\u2212\u2013\u2014]+$/, '$1');
  // nothing left to answer above a line that waits (the line above it is a copy that isn’t counted): the line that waits is asked itself
  for (const e of entries) if (e.wait && !e.treat) e.held = true;
  let o = open(); if (!(order && !order.answer) && !o.rows.length && !o.groups.length && !o.dups.length) { for (const e of entries) e.held = false; for (const g of all) g.held = false; o = open() }
  // Lines with one answer, some written with a minus and some without (“Roth 401(k) 3,300.00” and “401(k) Roth -150.00”). A minus can mark money
  // given back, or be the way one part of the stub writes every deduction: which is never read from the stub, it is asked (repair 12).
  // A question about copies of one name answers it, when every line of the set is one of those copies.
  // Lines added by hand join them, with the minus typed (repair 13: reader 13 typed −950.00 and the page counted +950.00). The lines are grouped by their
  // answer alone, whoever’s column they are in: “City plan” in the employer’s column and “City reversal” are one plan (repair 13).
  // The answer: 'net' (every line with a minus takes money back), 'add' (none does), or 'back:' and the places, in the list of lines with a minus,
  // of the ones that do (“North Roth void” takes $200 back and “South Roth −1,200.00” is a deduction written the other way, repair 13).
  const yearGross = entries.some(e => !e.dropped && e.treat === 'gross' && e.amount && !e.nowOnly);
  const by = new Map(); for (const e of entries) if (!e.dropped && e.treat && (!NOSIGN.includes(e.treat) || (e.treat === 'gross' || e.treat === 'pay' && !yearGross) && e.signed?.amount < 0 /* repair 50, reader 46's U19 and U20: pay typed with a minus; repair 51, reader 47's V25: or pasted with one. Beside a gross pay line, “part of my gross pay” changes nothing, so it isn't asked */) && e.signed?.amount) { const k = e.treat; if (!by.has(k)) by.set(k, []); by.get(k).push(e) }
  // Lines with one answer all written with a minus are asked too when one of them, or its title, names a correction (“Branch cancellation”,
  // “Refunds”), or when they sit under different titles: a stub can write deductions with a minus and a refund of one with a minus as well (repair 15).
  // Repair 17: and when one name is another with words added (“Campus Roth” and “Campus Roth RFD”, “Lake Roth*” and “Lake Roth CNCL*”), or the
  // same name with other marks (“Town deferral*” and “Town deferral**”): no list of payroll words can say which of them gave money back (reader 17:
  // RFD, CNCL and a second star were added as more savings). Two names that are only alike in their answer (“Medical” and “Dental”) are not asked.
  const kin = list => list.some(a => list.some(b => a !== b && String(a.label) !== String(b.label) && (norm(a.label) === norm(b.label) || norm(b.label).startsWith(norm(a.label) + ' '))));
  // Repair 18, reader 18's #1 to #5: two Roth lines both with a minus (“Roth SIMPLE IRA” and “SIMPLE IRA Roth”) can be a deduction and a refund of
  // part of it; the Roth amount on the W-2 is their sum, so no wording rule can be trusted: each minus in a Roth answer with two lines or more is asked
  const ROTH = ['rk', 'rb', 'rg', 'rs', 'rany'];
  // Repair 21, reader 21's #22: two copies of one name both counted, neither with a minus (“Roth 401(k) 2923” and “Roth 401(k) 123”, the second a refund
  // whose credit column was lost in the copy), can be a deduction and money given back: each copy counted is asked, minus or not
  const twins = list => list.filter(e => e.twin && !e.dropped).length > 1;
  // Repair 22, reader 22's #1 and #2: two Roth lines of one answer under different names (“Roth 401(k) 1833” and “401(k) Roth 133”, “Roth 401(k) 2228”
  // and “Roth 401 k* 228”), neither with a minus, can be a deduction and a refund whose minus was lost: grouped by answer, not by name, each is asked
  // Repair 23, reader 23's #1 to #8: the same holds for every answer that has no answer of its own for money given back (an employer's HSA money,
  // a transit pass, a pension, tips, group-term life, savings whose plan isn't known): “Employer HSA 1200” and “Employer HSA* 175”, or “Transit Pass
  // -1320” and “Metro CXL -110”, can be a payment and a refund of part of it, so with two lines or more each is asked. An answer that has its own
  // answer for money given back (a 401(k), a health premium, an HSA from the pay) is left as before; so are after-tax payments, which change no box, and taxes
  // Lines added by hand are typed with their own sign, so only lines pasted from the stub count toward the two
  // Repair 25, reader 25's #7: after-tax payments, an HSA after tax and taxes have no answer of their own for money given back, so two lines
  // pasted with one of them are asked too when one names a refund or a reversal, or (after-tax and HSA after tax) when one name is the other's
  // name and more (“Union Dues” and “Union Dues Refund”, both answered after-tax): the second can be money given back that lost its minus
  const NOBACK = ['after', 'hsaafter', 'tax'], named = list => list.some(e => BACK.test(norm(e.label) + ' ' + norm(e.line?.title || ''))) || kin(list); // repair 26: taxes too (“Federal Income Tax” and “Federal Income Tax RFD”)
  // Repair 30, reader 30's #6: two lines of one plan filled in from the lists (“401(k) Pre-Tax 5200” and “Pre-Tax 401(k) 380”), neither with a minus,
  // can be a deduction and a refund whose minus was lost, and the person never saw either: each is asked. Health premiums (“Medical Pre-Tax” and
  // “Dental Pre-Tax”) are several plans under one answer and are not asked for this
  const ONEPLAN = ['k', 'b', 'g', 's', 'hsa', 'care'],
    plan = list => list.some(e => e.auto) && (ONEPLAN.includes(list[0].treat) && list.filter(e => !e.hand).length > 1 || list[0].treat === 'pre' && list.filter(e => !e.hand).some((e, i, l) => l.some((x, j) => j !== i && ben(x) === ben(e))));
  // repair 32, reader 32's #5: two health lines of one benefit (“Medical Pre-Tax” and “Pre-Tax Medical”) are one plan too
  // Repair 50, reader 46's P1 and P2: a parking and a transit line, or a plan and its catch-up, neither with a minus, a mark or a word for money given back, are two amounts, not one and its refund
  const PAIRS = { /* repair 51, reader 47's V28: whole names only, so “Roth 401(k) Catch-Up Cr” is asked */ ride: [/^(parking pre tax|pre tax parking)$/, /^(transit pre tax|pre tax transit)$/], ...Object.fromEntries([['k', 'rk', '401k', '401 k'], ['b', 'rb', '403b', '403 b'], ['g', 'rg', '457b', '457 b']].flatMap(([k, rk, p, q]) => [[k, [new RegExp(`^(${p} pre tax|pre tax ${p}|traditional ${p}|${p} traditional|${p} pretax|pretax ${p}|${p} ee pre tax|${p} pre tax ee)$`), new RegExp(`^${p} pre tax catch up$`)]], [rk, [new RegExp(`^(roth ${p}|${p} roth|roth ${q})$`), new RegExp(`^roth ${p} catch up$`)]]])) /* repair 52, reader 48's notes 1 and 3 */ }, twoKinds = list => PAIRS[list[0].treat] && list.length === 2 && list.every(e => e.signed.amount > 0 && !BACK.test(norm(e.label)) && !marked(e)) && PAIRS[list[0].treat].every(w => list.filter(e => w.test(norm(e.label))).length === 1);
  // Repair 52 (the seat's own check, w2-mutate-check.mjs): “Dental Correction (328.17)” and “Vision Adj (1,122.84)”, both answered as money payroll gave back and both
  // written with a minus, say the same thing twice, as one such line does: nothing is left to ask. One of them without a minus is still asked about
  const GAVE = ['kback', 'bback', 'gback', 'sback', 'prerefund', 'careback', 'hsarefund', 'afterback', 'hsaafterback', 'taxback'], given = list => GAVE.includes(list[0].treat) && list.every(e => e.signed.amount < 0);
  const asks = list => !twoKinds(list) && !given(list) && (twins(list) || plan(list) || list.filter(e => !e.hand).length > 1 && (!OWNBACK.includes(list[0].treat) || NOBACK.includes(list[0].treat) && named(list.filter(e => !e.hand))) || list.some(e => e.signed.amount < 0) && (list.some(e => e.signed.amount > 0) || list.length > 1 && (ROTH.includes(list[0].treat) || kin(list) || list.some(e => BACK.test(norm(e.label) + ' ' + norm(e.line?.title || ''))) || new Set(list.map(e => norm(e.line?.title || ''))).size > 1 || new Set(list.map(e => (String(e.label).match(MARK) || [''])[0])).size > 1)));
  // Repair 45, reader 42's B3 to B6, in place of repair 44's rule: an answer with no answer of its own for money given back can't say which way the money
  // went, so a line is asked whenever its sign doesn't fit. A deduction with a minus fits when every other deduction (or, with none, every tax) has
  // one, and a deduction without one fits unless most of the other deductions (or, with none, most taxes) have one; with neither, only an amount without a minus fits. Any other line fits without a minus. A line that names a refund never fits, and
  // neither does a line added by hand with a minus.
  const own = entries.filter(e => !e.hand && !e.dropped && e.payer === 'you' && e.signed?.amount), cuts = own.filter(e => CUT(e.treat)),
    // repair 60, the seat's own check: “(2,154.06-)” beside “(166.01)”: once the person says a line was money given back, that answer stays, also when the other
    // answers show that a minus means money taken out. The question went away with its answer, and the money given back counted as money taken out
    alone = list => list.some(e => { const neg = e.signed.amount < 0; if (CUT(e.treat) && !GAVE.includes(e.treat) && signAns.get(lineKey(e)) === 'back') return true; if (e.hand) return neg && !['payback', 'paybackin'].includes(e.treat) && (TREAT[e.treat]?.cash !== 1 || e.treat === 'repaid'); /* repair 47, reader 43's B5; repair 49, reader 45's B5: whatever the answer is, except one that already says the money was given or taken back */ if (OWNBACK.includes(list[0].treat)) return false; if (e.line?.dash && !(fitsNet[0] === true && TREAT[e.treat]?.cash === -1 && signAns.get(lineKey(e)) !== 'back')) return true; // repair 51
      if (BACK.test(norm(e.label)) && (neg || !['repaid', 'untaxed', 'payout'].includes(e.treat))) return true; if (!CUT(e.treat) || e.payer !== 'you') return neg; if (both || paired || bare) { const said = cuts.filter(x => !list.includes(x)).map(x => { const a = signAns.get(lineKey(x)); return a === 'back' ? -sg(x) : a === 'add' || !a && OWNBACK.includes(x.treat) && treat.get(x.key) ? sg(x) : 0 }).concat(own.filter(x => GAVE.includes(x.treat) && treat.get(x.key)).map(x => -sg(x)) /* repair 54, reader 50's B3: money the person says came back shows the sign too, the other way round */).filter(Boolean); if (signAns.get(lineKey(e)) || !said.length || said.some(x => x !== sg(e))) unsure.add(list) } // repair 53, reader 49's B1: nothing shows how this stub writes a deduction, unless the person's answers for other lines all say that this sign is money taken out: 
     
      const more = cuts.filter(x => !list.includes(x)), show = more.length ? more : own.filter(x => x.treat === 'tax'); if (neg) return !show.length || show.some(x => x.signed.amount > 0) || fitsNet[0] !== true && own.some(x => !list.includes(x) && dedK(x.treat) && unlike(e, x)) /* repair 59, reader 53's B6: written with another minus than a deduction or a tax */ || show.some(x => twice2(e, x)) /* repair 55, reader 51's B3: the taxes too, when there is no other deduction */ || (fitsNet[0] !== true || list.some(y => signAns.get(lineKey(y)) === 'back')) /* repair 56, reader 52's note 2: the year's net pay settles it, but an answer already given stays */ && own.some(x => !list.includes(x) && (GAVE.includes(x.treat) || dedK(x.treat) && signAns.get(lineKey(x)) === 'back') && x.signed.amount < 0) /* repair 55, reader 51's B4: “Medical Adj -420.00” was given back, so on this stub a minus doesn't say that “Parking Pre-Tax -320.00” was taken out */ /* repair 53, the seat's own check: “401(k) - 2,927.63” beside “401(k) Roth - $-46.47”: the second one has a minus of its own after the dash, so the dash can be an empty column, and only the second can be money given back */; const minus = show.filter(x => x.signed.amount < 0).length; return minus > show.length - minus /* repair 47: the other deductions, and the taxes only when there are none */ });
  const unsure = new Set(), signs = [], mkSign = (k, list) => {
    const key = 'sign|' + k + '|' + list.map(e => e.hand ? 'hand:' + norm(e.label) + ':' + e.signed.amount : e.key).join('+'), ways = new Set(list.map(e => e.way)), said = ways.size === 1 && !ways.has(undefined) ? [...ways][0] : null; let mine = signAns.get(key);
    const sum = list.reduce((t, e) => t + e.signed.amount, 0), off = list.filter(e => e.signed.amount < 0), on = list.filter(e => e.signed.amount > 0);
    // repair 14: each line with a minus is answered by itself, under its own key, for any count of lines; the answers stay when the list changes
    // repair 19, reader 19's #6: when some lines have a minus and some don't (“Roth 401(k) -3108” and “Roth 401(k) 118”) and the person says a line
    // with a minus was taken out of the pay, this stub writes deductions with a minus, so a line without one can be money given back: once every line
    // with a minus is answered, the lines without one are asked next, after them. When every minus was money given back, the others were taken out, as before
    // repair 20, reader 20's #3: a line without a minus can be money given back even when every line with one was given back too (“Roth 401(k) -117”
    // given back and “Roth 401(k) 93” a refund printed without its minus): once every line with a minus is answered, every line without one is asked
    const offAns = off.map(e => signAns.get(lineKey(e))), ask = on.length && offAns.every(v => v === 'back' || v === 'add') ? [...off, ...on] : off;
    const each = ask.map(e => signAns.get(lineKey(e))), whole = !mine && each.every(v => v === 'back' || v === 'add') ? each : null, picked = whole && whole.map((v, i) => v === 'back' ? i : -1).filter(i => i >= 0);
    // answers given line by line count by place in `ask`; an answer given for the whole list (“back:1”) counts by place among the lines with a minus, as before
    const among = whole ? ask : off; if (whole) mine = picked.length === ask.length && ask === off ? 'net' : !picked.length ? 'add' : 'back:' + picked.join(',');
    const part = /^back:\d+(,\d+)*$/.test(mine || '') ? mine.slice(5).split(',').map(Number) : null, okPart = !!part && part.every(i => i < among.length) && new Set(part).size === part.length && (part.length < among.length || !!(whole && ask !== off));
    const s = { key, list, off, on, ask, treat: list[0].treat, payer: list[0].payer, net: Math.abs(sum), add: list.reduce((t, e) => t + e.amount, 0), answer: said || (mine === 'net' || mine === 'add' || okPart ? mine : null), byDup: !!said, each: ask.map(lineKey), picks: ask.map((e, i) => each[i] === 'back' || each[i] === 'add' ? each[i] : null) }; // repair 21: each line shows its own answer as soon as it is given (its menu went back to “Choose…” until every line was answered)
    signs.push(s); if (s.answer === 'net' && !on.length) { for (const e of list) e.flip = 'back' } else if (s.answer === 'net') { const f = Math.sign(sum) || 1; for (const e of list) e.flip = f }
    else if (s.answer === 'add') { for (const e of list) e.flip = 'size' } /* repair 48, reader 44's B1: a line added by hand with a minus too */
    else if (okPart && !said) { for (const e of list) e.flip = 'size'; for (const i of part) among[i].flip = 'back' }
  };
  for (const [k, list] of by) if (asks(list) || alone(list)) { mkSign(k, list); unsure.delete(list) }
  // Repair 53: two lines of one plan with different signs are asked first; their answer nearly always settles the others, which are asked only when it doesn't
  if (!signs.some(s => !s.answer && s.list.some(pair))) for (const [k, list] of by) if (unsure.has(list)) mkSign(k, list);
  o.orders = order && !order.answer ? [order] : []; // repair 67
  o.signs = o.orders.length || o.rows.length || o.groups.length || o.dups.length ? [] : signs.filter(s => s.answer === null);
  // Repair 28, reader 28's #3: the repair 27 rule that asked lines when the take-home gap matched their amounts is gone: it decided from amounts.
  // Money given back is now a choice of its own for taxes, after-tax payments and an HSA after tax.
  return { lines /* repair 52, reader 48's B1: the page draws these, so a line read again after an answer keeps its menu */, entries, groups: all, dups, signs, order, open: o };
}

/** What the answers add up to. Returns { gross, added, clash, lines, tipLines, alloc, net, netSkip }: gross is null when no line is gross pay and no line is
 * pay; clash lists the lines when more than one is gross pay. lines: [{ name, amount, now, treat }], every counted line that isn’t gross pay, net pay or tax.
 * net: { have, want, off, one, sums }: one says the net pay is this check’s, sums lists the sets of deductions that add up to a gap. netSkip lists the
 * lines that show no amount for this check, when that is why this check’s net pay wasn’t compared. */
// Which way a line's money went (repair 11). A stub writes taxes and deductions with or without a minus, and writes some pay lines with one too
// (“Imputed Income -556.89” under “Deductions”), so every line counts by its size. Pay taken back is an answer the person gives (“payback”):
// a pay line written with a minus is never filled in by itself. Copies of one name with one answer, written both ways, are read by their signs:
// 2,640.00 and -140.00 for “Roth 401(k)” come to 2,500.00. A line added by hand keeps the sign typed.
const EARN = ['gross', 'pay', 'payback', 'paybackin', 'payout', 'untaxed', 'repaid', 'tips', 'tipsout', 'alloc'];
const NOSIGN = ['gross', 'pay', 'payback', 'paybackin', 'net', 'netnow', 'skip', 'head', 'alloc', 'dist']; // pay written with a minus is asked line by line (payback)
function direct(live) {
  const sg = (e, k = 'amount') => e.signed ? e.signed[k] : e[k];
  // flip: the person said the amounts written with a minus take money back from the others (build(), repair 12)
  const f = e => e.flip === 'back' ? x => -Math.abs(x) : e.flip === 'size' ? x => Math.abs(x) : e.flip ? x => e.flip * x : e.treat === 'payback' || e.treat === 'paybackin' ? x => -Math.abs(x) : e.hand && EARN.includes(e.treat) ? x => x : x => Math.abs(x);
  return live.map(e => { const g = f(e), v = k => { const x = sg(e, k); return x === null || x === undefined ? x : g(x) }, c = { ...e, amount: v('amount') }; if ('now' in e) c.now = v('now'); return c });
}
export function ledger(entries) {
  // a line whose one number isn’t a year-to-date amount is kept out of the sums: the boxes it goes into are named in `blocked` and not checked.
  // A net pay line is exempt: the person said whether its amount is this check’s or the year’s.
  const kept = entries.filter(e => !e.dropped && e.treat && e.amount !== null), yearG = kept.some(e => e.treat === 'gross' && !e.nowOnly), year0 = e => e.amount === 0 && kept.some(x => x !== e && !x.nowOnly && x.payer === e.payer && x.treat === e.treat && norm(x.label) === norm(e.label)), /* repair 43, reader 40's B7: “401(k) Pre-Tax 0.00” for this check beside its own year-to-date line holds nothing back */ blocked = kept.filter(e => e.nowOnly && !year0(e) && !['net', 'netnow', 'skip', 'head'].includes(e.treat) && !(yearG && ['pay', 'paybackin'].includes(e.treat))); // repair 25, reader 25's note 3: a pay line for this check only is part of a year-to-date gross pay line beside it, so it holds no box
  const live = direct(kept.filter(e => !blocked.includes(e) && !(e.nowOnly && year0(e)))), of = t => live.filter(e => e.treat === t), name = e => e.payer === 'er' ? `${e.shown} (employer)` : e.shown;
  // repair 23, reader 23's #6: pay taken back is pay not yet taken off the gross pay line (its answer says so): beside one gross pay line, the two are
  // added up like pay lines (“Gross Pay 59400” and “Bonus Recovery -600” come to 58,800.00); pay lines beside the gross pay line are part of it, as before
  // pay taken back that the gross pay line already leaves out (“paybackin”) changes nothing beside it, and comes off the pay lines when there is none
  const g0 = of('gross'), pb = [...of('payback'), ...(g0.length ? [] : of('paybackin'))], mix = g0.length === 1 && pb.length > 0, g = mix ? [] : g0, pay = mix ? [...g0, ...pb] : [...of('pay'), ...pb], sum = a => a.reduce((s, e) => s + e.amount, 0);
  const lines = live.filter(e => !['gross', 'pay', 'payback', 'paybackin', 'tax', 'net', 'netnow', 'skip', 'head', 'alloc'].includes(e.treat)).map(e => ({ name: name(e), amount: e.amount, now: 'now' in e ? e.now : null, treat: e.treat, split: e.split, whole: e.whole, dash: !!e.noNow }));
  const out = { gross: g.length === 1 ? g[0].amount : !g.length && pay.length ? sum(pay) : null, added: !g.length && pay.length > 0, mix, pay: !g.length ? pay.map(e => ({ name: name(e), amount: e.amount })) : [], clash: g0.length > 1 ? g0 : null, lines, tipLines: lines.filter(l => TREAT[l.treat].tip), alloc: of('alloc'), net: null, netHeld: [], netSkip: null, netSplit: null, blocked: blocked.map(e => ({ name: e.payer === 'er' ? `${e.shown} (employer)` : e.shown, treat: e.treat })) };
  // Does it agree with the net pay on the same stub? Only when the stub gives gross pay, a tax and one net pay, and no answer leaves the cash open.
  // The person says whether the net pay is this check’s or the year’s. This check’s net pay is compared with this check’s amounts and with nothing
  // else: when a line that counts shows no amount for this check, nothing is compared and the page names the line.
  const taxes = of('tax'), nets = [...of('net'), ...of('netnow')];
  // With no gross pay line, the pay lines added up stand for it (repair 13: “Regular”, “Bonus”, a tax and a net pay were never compared).
  const nowOf = a => a.every(e => 'now' in e && e.now !== null && e.now !== undefined) ? sum(a.map(e => ({ amount: e.now }))) : null;
  const G = g.length === 1 ? g[0] : !g.length && pay.length ? { shown: 'your pay lines', amount: sum(pay), now: nowOf(pay), dashes: pay.filter(e => e.noNow), split: pay.some(e => e.split), whole: pay.every(e => e.whole) } : null;
  // When the net pay line shows both this check’s and the year’s amount (the person said which number is which), both are compared, and a gap in
  // either is reported, this check’s first: a stub whose year adds up can still have a check that doesn’t.
  // repair 26, reader 26's note 5: the page's first paragraph no longer explains this, so the page names the lines that stop the check where it happens
  if (G && taxes.length && nets.length === 1 && !lines.every(l => TREAT[l.treat].cash !== null)) out.netCash = [...new Set(lines.filter(l => TREAT[l.treat].cash === null).map(l => l.name))];
  // repair 47, reader 43's note 2: a net pay line that isn't compared is never passed over without a word
  if (G && nets.length > 1) out.netWhy = 'many'; else if (G && nets.length === 1 && !taxes.length && !blocked.some(e => e.treat === 'tax')) out.netWhy = 'tax';
  if (G && nets.length === 1 && (taxes.length || blocked.some(e => e.treat === 'tax'))) out.netHeld = [...new Set(blocked.filter(e => e.treat === 'tax' || TREAT[e.treat].cash).map(e => e.payer === 'er' ? `${e.shown} (employer)` : e.shown))]; // repair 45, reader 42's N2: named on the page
  if (G && taxes.length && nets.length === 1 && lines.every(l => TREAT[l.treat].cash !== null) && !blocked.some(e => e.treat === 'tax' || TREAT[e.treat].cash)) {
    const said = nets[0].treat === 'netnow' || !!nets[0].cols && !!nets[0].nowOnly, both = !nets[0].nowOnly /* repair 59, reader 53's B2 */ && 'now' in nets[0] && nets[0].now !== null && nets[0].now !== undefined; // both columns: both compared, also when they are equal (repair 11)
    for (const one of both ? [true, false] : [said]) {
    const v = e => !one ? e.amount : 'now' in e ? e.now : null, cuts = lines.filter(l => TREAT[l.treat].cash);
    const amt = l => one ? l.now : l.amount, want = one && 'now' in nets[0] ? nets[0].now : nets[0].amount, bare = [...[G, ...taxes].filter(e => v(e) === null).map(e => e.shown), ...cuts.filter(l => amt(l) === null).map(l => l.name)];
    const split = one ? [...[G, ...taxes, nets[0]].filter(e => e.split).map(e => e.shown), ...cuts.filter(l => l.split).map(l => l.name)] : []; // repair 12
    if (want === null || bare.length) { if (one === said) out.netSkip = bare }
    else if (split.length) out.netSplit = split
    else {
      // amounts written without cents could each be rounded; an amount written with cents, even .00, is exact (repair 12)
      const all = [v(G), ...taxes.map(v), want, ...cuts.map(amt)], near = [G, ...taxes, nets[0], ...cuts].every(e => e.whole) ? 50 * all.length : 2;
      const have = v(G) - taxes.reduce((s, e) => s + v(e), 0) + cuts.reduce((s, l) => s + TREAT[l.treat].cash * amt(l), 0), off = have - want, sums = [];
      // deductions that add up to the gap exactly: counted, but perhaps not taken out of this pay
      if (off < -near) { const from = cuts.filter(l => TREAT[l.treat].cash < 0 && amt(l) > 0).slice(0, 14);
        const go = (i, rest, got) => { if (got.length && Math.abs(rest) <= near) { sums.push(got); return } if (i === from.length || got.length === 4 || sums.length > 1) return; for (let k = i; k < from.length; k++) go(k + 1, rest - amt(from[k]), [...got, from[k]]) }; go(0, -off, []) }
      // Repair 55, reader 51's B6 (in place of repair 54's rule for pay lines): a dash for this check can stand for $0.00 or for an amount the stub leaves out.
      // When an amount behind a dash could close the gap (more pay when the net pay is higher, one more tax or deduction when it is lower), the gap says nothing
      if (one && Math.abs(off) > near) { const could = (c, a) => c * Math.sign(a) * off < 0, hides = [...(G.dashes || []).filter(e => could(1, e.amount)).map(name), ...taxes.filter(e => e.noNow && could(-1, e.amount)).map(e => e.shown), ...cuts.filter(l => l.dash && could(TREAT[l.treat].cash, l.amount)).map(l => l.name)];
        if (hides.length) { if (one === said) out.netSkip = hides; continue } }
      const got = { have, want, off: Math.abs(off) <= near ? 0 : off, one, sums, near };
      if (!out.net || (!out.net.off && got.off)) out.net = got;
      else if (got.have === got.want && out.net.have === out.net.want) out.net.both = true; else if (got.off && out.net.off) out.net.also = got; // both periods off: the second gap is reported beside the first
    }
    }
    if (out.net) out.netSkip = null;
  }
  return out;
}

// ---- What each box of the W-2 should show, from the counted lines alone. Nothing typed on the W-2 changes these amounts.
// Box 12 codes this page can work out from a stub. Any other code is named as not checked.
export const CHECKED = ['D', 'E', 'G', 'S', 'DEGS', 'AABBEE', 'AA', 'BB', 'EE', 'W', 'C'];
// A box is a list of parts, each { name, amount, sign }. When the parts come to less than $0, the largest parts taken away aren’t counted and are listed in `unread`.
const ROTHS = ['rk', 'rb', 'rg', 'rs', 'rany']; // repair 42, reader 39's B7: whether money is Roth is what the person answered, not a word in the line's name (“Pre-Tax (Non-Roth) 401(k)”)
function total(parts) {
  let sum = parts.reduce((s, p) => s + p.sign * p.amount, 0); const unread = [];
  for (const p of parts.filter(p => p.sign < 0).sort((a, b) => b.amount - a.amount)) { if (sum >= 0) break; sum += p.amount; p.unread = true; unread.push(p) }
  return { amount: sum, unread };
}
// Repair 44, reader 41's B5 to B8: a stub that gives back more tips than it reports, or more plan money than it shows going in, took back money of an
// earlier year, and no line says how much. Repairs 34 to 43 worked out a least and a most for such a box, and each new mix of lines broke one of them.
// The page now says that it can't check the boxes that money goes into, and why: stuck lists them, { ids, why: 'tips' | 'plan' | 'hsa' | 'life' }.
// Repair 47: repair 45's least and most for group life insurance and for a named plan beside such lines broke the same way, and are gone too.
// The kinds of money that can be given back, each with its own answers for money given back (repair 48). Tips have their own rule in forYear().
// A deduction given back is pay again in the year it is paid, so it always counts in the wages: codes: true holds only the box 12 code.
const KIN = [{ of: ['gv'], why: 'plan' }, { of: ['hsaertax'], why: 'hsa' }, { of: ['life'], why: 'life' }, { of: ['lifein'], why: 'life' } /* repair 50, reader 46's U24: each by itself, one is outside the gross pay and one in it */, { of: ['payout'], why: 'more' }, { of: ['untaxed'], why: 'more' },
  { of: ['k', 'kback'], why: 'plan', codes: true }, { of: ['sk'], why: 'plan', codes: true } /* repair 52, reader 48's B6: a SIMPLE 401(k) is another plan under the same code */,
  { of: ['g', 'gback'], why: 'plan', codes: true }, { of: ['s', 'sback'], why: 'plan', codes: true }, { of: ['rs'], why: 'plan', codes: true }, { of: ['hsa', 'hsarefund'], why: 'hsa', codes: true }, { of: ['hsaer'], why: 'hsa', codes: true }];
// The boxes for one tax year
function forYear(s, year) {
  const cap = CAPS[2026 - year], most = CARE(year), every = s.lines, lines = every.filter(l => l.amount); // every: with the lines of 0.00, which prove a box 12 code or the tips are zero
  // With no gross pay line, each pay line is its own part, so the reader sees which lines made the wages (repair 14: “Your pay lines, added up”
  // hid 85.50 hours of overtime counted as dollars).
  const start = { name: s.added ? 'Your pay lines, added up' : 'Gross pay', amount: Math.abs(s.gross), sign: s.gross < 0 ? -1 : 1, ...(s.gross < 0 ? { pay: true } : {}) }, starts = s.added && s.pay?.length ? s.pay.map(p => ({ name: p.name, amount: Math.abs(p.amount), sign: p.amount < 0 ? -1 : 1, ...(p.amount < 0 ? { pay: true } : {}) })) : [start], one = [...starts], five = [...starts], part = (l, sign = 1) => ({ roth: ROTHS.includes(l.treat), ...(l.name === 'Amount with no name' ? { marked: l.treat } : {}) /* repair 64: the note to payroll says what the person says it is */, ...(l.amount < 0 ? { name: l.name, amount: -l.amount, sign: -sign } : { name: l.name, amount: l.amount, sign }), ...(TREAT[l.treat]?.back || l.amount < 0 && TREAT[l.treat]?.cash < 0 ? { back: true } : l.amount < 0 ? { corr: true } : {}) }); /* repair 34, reader 34's #6: a minus on a line that never came out of the pay (“Employer HSA -540.00”) is a correction */ /* repair 33, reader 33's #6: a deduction answered “payroll gave back” is money given back too */ // repair 29, reader 29's note 1: money given back is named so on the page // a reversal works the other way
  for (const l of lines) { const m = TREAT[l.treat].m || [0, 0]; if (m[0]) one.push(part(l, m[0])); if (m[1]) five.push(part(l, m[1])) }
  // dependent care money over the year’s limit is taxed in boxes 1, 3 and 5
  const paid = lines.filter(l => TREAT[l.treat].care).reduce((t, l) => t + (TREAT[l.treat].back ? -l.amount : l.amount), 0); // repair 21: money given back comes off what was set aside
  if (paid > most) { const p = { name: `Dependent care above the ${year} limit of ${usd(most)}`, amount: paid - most, sign: 1 }; one.push(p); five.push({ ...p }) }
  const out = [], stuck = [], put = (id, label, parts, codes) => { const t = total(parts); out.push({ id, label, codes, parts, ...t }); return t.amount };
  put('1', 'box 1', one);
  const a5 = put('5', 'box 5', five);
  // Box 3 is box 5 without the tips, and box 7 is the tips. Over the year’s limit, boxes 3 and 7 together come to the limit, but the stub can’t show
  // whether the wages or the tips reached it first: each box then has a least and a most amount, and only the total is one amount.
  // A tips line of 0.00 proves box 7 is zero.
  const tips = every.filter(l => TREAT[l.treat].tip), tip$ = tips.reduce((t, l) => t + l.amount, 0), three = five.map(p => ({ ...p, unread: false })), seven = tips.map(l => part(l));
  // Repair 38, reader 37's #2: box 7 is never above box 5 (the tips are part of the wages): tips above the wages left after pre-tax benefits are
  // shown as one line that brings box 7 back to box 5.
  const raw7 = seven.reduce((t, p) => t + p.sign * p.amount, 0); if (tips.length && raw7 > a5) seven.push({ name: 'Tips above your box 5 wages', amount: raw7 - a5, sign: -1 });
  const over = { name: `Over the ${year} Social Security limit of ${usd(cap)}`, amount: a5 - cap, sign: -1 };
  const a7 = tips.length ? Math.min(raw7, a5) : 0;
  if (raw7 < 0) { // more tips given back than reported: only boxes 3 and 7 together are one amount, and not even they when those tips are outside the gross pay
    const outside = tips.some(l => l.treat === 'tipsout' && l.amount < 0); stuck.push({ ids: ['3', '7', ...(outside ? ['1', '5', '37'] : [])], why: 'tips' });
    if (!outside) put('37', 'boxes 3 and 7 together', a5 > cap ? [...three, over] : three);
    out.push({ id: '3', label: 'box 3', parts: [], amount: 0, unread: [] }, { id: '7', label: 'box 7', parts: seven, amount: 0, unread: [] });
  } else if (a7 > 0 && a5 > cap && a7 >= a5) { three.push({ name: 'Tips included in box 7', amount: a7, sign: -1 }); put('3', 'box 3', three); put('7', 'box 7', [...seven, over]) // repair 38: every wage of box 5 is tips, so box 3 is $0.00 and box 7 is the limit
  } else if (a7 > 0 && a5 > cap) {
    put('37', 'boxes 3 and 7 together', [...three, over]);
    const wages = a5 - a7, range = (id, label, low, high, parts) => out.push({ id, label, parts, amount: high, low, high, range: low !== high, why: 'first', unread: [] });
    range('3', 'box 3', Math.max(0, cap - a7), Math.min(wages, cap), []);
    range('7', 'box 7', Math.max(0, cap - wages), Math.min(a7, cap), seven);
  } else { if (a7 > 0) three.push({ name: 'Tips included in box 7', amount: a7, sign: -1 }); /* repair 35, reader 35's #1: what box 7 counts, never below $0.00 */ if (a5 > cap) three.push(over); put('3', 'box 3', three); if (tips.length) put('7', 'box 7', seven) }
  // box 12: pre-tax savings by plan (D, E, G, S), Roth savings by plan (AA, BB, EE), HSA (W), group life over $50,000 (C)
  // A line whose plan isn’t named could belong to any code of its group, so the group is one row. Each code that is named still gets its own row,
  // which has a least amount (its own lines) and a most amount (its own lines and every line with no plan named).
  const single = (c, mine) => { const parts = mine.map(l => part(l, TREAT[l.treat].back ? -1 : 1)); if (parts.reduce((t, p) => t + p.sign * p.amount, 0) >= 0) return put(c, `box 12 code ${c}`, parts, [c]); stuck.push({ ids: [c], why: { W: 'hsa', C: 'life' }[c] || 'plan' }); out.push({ id: c, label: `box 12 code ${c}`, codes: [c], parts, amount: 0, unread: [] }) };
  // A line of 0.00 with no plan named adds to no code: the group is one row only when such a line has an amount, or when no line names a plan at all.
  const code = l => TREAT[l.treat].c, signed = l => part(l, TREAT[l.treat].back ? -1 : 1), group = all => { const key = all.join(''), list = every.filter(l => all.includes(code(l)) || code(l) === key), loose = list.filter(l => code(l) === key), room = loose.reduce((t, l) => t + l.amount, 0), any = list.some(l => code(l) !== key);
    // repair 24, reader 24's #2: what those lines add (pos) and what they give back (neg) are kept apart: each can belong to a different code, so a
    // code is anything from its own lines less all that was given back (never below $0.00) up to its own lines and all that was added
    const pos = loose.reduce((t, l) => t + Math.max(l.amount, 0), 0), neg = loose.reduce((t, l) => t + Math.min(l.amount, 0), 0), wide = pos > 0 || neg < 0;
    // repair 44: a code whose own lines give back more than they put in, or a group that does so with its lines with no plan named: not checked
    const net = c => list.filter(l => code(l) === c).map(signed).reduce((u, p) => u + p.sign * p.amount, 0), whole = `box 12, codes ${all.slice(0, -1).join(', ')} and ${all.at(-1)} together`;
    if (wide && (pos + neg < 0 /* repair 51, reader 47's V27: the lines with no plan named give back more than they put in */ || all.some(c => net(c) < 0) || all.reduce((t, c) => t + net(c), pos + neg) < 0)) { stuck.push({ ids: [...all, key], why: 'plan' }); out.push({ id: key, label: whole, codes: all, parts: list.filter(l => l.amount).map(signed), amount: 0, unread: [] }); return }
    if (wide || loose.length && !any) { put(key, whole, list.filter(l => l.amount || !wide).map(signed), all); if (wide) Object.assign(out.at(-1), { room, pos, neg, loose: loose.filter(l => l.amount).map(l => l.amount) }) }
    for (const c of all) { const mine = list.filter(l => code(l) === c); if (!mine.length) continue; if (!wide) { single(c, mine); continue }
      const parts = mine.map(signed), raw = parts.filter(p => !p.unread).reduce((t, p) => t + p.sign * p.amount, 0); out.push({ id: c, label: `box 12 code ${c}`, codes: [c], parts, amount: raw, unread: parts.filter(p => p.unread), least: true, room, pos, neg, raw }) } }; // repair 33, reader 33's #5: raw, its own lines added with their signs, below $0.00 when they give back more than they take out: the lines with no plan named can make that up
  group(['D', 'E', 'G', 'S']); group(['AA', 'BB', 'EE']);
  for (const c of ['W', 'C']) { const mine = every.filter(l => code(l) === c); if (mine.length) single(c, mine) }
  // Repair 48, in place of repair 47's rule for group life insurance alone (reader 43's B1 to B3, reader 44's B5 and B6): when lines of one kind give back
  // more than they put in, the rest is money of an earlier year, and the stub doesn't show which year's wages it goes on. Every wage box that kind of
  // money goes into can't be checked. Box 3 can, and so can boxes 3 and 7 together, when the wages reach the Social Security limit either way.
  const netC = a => a.map(signed).reduce((t, p) => t + p.sign * p.amount, 0), tipped = tips.some(l => l.amount), mineOf = k => lines.filter(l => k.of.includes(l.treat)), short = KIN.filter(k => netC(mineOf(k)) < 0);
  // Repair 49, reader 45's B2: the least box 5 can be: all the money taken back, of every such kind, put on an earlier year's wages, not only what is
  // left of it after this year's (“Per Diem 2,000.00” and “-2,500.00”: the whole 2,500.00 can be an earlier year's)
  const back = a => netC(a.filter(l => netC([l]) < 0)), low = short.filter(k => !k.codes).reduce((t, k) => { const m = TREAT[k.of[0]].m?.[1] || 0; return t + Math.min(0, -m * back(mineOf(k))) + (k.why === 'life' ? back(mineOf(k).filter(l => !TREAT[l.treat].m)) : 0) }, a5);
  for (const { of, why, codes } of short) { const mine = mineOf({ of });
    const ids = new Set(mine.flatMap(l => [...feeds(l.treat)]).filter(id => !codes || !['1', '3', '5', '7', '37'].includes(id))); if (why === 'life') ['1', '3', '5', '7', '37'].forEach(id => ids.add(id)); // the part already in gross pay too: the gross pay may be lower by it
    // Repair 49, reader 45's B1: a line with no plan named can belong to any code of its group, so when one code can't be checked none of the group can
    for (const all of [['D', 'E', 'G', 'S'], ['AA', 'BB', 'EE']]) if (all.some(c => ids.has(c)) && out.some(b => b.id === all.join('') && b.loose)) [...all, all.join('')].forEach(c => ids.add(c));
    for (const g of ['DEGS', 'AABBEE']) if (!out.some(b => b.id === g)) ids.delete(g); // no such row on this result
    if (low >= cap) { ids.delete('37'); if (!tipped) { ids.delete('3'); ids.delete('7') } }
    for (const k of stuck) k.ids.forEach(id => ids.delete(id)); if (ids.size) stuck.push({ ids: [...ids], why }) }
  return { year, cap, boxes: out, stuck };
}
/** s: { gross, added, lines: [{ name, amount, treat }], year }. Returns { year, cap, boxes, pending }: one entry per box,
 * { id, label, codes, amount, parts, unread } and, for a box the stub shows only a least and a most for, { low, high, range }.
 * With no year chosen, no box that depends on the year is worked out at all: boxes 3 and 7 always (the Social Security limit), and boxes 1 and 5
 * when there is dependent care money (its limit). Box 5 has no limit of its own, so without dependent care it is worked out. Labels are in `pending`. */
// The boxes a line goes into, by its answer: a line kept out of the sums leaves each of them unchecked (repair 11).
const GROUP = { D: 'DEGS', E: 'DEGS', G: 'DEGS', S: 'DEGS', AA: 'AABBEE', BB: 'AABBEE', EE: 'AABBEE' };
export function feeds(treat) {
  const t = TREAT[treat], out = new Set(); if (!t) return out;
  if (treat === 'gross' || treat === 'pay' || treat === 'payback' || treat === 'paybackin') ['1', '3', '5', '7', '37'].forEach(x => out.add(x));
  if (t.m?.[0]) out.add('1'); if (t.m?.[1] || t.care) ['3', '5', '37'].forEach(x => out.add(x)); if (t.care) out.add('1'); if (t.tip) ['3', '7', '37'].forEach(x => out.add(x));
  if (out.has('3') || out.has('5')) out.add('7'); // repair 24, reader 24's #5: over the Social Security limit, what changes box 3 can change box 7
  if (t.c) { const cs = t.c === 'DEGS' ? ['D', 'E', 'G', 'S'] : t.c === 'AABBEE' ? ['AA', 'BB', 'EE'] : [t.c]; for (const c of cs) { out.add(c); if (GROUP[c]) out.add(GROUP[c]) } if (cs.length > 1) out.add(t.c) }
  return out;
}
export function expected(s) {
  const stop = new Set((s.blocked || []).flatMap(b => [...feeds(b.treat)])), mark = e => { for (const k of e.stuck) for (const id of k.ids) stop.add(id); return { ...e, blocked: [...stop], boxes: e.boxes.map(b => stop.has(b.id) ? { ...b, blocked: true } : b) } };
  if (YEARS.includes(s.year)) return mark({ ...forYear(s, s.year), pending: [] });
  return mark(expectedNoYear(s));
}
function expectedNoYear(s) {
  const care = s.lines.some(l => TREAT[l.treat].care && l.amount), gone = ['3', '7', '37', ...(care ? ['1', '5'] : [])], f = forYear(s, 2026);
  return { year: null, cap: null, stuck: f.stuck, boxes: f.boxes.filter(b => !gone.includes(b.id)), pending: [...(care ? ['box 1'] : []), 'box 3', ...(care ? ['box 5'] : []), 'box 7'] };
}

// Typed without cents, an amount is compared with the stub’s amount rounded to the dollar. Typed with cents, it has to match to the cent.
const near = (whole, amount) => whole ? Math.floor((amount + 50) / 100) * 100 : amount; // 50 cents and more go up, as on a W-2
const FIELDS = { 1: ['one'], 3: ['three'], 5: ['five'], 7: ['tips'], 37: ['three', 'tips'] };
const SUMS = { 37: ['3', '7'], DEGS: ['D', 'E', 'G', 'S'], AABBEE: ['AA', 'BB', 'EE'] }; // a row that is the sum of other rows
/** w: { one, three, five, tips, codes, whole } with null where a box was not typed (a typed 0 is 0). whole lists the boxes and codes typed without cents
 * ('one', 'three', 'five', 'tips', 'D', …); without it, an amount that ends in .00 counts as typed without cents.
 * Adds to each box: typed; basis, the stub’s amount as it was compared (rounded to the dollar for an amount typed without cents); diff, typed less
 * basis, so the difference shown is always the difference of the two numbers compared; off, the box differs; rounded, the basis isn’t the stub’s amount
 * to the cent. For a box with a least and a most amount, low and high are the two amounts compared and diff is how far the W-2 is outside them.
 * A code left out while other codes are typed is compared as $0.00, to the cent (assumed).
 * echo: a sum that differs only by what its own parts differ by. The parts are asked about, the sum is not asked about again. */
const spread = r => r.pos > 0 || r.neg < 0; // a row beside lines with no plan named (repair 24)
export function compare(e, w) {
  const codes = w.codes || {}, below = w.below || [], any = Object.keys(codes).length > 0 || below.length > 0, rows = e.boxes.map(b => ({ ...b })), has = c => Object.prototype.hasOwnProperty.call(codes, c), blank = v => v === null || v === undefined;
  const isWhole = k => w.whole ? w.whole.includes(k) : (has(k) ? codes[k] : w[k]) % 100 === 0;
  for (const [all] of [[['D', 'E', 'G', 'S']], [['AA', 'BB', 'EE']], [['W']], [['C']]]) { const whole = rows.find(r => r.codes?.length > 1 && r.codes[0] === all[0]);
    for (const c of all) if (has(c) && !rows.some(r => r.id === c)) { if (!whole) rows.push({ id: c, label: `box 12 code ${c}`, codes: [c], amount: 0, parts: [], unread: [] });
      else if (spread(whole)) rows.push({ id: c, label: `box 12 code ${c}`, codes: [c], amount: 0, parts: [], unread: [], least: true, room: whole.room, pos: whole.pos, neg: whole.neg }) } } // a code with no line of its own can be at most the lines with no plan named
  // Repair 27, reader 27's #6: box 12 typed, and a code left out of it that a line with no year-to-date amount goes into (“Roth 401(k) 150” under
  // “Current”): that code is $0 on the W-2 as typed, and nothing on the stub can check it, so it is named as not checked, never left out in silence
  // Repair 54, reader 50's Y21: with box 12 left empty too, the table shows the code as one I can't work out
  for (const c of ['D', 'E', 'G', 'S', 'AA', 'BB', 'EE', 'W', 'C']) if (!has(c) && e.blocked?.includes(c) && !rows.some(r => r.id === c || r.codes?.includes(c))) rows.push({ id: c, label: `box 12 code ${c}`, codes: [c], amount: 0, parts: [], unread: [], blocked: true });
  // Repair 60, reader 54's B4: a code or box 7 typed with a minus, and nothing on the stub for it, is still named as not checked
  for (const c of below) if (CHECKED.includes(c) && !rows.some(r => r.id === c || r.codes?.includes(c))) rows.push({ id: c, label: `box 12 code ${c}`, codes: [c], amount: 0, parts: [], unread: [] });
  if (w.minus?.includes('tips') && !rows.some(r => r.id === '7' || r.id === '37')) rows.push({ id: '7', label: 'box 7', parts: [], amount: 0, unread: [] });
  // Box 7 typed, and no tip line on the stub. Typed as 0.00, it is compared with zero. Typed with an amount, only the total of boxes 3 and 7 is one
  // amount, and each box alone can be anything up to it.
  if (!blank(w.tips) && !rows.some(r => r.id === '7' || r.id === '37') && !e.pending?.includes('box 7')) { const r = rows.find(r => r.id === '3');
    if (w.tips === 0) rows.push({ id: '7', label: 'box 7', parts: [], amount: 0, unread: [] });
    else if (r) { Object.assign(r, { id: '37', label: 'boxes 3 and 7 together' });
      for (const [id, label] of [['3', 'box 3'], ['7', 'box 7']]) rows.push({ id, label, parts: [], amount: r.amount, low: 0, high: r.amount, range: r.amount > 0, why: 'split', unread: [] }) } }
  const order = ['1', '3', '37', '5', '7', 'DEGS', 'D', 'E', 'G', 'S', 'AABBEE', 'AA', 'BB', 'EE', 'W', 'C']; rows.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
  // Does a typed amount agree with the stub’s? n: how many of the amounts added up to make it were typed without cents. Each of those was rounded by
  // itself: 50 cents and more go up, so one amount can be 49 cents under what it was rounded from and 50 cents over. Their sum can be 49 cents each
  // under the stub’s total and 50 cents each over it, and no further. With one amount, that is the stub’s amount rounded to the dollar.
  const agrees = (typed, amount, n) => n ? typed - amount >= -49 * n && typed - amount <= 50 * n : typed === amount;
  for (const r of rows) {
    const c = r.codes ? r.codes.filter(has) : [];
    const t = { 1: w.one, 3: w.three, 5: w.five, 7: w.tips, 37: blank(w.three) || blank(w.tips) ? null : w.three + w.tips }[r.id];
    // repair 55, reader 51's B7: an amount typed with a minus was typed, so it is neither blank nor $0.00: its box, and a total it goes into, is not checked
    r.minus = r.codes ? r.codes.some(k => below.includes(k)) : !!w.minus && (FIELDS[r.id] || []).some(k => w.minus.includes(k));
    if (r.minus) { r.typed = null; r.diff = null; r.off = false; r.assumed = false; if (e.blocked?.includes(r.id)) r.blocked = true; continue }
    r.assumed = !!r.codes && !c.length && any; // once box 12 is typed, a code that isn’t there is $0
    r.typed = r.codes ? (c.length ? c.reduce((s, k) => s + codes[k], 0) : any ? 0 : null) : t ?? null;
    // repair 44: more tips given back than reported, and only one of boxes 3 and 7 typed: that box alone can't be more than the two together
    const both = (r.id === '3' || r.id === '7') && r.typed !== null && e.stuck?.some(k => k.why === 'tips' && k.ids.includes(r.id)) && blank(r.id === '3' ? w.tips : w.three) && !e.blocked?.includes('37') ? rows.find(x => x.id === '37') : null;
    if (both && r.typed > near(isWhole(FIELDS[r.id][0]), both.amount)) Object.assign(r, { blocked: false, low: 0, high: both.amount, range: true, why: 'tips', parts: both.parts }); // repair 45, reader 42's N4: the lines behind that most
   
    else if (r.typed !== null && (r.blocked || e.blocked?.includes(r.id))) { r.blocked = true; r.held = r.typed; r.typed = null } // a box a line kept out of the sums goes into: not checked
    if (r.typed === null) { r.diff = null; r.off = false; continue }
    // which of the amounts behind this row were typed without cents. An amount nobody typed was not typed in whole dollars: it is compared to the cent.
    const keys = r.codes ? c : FIELDS[r.id] || [], n = keys.filter(isWhole).length, whole = n > 0;
    r.n = n;
    if (r.range) { const lo = near(whole, r.low), hi = near(whole, r.high); r.least0 = r.low; r.most0 = r.high; r.rounded = lo !== r.low || hi !== r.high; r.low = lo; r.high = hi; r.diff = r.typed > hi ? r.typed - hi : r.typed < lo ? r.typed - lo : null; r.off = r.diff !== null; continue }
    const want = near(whole && n === keys.length, r.amount); r.basis = want; r.rounded = want !== r.amount; // a sum of amounts typed both ways is compared with the stub’s total to the cent
    // a code beside lines with no plan named: it can be anything from its own lines up to its own lines and all of those
    // over the top of that, it is asked about, unless the total of the group is itself off: then the total is what is asked about
    // repair 23, reader 23's #5: when those lines give back more than they take out, the room is below zero: the code is anything from its own lines
    // less that amount up to its own lines (“Roth 401(k) 3400” beside “Roth Deferral 250” and “Roth Deferral -600” is 3,050.00 to 3,400.00)
    // repair 24, reader 24's #2: from its own lines less all given back on those lines (not below $0.00) to its own lines and all added on them
    if (r.least) { const own0 = r.raw ?? r.amount, hiE = own0 + r.pos, loE = Math.max(0, own0 + r.neg), /* repair 33, reader 33's #5 */ top = near(whole, hiE), low = near(whole, loE), all = rows.find(x => spread(x) && x.codes?.length > 1 && x.codes.includes(r.id)); r.lo0 = low; r.hi0 = top; /* repair 34: shown when its own lines come below $0.00 */
      // a code left out while others are typed is $0.00: asked as left out, against its own lines, as the note says (repair 24, reader 24's #2)
      if (r.assumed) { r.off = (r.typed < low || r.typed > top) && !all?.off; r.diff = r.off ? r.typed - want : null; continue }
      r.over = r.typed > top && !all?.off; r.under = r.typed < low; /* below its least, the code is wrong whatever the total is: as before repair 23, the total then echoes it */ r.off = r.over || r.under; if (r.over) { r.edge = hiE; r.basis = top; r.rounded = top !== hiE } if (r.under) { r.edge = loE; r.basis = low; r.rounded = low !== loE } r.diff = r.off ? r.typed - r.basis : null; continue }
    r.off = !agrees(r.typed, r.amount, n); r.diff = r.typed - want;
  }
  // A total can agree while no way of dividing it gives each of its parts the amount typed. Each amount typed without cents stands for anything
  // from 50 cents under it to 49 cents over it; typed with cents, for itself.
  const span = k => { const a = has(k) ? codes[k] : w[k]; return isWhole(k) ? [a - 50, a + 49] : [a, a] };
  // Codes typed beside lines with no plan named: one such line can hold more than one plan, so its amount may be divided between the codes in any way.
  // Each code then has a least (its own named lines) and a most (those plus all the unnamed lines), and its typed amount narrows that further.
  // Repair 24: what was added on those lines and what was given back on them are divided apart, so the codes that come out above their own lines
  // can't take more between them than was added (“D” and “E” each up by $500.00, beside lines that add $500.00 and give back $500.00, can't be).
  for (const r of rows) if (spread(r) && r.codes?.length > 1 && r.typed !== null && !r.off && !rows.some(x => x.least && x.off && r.codes.includes(x.id))) {
    const own = r.codes.map(k => { const b = e.boxes.find(b => b.id === k); return b ? b.raw ?? b.amount : 0 }); /* repair 33, reader 33's #5 */ let lo = 0, hi = 0, ok = true; const ds = [];
    for (const [i, k] of r.codes.entries()) { const c = has(k) ? span(k) : [0, 0], x = [Math.max(Math.max(0, own[i] + r.neg), c[0]), Math.min(own[i] + r.pos, c[1])]; if (x[0] > x[1]) ok = false; lo += x[0]; hi += x[1]; ds.push([x[0] - own[i], x[1] - own[i]]) }
    ok = ok && lo <= r.amount && r.amount <= hi;
    // each code starts at its least; what is still to be added goes first to codes still below their own lines, which costs nothing of what was added
    if (ok) { const free = ds.reduce((t, [a, b]) => t + Math.max(0, Math.min(b, 0) - a), 0), up = ds.reduce((t, [a]) => t + Math.max(a, 0), 0) + Math.max(0, r.amount - lo - free); if (up > r.pos) ok = false }
    if (!ok) { r.off = true; r.tight = true }
  }
  // Boxes 3 and 7 where only their total is one amount: the two amounts before rounding have to lie inside their own least and most and add up to it.
  { const t = rows.find(r => r.id === '37' && r.typed !== null && !r.off), a = rows.find(r => r.id === '3' && r.range), b = rows.find(r => r.id === '7' && r.range);
    if (t && a && b && !a.off && !b.off) { const x = span('three'), y = span('tips'), lo = Math.max(a.least0, x[0]) + Math.max(b.least0, y[0]), hi = Math.min(a.most0, x[1]) + Math.min(b.most0, y[1]); if (t.amount < lo || t.amount > hi) { t.off = true; t.tight = true } } }
  for (const r of rows) if (r.typed !== null && !r.range && !r.least) r.slack = !r.off && r.diff !== 0; // slack: within what rounding each amount by itself can do
  // One amount, one question: a sum that is off only by what its own parts are off by is not asked about again.
  for (const [id, parts] of Object.entries(SUMS)) { const t = rows.find(r => r.id === id && r.off), mine = rows.filter(r => parts.includes(r.id) && r.off && (r.range || r.least));
    if (t && mine.length && agrees(t.typed - mine.reduce((s, r) => s + r.diff, 0), t.amount, t.n)) { t.echo = true; t.from = mine.map(r => r.id) }
    // Box 3 or box 7 outside its least and most while their total is off too: when correcting that one box by what the total is off by puts it
    // back between its least and most, the two are one wrong amount, and the box is what is asked about.
    else if (t && id === '37' && mine.length === 1) { const p = mine[0], back = p.typed - (t.typed - t.basis), give = 50 * t.n; if (back >= p.low - give && back <= p.high + give) { t.echo = true; t.from = [p.id]; t.wide = true; p.total = { typed: t.typed, basis: t.basis, diff: t.diff } } }
    else if (t) for (const r of mine) if (r.least) r.off = false } // a total that its parts don’t explain is asked about as the total, once
  // repair 26, reader 26's #6: a range row that a line held stays, so the page says it wasn't checked; when boxes 3 and 7 were both typed, the row for the two together says it once
  const kept = rows.filter(r => !(r.least && !r.off && !r.unread?.length) /* repair 35, reader 35's #2a: a row with a part left out stays, so the page names it */ && !(r.range && r.typed === null && r.held === undefined && r.why !== 'life')); // held: the amount typed for a box a line kept out
  const rows2 = kept.filter(r => !(r.range && r.typed === null && kept.some(x => x !== r && x.id.length > 1 && x.id.includes(r.id) && x.held != null)));
  return { rows: rows2, other: Object.keys(codes).filter(c => !CHECKED.includes(c)) };
}
