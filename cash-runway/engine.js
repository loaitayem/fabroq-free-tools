/* (c) 2026 FABROQ LLC. Terms of use: https://loaitayem.github.io/fabroq-free-tools/terms/ */
/* Cash Runway: twelve month-end balances from a list of money in and out. All money is whole cents. */
(function (root) {
  'use strict';
  const STEP = { month: 1, quarter: 3, year: 12, once: 0 };
  const MAX = 1e11; // one billion, in cents

  // Reads an amount. Refuses what could mean two things (9,99 or 1.200) and says how to write it.
  function parseMoney(text, allowMinus) {
    let s = String(text == null ? '' : text).trim().replace(/[\s\u00a0\u202f]|[$€£]/g, '').replace('\u2212', '-');
    if (!s) return { error: 'Enter an amount.' };
    let sign = 1;
    if (s[0] === '-') { if (!allowMinus) return { error: 'Leave out the minus. Choose "Money out" instead.' }; sign = -1; s = s.slice(1); }
    if (/^\d{1,3}(,\d{3})+(\.\d{1,2})?$/.test(s)) s = s.replace(/,/g, '');
    if (/^\d+\.\d{3}$/.test(s) || /^\d+,\d+$/.test(s) || /^\d{1,3}(\.\d{3})+,\d+$/.test(s)) return { error: 'Write amounts like 1200 or 1200.50, with a point for the cents.' };
    const m = /^(\d+)(?:\.(\d{1,2}))?$/.exec(s);
    if (!m) return { error: 'Write amounts like 1200 or 1200.50.' };
    const cents = Number(m[1]) * 100 + Number((m[2] || '').padEnd(2, '0'));
    if (cents > MAX) return { error: 'That amount is too large for this tool.' };
    return { cents: sign * cents || 0 };
  }

  // Does this line fall in this month? Months are counted as year * 12 + month (0 to 11).
  function hits(line, month) {
    if (month < line.from || (line.to != null && month > line.to)) return false;
    const step = STEP[line.every];
    return step === 0 ? month === line.from : (month - line.from) % step === 0;
  }

  const scaled = (cents, percent) => Math.round((cents * (100 + percent)) / 100);

  function forecast(plan, change) {
    const sales = (change && change.sales) || 0, costs = (change && change.costs) || 0;
    const months = []; let cash = plan.cash;
    for (let i = 0; i < 12; i++) {
      const month = plan.start + i; let a = 0, b = 0;
      for (const l of plan.lines) if (hits(l, month)) { if (l.kind === 'in') a += l.cents; else b += l.cents; }
      const moneyIn = scaled(a, sales), moneyOut = scaled(b, costs), open = cash;
      cash = open + moneyIn - moneyOut;
      months.push({ month, open, in: moneyIn, out: moneyOut, net: moneyIn - moneyOut, end: cash });
    }
    let low = months[0]; for (const m of months) if (m.end < low.end) low = m;
    return {
      months, low, end: cash,
      firstNegative: months.find((m) => m.end < 0) || null,
      firstBelowFloor: months.find((m) => m.end < plan.floor) || null,
    };
  }

  // The largest whole-percent fall in money in that still leaves every month-end at zero or more.
  // null: a month-end is already below zero. 100: even with no money in, the cash lasts twelve months.
  function salesCushion(plan, costs) {
    const holds = (p) => !forecast(plan, { sales: -p, costs: costs || 0 }).firstNegative;
    if (!holds(0)) return null;
    let lo = 0, hi = 100; if (holds(100)) return 100;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (holds(mid)) lo = mid; else hi = mid; }
    return lo;
  }

  const NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const monthName = (n) => `${NAMES[n % 12]} ${Math.floor(n / 12)}`;
  const monthShort = (n) => NAMES[n % 12].slice(0, 3);
  function money(cents, sign) {
    const a = Math.abs(cents), w = String(Math.floor(a / 100)).replace(/\B(?=(\d{3})+$)/g, ',');
    return `${cents < 0 ? '\u2212' : ''}${sign || ''}${w}.${String(a % 100).padStart(2, '0')}`;
  }
  const plain = (c) => `${c < 0 ? '-' : ''}${Math.floor(Math.abs(c) / 100)}.${String(Math.abs(c) % 100).padStart(2, '0')}`;
  function toCsv(result) {
    return ['Month,Opening cash,Money in,Money out,Change,Month-end cash',
      ...result.months.map((m) => [`${Math.floor(m.month / 12)}-${String((m.month % 12) + 1).padStart(2, '0')}`, ...[m.open, m.in, m.out, m.net, m.end].map(plain)].join(','))].join('\r\n') + '\r\n';
  }

  // A saved plan is only used if every part of it is sound.
  function validPlan(p) {
    const int = (n, lo, hi) => Number.isInteger(n) && n >= lo && n <= hi;
    return !!p && int(p.cash, -MAX, MAX) && int(p.floor, 0, MAX) && int(p.start, 24000, 26400) && ['$', '€', '£', ''].includes(p.sign) && Array.isArray(p.lines) && p.lines.length <= 200 &&
      p.lines.every((l) => l && typeof l.name === 'string' && l.name.length <= 60 && (l.kind === 'in' || l.kind === 'out') && int(l.cents, 1, MAX) && Object.hasOwn(STEP, l.every) && int(l.from, 24000, 26400) && (l.to === null || int(l.to, l.from, 26400)));
  }

  root.CashRunway = { parseMoney, hits, forecast, salesCushion, money, monthName, monthShort, toCsv, validPlan };
})(globalThis);
