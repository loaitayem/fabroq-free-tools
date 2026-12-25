/* (c) 2026 FABROQ LLC. Terms of use: https://loaitayem.github.io/fabroq-free-tools/terms/ */
'use strict';
const C = globalThis.CashRunway, KEY = 'fabroq-cash-runway-1', $ = (id) => document.getElementById(id);
const now = new Date(), THIS = now.getFullYear() * 12 + now.getMonth();
const EVERY = { month: 'Every month', quarter: 'Every 3 months', year: 'Once a year', once: 'One time' };

// An invented design studio: steady work, one big client that ends, a yearly tax bill.
function example() {
  const l = (name, kind, amount, every, from, to) => ({ name, kind, cents: amount * 100, every, from: THIS + from, to: to == null ? null : THIS + to });
  return { cash: 900000, floor: 500000, start: THIS, sign: '$', lines: [
    l('Client retainers', 'in', 6200, 'month', 0), l('Large project', 'in', 3500, 'month', 0, 2), l('Workshops', 'in', 1800, 'quarter', 2),
    l('Pay', 'out', 5400, 'month', 0), l('Rent', 'out', 1450, 'month', 0), l('Software', 'out', 380, 'month', 0), l('Insurance', 'out', 1900, 'year', 3), l('Tax bill', 'out', 9800, 'once', 6)] };
}
let plan = null, isExample = false, editing = -1, saved = true;
try { const p = JSON.parse(localStorage.getItem(KEY)); if (C.validPlan(p)) plan = p; } catch { /* no saved plan */ }
if (!plan) { plan = example(); isExample = true; }

function save() { if (isExample) return; try { localStorage.setItem(KEY, JSON.stringify(plan)); saved = true; } catch { saved = false; } }
function el(tag, props, ...kids) { const e = document.createElement(tag); Object.assign(e, props || {}); e.append(...kids); return e; }
const svg = (tag, attrs, text) => { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); if (text != null) e.textContent = text; return e; };
const say = (c) => C.money(c, plan.sign).replace('\u2212', '\u2212\u2060'); // the joiner keeps a minus on the same line as its amount
const change = () => ({ sales: Number($('sales').value), costs: Number($('costs').value) });

function monthOptions(select, first, count, chosen, none) {
  const list = []; if (none) list.push(['', none]);
  if (chosen != null && chosen < first) list.push([chosen, C.monthName(chosen)]);
  for (let i = 0; i < count; i++) list.push([first + i, C.monthName(first + i)]);
  if (chosen != null && chosen >= first + count) list.push([chosen, C.monthName(chosen)]);
  select.replaceChildren(...list.map(([v, t]) => el('option', { value: String(v), textContent: t })));
  select.value = chosen == null ? (none ? '' : String(first)) : String(chosen);
}

function verdict(r) {
  if (r.firstNegative) return ['bad', `Cash runs out in ${C.monthName(r.firstNegative.month)}.`, `That month ends at ${say(r.firstNegative.end)}. The lowest point is ${say(r.low.end)} in ${C.monthName(r.low.month)}.`];
  if (r.firstBelowFloor) return ['warn', `Cash drops below your safety line in ${C.monthName(r.firstBelowFloor.month)}.`, `It never reaches zero. The lowest month-end is ${say(r.low.end)} in ${C.monthName(r.low.month)}.`];
  return ['good', 'Cash lasts all twelve months.', `The lowest month-end is ${say(r.low.end)} in ${C.monthName(r.low.month)}.`];
}

