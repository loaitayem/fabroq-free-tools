/* (c) 2026 FABROQ LLC. Terms of use: https://loaitayem.github.io/fabroq-free-tools/terms/ */
// A file in the European form (semicolons, 19,50, 03.04.2026) becomes a standard comma file.
// look(entries) says what a column holds; turn(entry, how) changes one entry; toCsv(rows) writes the file.
// A column is changed only when every filled entry fits one form. Where two readings fit, look() returns kind 'ask'.

const WHOLE = /^[-+]?(0|[1-9]\d*)$/;                    // 1234
const COMMA = /^[-+]?(0|[1-9]\d*),\d+$/;                // 19,50
const BOTH = /^[-+]?[1-9]\d{0,2}(\.\d{3})+,\d+$/;       // 1.234,50
const POINTS = /^[-+]?[1-9]\d{0,2}(\.\d{3})+$/;         // 1.234 or 1.234.567
const ONEPOINT = /^[-+]?[1-9]\d{0,2}\.\d{3}$/;          // 1.234, which can also be one and a bit
const THREE = /^[-+]?[1-9]\d{0,2},\d{3}$/;              // 1,234, which can also be one thousand and more
const SWISS = /^([-−+]?)[ \u00a0\u202f]?(?:0|[1-9]\d*|[1-9]\d{0,2}(?:['’]\d{3})+)(?:\.\d+)?([-−]?)$/, swiss = e => { const m = SWISS.exec(e); return !!m && !(m[1] && m[2]) }; // 1'234.50 beside 19.50: with an apostrophe between the thousands the point stands before the decimals (check 50, note 1)
const DATE = /^(\d{1,2})([./-])(\d{1,2})\2(\d{4})(?: (\d{1,2}):(\d{2})(?::(\d{2}))?)?$/;

// 1 234,50 and 1'234,50 without the marks between the thousands, and 19,50- or - 19,50 with the minus in front. Anything else comes back as it was
export const flat = e => {
  const m = /^([-−+]?)[ \u00a0\u202f]?(\d[\d.,'’ \u00a0\u202f]*?)([-−]?)$/.exec(e); if (!m || m[1] && m[3]) return e;
  const gaps = /[^\d.,]/.test(m[2]); if (gaps && !/^[1-9]\d{0,2}([ \u00a0\u202f'’])\d{3}(?:\1\d{3})*(?:,\d+)?$/.test(m[2])) return e;
  return (m[1] === '+' ? '+' : m[1] || m[3] ? '-' : '') + m[2].replace(/[^\d.,]/g, '');
};

// the currency codes by name (check 49, note 2): ART 10,20 and 10,50 STK are no amounts of money
const CODES = 'EUR|USD|GBP|CHF|PLN|CZK|HUF|RON|BGN|SEK|NOK|DKK|ISK|TRY|RSD|UAH|MDL|RUB|CAD|AUD|NZD|JPY|CNY|INR|BRL|MXN|ARS|CLP|ZAR|SGD|HKD|KRW|IDR|VND|THB|ILS|AED|SAR|MAD|TND|EGP|XOF|XAF';
const SIGN = String.raw`(\p{Sc}|%|${CODES}|kr\.?|zł|Kč|Ft|lei)`, NUM = String.raw`([-−+]?[ \u00a0\u202f]?\d(?:[\d.,'’ \u00a0\u202f]*\d)?[-−]?)`;
const AFTER = new RegExp(`^${NUM}(\\s*)${SIGN}$`, 'u'), BEFORE = new RegExp(`^((?:[-−][ \\u00a0\\u202f]?)?)${SIGN}(\\s*)${NUM}$`, 'u'); // 19,50 €, € 19,50, -€ 19,50 and - € 19,50
export const parts = e => {
  let p = AFTER.exec(e); if (p) return { n: p[1], sign: p[3], put: n => n + p[2] + p[3] };
  p = BEFORE.exec(e); if (!p || p[1] && !/^\d/.test(p[4])) return null;
  return { n: p[1] ? '-' + p[4] : p[4], sign: p[2], put: n => p[1] ? p[1].replace('−', '-') + p[2] + p[3] + n.slice(1) : p[2] + p[3] + n };
};

const GAP = /\d['’ \u00a0\u202f]\d{3}(?!\d)/;
const real = (y, m, d) => m >= 1 && m <= 12 && d >= 1 && d <= new Date(Date.UTC(y, m, 0)).getUTCDate() && y >= 1500 && y <= 2200; // 1.2.1000 is a build number
const clock = p => p[5] === undefined || (+p[5] < 24 && +p[6] < 60 && +(p[7] ?? 0) < 60);

// kind: 'amount', 'date' (with how), 'ask' (with ways, the readings that fit), 'left' (with why), or 'none' (nothing European in it)
export function look(entries) {
  const own = entries.map(e => String(e).trim()).filter(e => e !== ''), full = own.map(flat); // own: as the file writes them, for every example
  if (!full.length) return { kind: 'none' };
  const dates = own.map(e => DATE.exec(e));
  if (dates.every(Boolean)) return days(dates);
  const day = dates.find(p => p && read(p)); if (day) { const no = own.find((e, i) => !(dates[i] ? read(dates[i]) : written(e))); return { kind: 'left', why: no === undefined ? 'forms' : 'both', odd: [day[0], no ?? own[dates.findIndex(p => !p)]] } } // 10.20.3000 only looks like one (check 50, blocker 2). The other entry can be a date in another form, 2026-04-05 for example, so both are named (check 52, blocker 1). An entry that is no date goes first (check 53, note 1)
  if (own.every(swiss) && own.some(e => /['’]/.test(e))) return { kind: 'amount', how: 'swiss' };
  // CHF 1'234.50, CHF 1'234 and 1 234 €: a sign, and an apostrophe or a space between the thousands (check 52, notes 2 and 3)
  const grouped = e => { const p = parts(e); return !!p && GAP.test(p.n) && (swiss(p.n) || WHOLE.test(flat(p.n))) };
  if (!full.some(e => /\d[.,]\d/.test(e)) && !own.some(grouped)) return { kind: 'none' };
  const plain = e => WHOLE.test(e) || COMMA.test(e) || BOTH.test(e) || POINTS.test(e), like = f => own[full.findIndex(f)];
  if (!full.every(plain)) {
    if (full.some(e => COMMA.test(e) || BOTH.test(e))) return { kind: 'left', why: 'mixed', odd: like(e => !plain(e)), beside: like(e => COMMA.test(e) || BOTH.test(e)) };
    const p = own.map(parts), signs = own.map((e, i) => p[i] ? p[i].sign : plain(full[i]) || swiss(e) ? '' : null), other = signs.indexOf(null), two = () => ({ kind: 'left', why: 'both', odd: [own[0], own[signs.findIndex(x => x !== signs[0])]] }); // one sign for the whole column: the person says whether the new file keeps it
    if (p.every(x => x && x.sign === p[0].sign)) { const r = look(p.map(x => x.n)); if (r.how === 'swiss') return { kind: 'ask', ways: ['swiss-sign', 'swiss-bare'], sign: p[0].sign, example: own.find(e => /['’]/.test(e)) }; if (r.kind === 'amount') return { kind: 'ask', ways: ['comma-sign', 'comma-bare'], sign: p[0].sign, example: own.find((e, i) => /,/.test(p[i].n)) ?? own.find((e, i) => turn(p[i].n, 'comma') !== p[i].n) ?? own[0] }; if (r.kind === 'ask' && !/^day/.test(r.ways[0])) return { kind: 'left', why: 'which', odd: own[p.findIndex(x => x.n === r.example)], as: r.example }; if (r.why === 'mixed') return { kind: 'left', why: 'both', odd: [r.beside, r.odd].map(o => own[p.findIndex(x => x.n === o)]) }; // named as the file writes them (check 51, notes 2 and 3)
      if (r.why === 'two-marks') return { ...r, odd: r.odd.map(o => own[p.findIndex(x => x.n === o)]) }; if (r.kind !== 'none') return { kind: 'left', why: 'unread', odd: own[p.findIndex(x => x.n === r.odd)] ?? own.find(e => /\d[.,]\d/.test(e)) };
      if (own.some(grouped)) { const off = p.findIndex(x => !plain(flat(x.n))); return off < 0 ? { kind: 'ask', ways: ['comma-sign', 'comma-bare'], sign: p[0].sign, example: own.find(grouped) } : swiss(p[off].n) ? { kind: 'left', why: 'amounts', odd: [own.find(grouped), own[off]] } : { kind: 'left', why: 'unread', odd: own[off] } } }
    const short = own.map(e => /^(\d{2})\.(\d{2})\.\d{2}$/.exec(e)); if (short.every(x => x && +x[1] && +x[2] && +x[1] < 32 && +x[2] < 13)) return { kind: 'left', why: 'short-year', odd: own[0] };
    const thousand = own.find(e => /['’]/.test(e) && swiss(e) || grouped(e)); if (thousand) return other < 0 && new Set(signs).size > 1 ? two() : { kind: 'left', why: 'mixed', odd: other < 0 ? own.find((e, i) => !swiss(p[i]?.n ?? e)) : own[other], beside: thousand }; // 1'234.50 beside a word (check 51, note 4)
    const commas = own.filter(e => /\d,\d/.test(e)); if (commas.length * 2 < own.length) return { kind: 'none' };
    // every reason is true of the entry it names (check 49, blocker 4)
    const e = commas.find(e => /\dE[-+]?\d+$/i.test(e)); if (e) return { kind: 'left', why: 'science', odd: e };
    if (other < 0) return two();
    return { kind: 'left', why: 'unread', odd: commas.find(e => !parts(e)) ?? own[other] };
  }
  // A comma that cannot be a thousands mark proves the decimal comma; 1.234.567 proves the thousands point.
  if (full.some(e => BOTH.test(e) || (COMMA.test(e) && !THREE.test(e)))) return { kind: 'amount', how: 'comma' };
  if (full.some(e => /^\+/.test(e) && POINTS.test(e) && !ONEPOINT.test(e))) return { kind: 'none' }; // +49.123.456 is a telephone number (check 51, note 6)
  if (full.some(e => POINTS.test(e) && !ONEPOINT.test(e))) return { kind: 'amount', how: 'comma' };
  const points = full.some(e => POINTS.test(e)), three = full.some(e => THREE.test(e));
  if (points && three) return { kind: 'left', why: 'two-marks', odd: [like(e => POINTS.test(e)), like(e => THREE.test(e))], as: full.find(e => POINTS.test(e)) }; // as: that number without spaces, its minus in front
  if (three) return { kind: 'ask', ways: ['comma', 'comma-thousands'], example: like(e => THREE.test(e)) };
  return { kind: 'ask', ways: ['comma', 'point'], example: like(e => ONEPOINT.test(e)) };
}

// can the page read this one entry as a date? With points the day stands first
const byDay = p => real(+p[4], +p[3], +p[1]), byMonth = p => p[2] !== '.' && real(+p[4], +p[1], +p[3]), read = p => clock(p) && (byDay(p) || byMonth(p));
// a date in a form the page does not change: 2026-04-05, 17.04.26, 17 Apr 2026, 03.04.2026 9:05 AM. 1.2.10 can be a version and is not called a date
const MONTHS = ['jan(?:uary|uar|uari|vier)?', 'feb(?:ruary|ruar|ruari)?|fév(?:r(?:ier)?)?', 'mar(?:ch|s)?|märz?|mrt|maart', 'apr(?:il)?|avr(?:il)?', 'may|mai|mei', 'june?|juni|juin', 'july?|juli|juil(?:let)?', 'aug(?:ust|ustus)?|août', 'sep(?:t(?:ember|embre)?)?', 'oct(?:ober|obre)?|okt(?:ober)?', 'nov(?:ember|embre)?', 'de[cz](?:ember)?|déc(?:embre)?'];
const YEARFIRST = /^(\d{4})([-/.])(\d{1,2})\2(\d{1,2})(?:[T ](\d{1,2}):(\d{2})(?::(\d{2}))?)?$/, NAMED = new RegExp(`^(\\d{1,2})\\.? (?:${MONTHS.map(m => `(${m})`).join('|')})\\.? (\\d{4})$`, 'i'), SHORT = /^(\d{2})([./-])(\d{2})\2(\d{2})$/;
// only a day that is in the calendar and a time that is on a clock make a date: 31 Feb 2026, 2026-05-09 99:99 and 08.05.2026 0:30 PM are none (check 53)
function written(e) {
  let m = NAMED.exec(e); if (m) return real(+m[14], m.slice(2, 14).findIndex(Boolean) + 1, +m[1]);
  m = YEARFIRST.exec(e); if (m) return real(+m[1], +m[3], +m[4]) && clock(m);
  m = SHORT.exec(e); if (m) return real(2000 + +m[4], +m[3], +m[1]) || m[2] !== '.' && real(2000 + +m[4], +m[1], +m[3]);
  m = /^(.*\d) ?[AP]M$/i.exec(e); const p = m && DATE.exec(m[1]); return !!p && +p[5] >= 1 && +p[5] <= 12 && read(p);
}
function days(dates) {
  const signs = new Set(dates.map(p => p[2])), good = dates.filter(read);
  if (!good.length) return { kind: 'none' }; // 12.34.5678 is a code (check 51, note 9)
  if (good.length < dates.length) return { kind: 'left', why: 'no-date' };
  // every entry is a date, but not in one form: the two forms are named (check 51, blocker 1)
  if (signs.size > 1) return { kind: 'left', why: 'both', odd: [dates[0][0], dates.find(p => p[2] !== dates[0][2])[0]] };
  const day = dates.every(p => real(+p[4], +p[3], +p[1])), month = dates.every(p => real(+p[4], +p[1], +p[3]));
  if (signs.has('.')) return day ? { kind: 'date', how: 'day' } : { kind: 'left', why: 'no-date' };
  if (day && month) {
    const same = dates.every(p => +p[1] === +p[3]);
    return same ? { kind: 'date', how: 'day' } : { kind: 'ask', ways: ['day', 'month'], example: dates.find(p => +p[1] !== +p[3])[0] };
  }
  return day ? { kind: 'date', how: 'day' } : month ? { kind: 'date', how: 'month' } : { kind: 'left', why: 'both', odd: [dates.find(p => !byMonth(p))[0], dates.find(p => !byDay(p))[0]] };
}

// how: 'comma' (point for thousands, comma for decimals), 'comma-thousands', 'swiss' (apostrophe for thousands, point for decimals), 'point' (stays), 'day', 'month'
export function turn(entry, how) {
  const e = String(entry).trim();
  if (e === '' || how === 'point') return entry;
  if (how === 'comma') return flat(e).replace(/\./g, '').replace(',', '.');
  if (how === 'comma-thousands') return flat(e).replace(/,/g, '');
  if (how === 'swiss') { const m = SWISS.exec(e); return m ? (m[1] === '+' ? '+' : m[1] || m[2] ? '-' : '') + e.replace(/[^\d.]/g, '') : entry }
  const s = /^(comma|swiss)-(sign|bare)$/.exec(how); if (s) { const p = parts(e); if (!p) return entry; const n = turn(p.n, s[1]); return s[2] === 'bare' ? n : p.put(n) }
  const p = DATE.exec(e);
  if (!p) return entry;
  const [d, m] = how === 'day' ? [p[1], p[3]] : [p[3], p[1]], two = x => x.padStart(2, '0');
  return `${p[4]}-${two(m)}-${two(d)}` + (p[5] === undefined ? '' : ` ${two(p[5])}:${p[6]}` + (p[7] === undefined ? '' : `:${p[7]}`));
}

// A row of one empty cell is written as "" so that it does not vanish as a blank line.
const cell = x => /[",\r\n]/.test(x) ? '"' + x.replace(/"/g, '""') + '"' : x;
// A first cell that begins with sep= is quoted: bare, it would tell a reader how to split the file.
export const toCsv = rows => rows.map((r, k) => r.length === 1 && r[0] === '' ? '""' : r.map((x, c) => !k && !c && /^sep=/i.test(x) ? '"' + String(x).replace(/"/g, '""') + '"' : cell(String(x))).join(',')).join('\r\n') + '\r\n';

// rows: the body without its heading row; hows: column number -> how, for the columns to change
export const change = (rows, hows) => rows.map(r => r.map((x, i) => hows[i] ? turn(x, hows[i]) : x));