function drawChart(a, b, changed) {
  const W = Math.max(300, Math.round($('chart').clientWidth || 800)), small = W < 560, H = small ? 250 : 300, R = 14, T = 16, B = Math.max(30, Math.round(parseFloat(getComputedStyle(document.documentElement).fontSize) * 1.3));
  const all = [...a.months.map((m) => m.end), ...(changed ? b.months.map((m) => m.end) : []), plan.floor, 0];
  const lo = Math.min(...all), hi = Math.max(...all, 100); let step = 100;
  for (let p = 100, done = false; !done; p *= 10) for (const k of [1, 2, 5]) if ((hi - lo) / (p * k) <= 5) { step = p * k; done = true; break; }
  const y0 = Math.floor(lo / step) * step, y1 = Math.ceil(hi / step) * step;
  const short = (v) => { const n = Math.abs(v) / 100, t = n >= 1e6 ? `${+(n / 1e6).toFixed(1)}M` : n >= 1000 ? `${+(n / 1000).toFixed(1)}k` : String(+n.toFixed(2)); return `${v < 0 ? '\u2212' : ''}${plan.sign}${t}`; };
  // Room on the left for the widest amount, and between months for the widest name, at the reader's own text size.
  const ruler = svg('svg', { width: 0, height: 0 }); $('chart').append(ruler);
  const widest = (list) => Math.max(...list.map((t) => { const e = svg('text', { class: 'tick' }, t); ruler.append(e); return e.getComputedTextLength(); }));
  const levels = []; for (let v = y0; v <= y1 + 1; v += step) levels.push(v);
  const L = Math.max(small ? 50 : 66, Math.ceil(widest(levels.map(short))) + 10), every = [1, 2, 3, 4, 6].find((n) => n >= (small ? 2 : 1) && ((W - L - R) / 12) * n >= widest(a.months.map((m) => C.monthShort(m.month))) + 6) || 6;
  ruler.remove();
  const x = (i) => L + ((W - L - R) * (i + 0.5)) / 12, y = (v) => T + ((H - T - B) * (y1 - v)) / (y1 - y0);
  const g = svg('svg', { viewBox: `0 0 ${W} ${H}`, width: W, height: H, role: 'img', tabindex: 0, 'aria-label': `Line chart of month-end cash. ${verdict(a)[1]} Use the left and right arrow keys to read each month; the table below holds every number.` });
  for (const v of levels) { g.append(svg('line', { x1: L, x2: W - R, y1: y(v), y2: y(v), class: v === 0 ? 'zero' : 'grid' }), svg('text', { x: L - 8, y: y(v) + 4, class: 'tick end' }, short(v))); }
  a.months.forEach((m, i) => { if (i % every === 0) g.append(svg('text', { x: x(i), y: H - 9, class: 'tick mid' }, C.monthShort(m.month))); });
  if (plan.floor > 0) g.append(svg('line', { x1: L, x2: W - R, y1: y(plan.floor), y2: y(plan.floor), class: 'floor' }));
  const path = (r) => r.months.map((m, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(m.end).toFixed(1)}`).join('');
  if (changed) g.append(svg('path', { d: path(b), class: 'line what' }));
  g.append(svg('path', { d: path(a), class: 'line plan' }));
  const cross = svg('line', { x1: 0, x2: 0, y1: T, y2: H - B, class: 'cross', visibility: 'hidden' }), dots = [svg('circle', { r: 5, class: 'dot plan', visibility: 'hidden' }), svg('circle', { r: 5, class: 'dot what', visibility: 'hidden' })];
  g.append(cross, ...dots);
  const tip = $('tip'); let at = -1;
  const show = (i) => {
    at = i; cross.setAttribute('x1', x(i)); cross.setAttribute('x2', x(i)); cross.setAttribute('visibility', 'visible');
    [a, changed ? b : null].forEach((r, k) => { if (!r) return; dots[k].setAttribute('cx', x(i)); dots[k].setAttribute('cy', y(r.months[i].end)); dots[k].setAttribute('visibility', 'visible'); });
    const row = (cls, r, label) => el('div', { className: 'tip-row' }, el('i', { className: `key ${cls}` }), el('strong', { textContent: say(r.months[i].end) }), el('span', { textContent: label }));
    tip.replaceChildren(el('b', { textContent: C.monthName(a.months[i].month) }), row('plan', a, 'your plan'), ...(changed ? [row('what', b, 'what if')] : []));
    tip.hidden = false; const w = tip.offsetWidth; tip.style.left = `${Math.min(Math.max(0, x(i) < W / 2 ? x(i) + 12 : x(i) - w - 12), W - w)}px`;
  };
  const hide = () => { at = -1; tip.hidden = true; for (const e of [cross, ...dots]) e.setAttribute('visibility', 'hidden'); };
  const near = (e) => { const r = g.getBoundingClientRect(); return Math.max(0, Math.min(11, Math.floor((((e.clientX - r.left) * W) / r.width - L) / ((W - L - R) / 12)))); };
  g.addEventListener('pointermove', (e) => show(near(e))); g.addEventListener('pointerdown', (e) => show(near(e))); g.addEventListener('pointerleave', hide); g.addEventListener('blur', hide); g.addEventListener('focus', () => show(at < 0 ? 0 : at));
  g.addEventListener('keydown', (e) => { if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); show(Math.max(0, Math.min(11, at + (e.key === 'ArrowRight' ? 1 : -1)))); } else if (e.key === 'Escape') hide(); });
  hide(); $('chart').replaceChildren(g);
}

function results() {
  const ch = change(), changed = ch.sales !== 0 || ch.costs !== 0, a = C.forecast(plan), b = C.forecast(plan, ch), shown = changed ? b : a;
  const [tone, head, sub] = verdict(shown); $('verdict').dataset.tone = tone; $('verdictIcon').textContent = { good: '✓', warn: '!', bad: '×' }[tone];
  $('verdictHead').textContent = head; $('verdictSub').textContent = (changed ? 'With your what-if: ' : '') + sub;
  $('endCash').textContent = say(shown.end); $('endLabel').textContent = `Cash at the end of ${C.monthName(shown.months[11].month)}`;
  const hasIn = a.months.some((m) => m.in > 0), cushion = C.salesCushion(plan, ch.costs);
  $('cushion').textContent = !hasIn ? 'No money in yet' : cushion === null ? 'None' : cushion === 100 ? 'All of it' : `${cushion}%`;
  $('cushionLabel').textContent = !hasIn ? 'Add money in to see how far it could fall' : cushion === null ? 'Cash already runs out with the money you expect' : 'of the money in your plan could be lost, every month, before cash runs out';
  $('salesOut').textContent = `${ch.sales > 0 ? '+' : ch.sales < 0 ? '\u2212' : ''}${Math.abs(ch.sales)}%`; $('costsOut').textContent = `${ch.costs > 0 ? '+' : ch.costs < 0 ? '\u2212' : ''}${Math.abs(ch.costs)}%`;
  $('resetWhat').hidden = !changed; $('whatKey').hidden = !changed; $('floorKey').hidden = plan.floor === 0; $('floorKeyText').textContent = `Safety line ${say(plan.floor)}`;
  drawChart(a, b, changed);
  $('tableTitle').textContent = changed ? 'Month by month, with your what-if' : 'Month by month';
  $('months').replaceChildren(...shown.months.map((m) => { const s = m.end < 0 ? 'Empty' : m.end < plan.floor ? 'Low' : 'OK'; const tr = el('tr', {}, el('th', { scope: 'row', textContent: C.monthName(m.month) }), el('td', { textContent: say(m.end), className: 'end-cash' }), el('td', { textContent: s, className: 'state' }), ...[m.in, m.out, m.net].map((v) => el('td', { textContent: say(v) }))); tr.dataset.tone = m.end < 0 ? 'bad' : m.end < plan.floor ? 'warn' : 'good'; return tr; }));
}

function lines() {
  const order = plan.lines.map((l, i) => [l, i]).sort((a, b) => (a[0].kind === b[0].kind ? a[1] - b[1] : a[0].kind === 'in' ? -1 : 1));
  $('lines').replaceChildren(...order.map(([l, i]) => {
    const when = l.every === 'once' ? C.monthName(l.from) : `${EVERY[l.every]}${l.from > plan.start ? `, from ${C.monthName(l.from)}` : ''}${l.to != null ? `, until ${C.monthName(l.to)}` : ''}`;
    const used = Array.from({ length: 12 }, (_, k) => k).some((k) => C.hits(l, plan.start + k));
    const edit = el('button', { type: 'button', textContent: 'Edit', className: 'text-button' }), del = el('button', { type: 'button', textContent: 'Remove', className: 'text-button' });
    edit.setAttribute('aria-label', `Edit ${l.name}`); del.setAttribute('aria-label', `Remove ${l.name}`);
    edit.onclick = () => { editing = i; form(l); $('name').focus(); };
    del.onclick = () => { own(); plan.lines.splice(i, 1); if (editing >= 0) { editing = -1; form(); } commit(); $('name').focus(); };
    return el('li', { className: l.kind }, el('div', {}, el('strong', { textContent: l.name }), el('small', { textContent: used ? when : `${when} (outside these twelve months)` })), el('span', { className: 'amt', textContent: `${l.kind === 'in' ? '+' : '\u2212'}${say(l.cents)}` }), el('div', { className: 'row-actions' }, edit, del));
  }));
  $('empty').hidden = plan.lines.length > 0;
}

function form(l) {
  $('name').value = l ? l.name : ''; $('amount').value = l ? C.money(l.cents) : ''; $('kind').value = l ? l.kind : $('kind').value; $('every').value = l ? l.every : 'month';
  monthOptions($('from'), plan.start, 12, l ? l.from : null); monthOptions($('to'), plan.start, 12, l ? l.to : null, 'No end');
  $('toField').hidden = $('every').value === 'once'; $('add').textContent = l ? 'Save change' : 'Add'; $('cancel').hidden = !l; $('formError').hidden = true;
}
function basics() { $('cash').value = C.money(plan.cash).replace('\u2212', '-'); $('floor').value = C.money(plan.floor); $('sign').value = plan.sign; monthOptions($('start'), THIS, 13, plan.start); }
function status() {
  $('badge').textContent = isExample ? 'Example' : 'Your plan'; $('badgeText').textContent = isExample ? 'An invented design studio. Change anything, or start empty with your own numbers.' : saved ? 'Saved in this browser only.' : 'This browser does not allow saving. The plan is gone when you close the page.';
  $('fresh').textContent = isExample ? 'Start with my numbers' : 'Clear my plan'; $('sample').hidden = isExample || plan.lines.length > 0;
}
// The example becomes the visitor's own plan at the first change.
function own() { isExample = false; }
function commit() { save(); status(); lines(); results(); }
function all() { basics(); form(); status(); lines(); results(); }

function basic(id, minus) {
  $(id).addEventListener('change', () => { const r = C.parseMoney($(id).value || '0', minus), bad = $(`${id}Error`); bad.hidden = !r.error; bad.textContent = r.error || ''; $(id).setAttribute('aria-invalid', String(!!r.error)); if (r.error) return; own(); plan[id] = r.cents; $(id).value = C.money(r.cents).replace('\u2212', '-'); commit(); });
}
basic('cash', true); basic('floor', false);
$('sign').addEventListener('change', () => { own(); plan.sign = $('sign').value; commit(); });
$('start').addEventListener('change', () => { own(); plan.start = Number($('start').value); editing = -1; form(); commit(); });
$('every').addEventListener('change', () => { $('toField').hidden = $('every').value === 'once'; });
for (const id of ['sales', 'costs']) $(id).addEventListener('input', results);
$('resetWhat').onclick = () => { $('sales').value = 0; $('costs').value = 0; results(); $('sales').focus(); };
$('cancel').onclick = () => { editing = -1; form(); $('name').focus(); };
$('lineForm').addEventListener('submit', (e) => {
  e.preventDefault(); const err = (t, id) => { $('formError').textContent = t; $('formError').hidden = false; $(id).focus(); };
  const r = C.parseMoney($('amount').value), name = $('name').value.trim(); if (!name) return err('Give it a name, such as Rent.', 'name'); if (r.error) return err(r.error, 'amount'); if (!r.cents) return err('The amount is zero.', 'amount');
  const every = $('every').value, from = Number($('from').value), to = every === 'once' || $('to').value === '' ? null : Number($('to').value);
  if (to != null && to < from) return err('The last month is before the first month.', 'to'); if (plan.lines.length >= 200 && editing < 0) return err('This tool holds 200 lines.', 'name');
  own(); const l = { name, kind: $('kind').value, cents: r.cents, every, from, to }; if (editing >= 0) plan.lines[editing] = l; else plan.lines.push(l);
  editing = -1; form(); commit(); $('name').focus();
});
let armed = 0;
$('fresh').onclick = () => {
  if (!isExample && !armed) { $('fresh').textContent = 'Press again to clear'; armed = setTimeout(() => { armed = 0; status(); }, 4000); return; }
  clearTimeout(armed); armed = 0; plan = { cash: 0, floor: 0, start: THIS, sign: plan.sign, lines: [] }; isExample = false; editing = -1; $('sales').value = 0; $('costs').value = 0; try { localStorage.removeItem(KEY); } catch { /* nothing saved */ } all(); $('cash').focus(); $('cash').select();
};
// Offered only while the plan has no lines, so the example can never replace someone's own plan.
$('sample').onclick = () => { plan = example(); isExample = true; editing = -1; all(); };
$('csv').onclick = () => { const url = URL.createObjectURL(new Blob([C.toCsv(C.forecast(plan, change()))], { type: 'text/csv' })), a = el('a', { href: url, download: 'cash-runway.csv' }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 2000); };
let t = 0, wide = innerWidth; addEventListener('resize', () => { if (innerWidth === wide) return; wide = innerWidth; clearTimeout(t); t = setTimeout(results, 120); }); // a phone's address bar changes only the height
all();
