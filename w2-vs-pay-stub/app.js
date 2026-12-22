import { YEARS, OFF, cap, careCap, usd, money, estimate } from './calc.js';
const $ = id => document.getElementById(id), el = (t, c, ...k) => { const e = document.createElement(t); if (c) e.className = c; e.append(...k.filter(x => x !== null && x !== undefined && x !== '')); return e };
const and = a => a.length < 2 ? a.join('') : a.length === 2 ? a.join(' and ') : a.slice(0, -1).join(', ') + ' and ' + a.at(-1);
const NAME = { gross: 'gross pay', ret: 'retirement savings before tax', health: 'health, dental and vision premiums', hsa: 'HSA deductions', fsa: 'health FSA deductions', care: 'dependent care FSA deductions', ride: 'parking or transit deductions', untaxed: 'other untaxed pay included in your gross pay', life: 'employer-paid taxable life insurance', one: 'box 1', three: 'box 3', five: 'box 5', tips: 'box 7' };
const STUB = ['gross', 'ret', 'health', 'hsa', 'fsa', 'care', 'ride', 'untaxed', 'life'], BOX = ['one', 'three', 'five', 'tips'], up = s => s[0].toUpperCase() + s.slice(1);

function read() {
  const v = {}, bad = [];
  for (const k of [...STUB, ...BOX]) { const x = money($(k).value); if (x === false) bad.push(/^\$? ?[-−–(]/.test($(k).value.trim()) ? `Type the amount for ${NAME[k]} as a positive number, without a minus sign or parentheses.` : `I can’t read the amount for ${NAME[k]}. Type it like 2,640.00.`); v[k] = x }
  return { v, bad };
}
function draw() {
  const { v, bad } = read(), out = $('out'), year = +$('year').value, some = BOX.some(k => v[k]) || ['one', 'three', 'five'].some(k => v[k] === 0), any = [...STUB, ...BOX, 'year'].some(k => $(k).value.trim());
  $('lifebox').hidden = !v.life; $('clear').hidden = !any;
  out.replaceChildren(); $('bad').textContent = bad.join(' ');
  if (bad.length || !any) return;
  const need = [v.gross === null ? 'your gross pay' : '', year ? '' : 'the tax year'].filter(Boolean), more = [v.gross === 0 ? 'Enter a gross pay amount above $0.' : '', v.tips && v.three === null ? 'To compare box 7, enter box 3 too.' : '', v.life && !$('lifein').value ? 'Choose Yes or No for the life insurance question.' : ''].filter(Boolean);
  if (need.length || !some || more.length) { out.append(el('p', 'note', [...(need.length || !some ? [`To see the comparison, enter ${and(need)}${need.length && !some ? ', then ' : ''}${some ? '' : 'box 1, box 3 or box 5 from your W-2'}.`] : []), ...more].join(' '))); return }
  const s = Object.fromEntries(STUB.map(k => [k, v[k] || 0])); s.lifeIn = $('lifein').value === 'yes';
  const e = estimate(s, year);
  if (e.one < 0 || e.five < 0) { out.append(el('p', 'flag', 'The amounts to subtract come to more than your gross pay. Check whether you typed an amount twice, or used the amount for a single check as your gross pay.')); return }
  const rows = [v.one === null ? null : ['Box 1', v.one, e.one], v.three === null ? null : [v.tips ? 'Boxes 3 and 7 together' : 'Box 3', v.three + (v.tips || 0), e.three, e.capped], v.five === null ? null : ['Box 5', v.five, e.five]].filter(Boolean).map(([name, w, x, lim]) => ({ name, w, x, lim, d: w - x, off: Math.abs(w - x) > 100 })), off = rows.filter(r => r.off);
  const slip = el('div', 'slip', el('h2', '', off.length ? `${up(and(off.map(r => r.name.replace(/^Box/, 'box'))))} ${off.length === 1 && off[0].name !== 'Boxes 3 and 7 together' ? 'differs' : 'differ'} from the estimate` : 'Each W-2 amount you entered is within $1 of the estimate'));
  slip.append(el('div', 'paper', el('table', 'cmp', el('thead', '', el('tr', '', el('td', '', ''), el('th', 'n', 'Your W-2'), el('th', 'n', 'Estimate'), el('th', 'n', 'Difference'))), el('tbody', '', ...rows.map(r => el('tr', r.off ? 'whole odd' : 'whole', el('th', '', r.name), el('td', 'n', usd(r.w)), el('td', 'n', usd(r.x)), el('td', 'n', r.d > 0 ? '+' + usd(r.d) : usd(r.d))))))));
  for (const r of off) {
    const same = STUB.slice(1).filter(k => s[k] && s[k] === Math.abs(r.d)).map(k => NAME[k]);
    slip.append(el('p', '', `${r.name} on your W-2 ${r.name.startsWith('Boxes') ? 'come to' : 'is'} ${usd(Math.abs(r.d))} ${r.d > 0 ? 'more' : 'less'} than the estimate.${same.length === 1 ? ` That is exactly the amount you entered for ${same[0]}, so ask payroll how that amount was counted.` : same.length ? ` You entered that same amount ${and(same.map(x => 'for ' + x))}, so ask payroll how each one was counted.` : ''}`));
  }
  // how the estimate is made, line by line
  const line = (sign, name, c, cls = '') => el('tr', cls, el('th', '', `${sign}${sign ? ' ' : ''}${name}`), el('td', 'n', usd(c))), body = [line('', 'Gross pay', s.gross)];
  if (e.add) body.push(line('+', 'Employer-paid taxable life insurance', e.add));
  for (const k of OFF) if (s[k]) body.push(line('−', k === 'care' && s.care > e.care ? `Dependent care FSA deductions, up to the ${usd(careCap(year))} limit for ${year}` : up(NAME[k]), k === 'care' ? e.care : s[k]));
  body.push(line('=', 'Estimate for box 5', e.five, 'sum'), line('=', e.capped ? `Estimate for boxes 3 and 7: the ${year} limit for Social Security` : 'Estimate for boxes 3 and 7', e.three, 'sum'));
  body.push(line('', 'From the box 5 estimate', e.five)); if (s.ret) body.push(line('−', up(NAME.ret), s.ret)); body.push(line('=', 'Estimate for box 1', e.one, 'sum'));
  slip.append(el('h3', '', 'How the estimate is worked out'), el('div', 'paper', el('table', '', el('tbody', '', ...body))));
  if (s.life && s.lifeIn) slip.append(el('p', 'note', 'Your life insurance amount is already in your gross pay, so it isn’t added again.'));
  if (off.length) {
    const used = STUB.filter(k => s[k]).map(k => `${NAME[k].replace('your gross pay', 'my gross pay')} ${usd(s[k])}${k === 'life' ? s.lifeIn ? ' (already in my gross pay)' : ' (not in my gross pay)' : k === 'care' && s.care > e.care ? ` (counted up to the ${usd(e.care)} limit)` : ''}`);
    const text = `Hello,\n\nI compared my ${year} W-2 with my last pay stub of the year.\n\n${off.map(r => `${r.name} on my W-2 ${r.name.startsWith('Boxes') ? 'come to' : 'is'} ${usd(r.w)}. From my stub I get ${usd(r.x)}${r.lim ? `, the Social Security limit for ${year}` : ''}, so the W-2 is ${usd(Math.abs(r.d))} ${r.d > 0 ? 'higher' : 'lower'}.`).join('\n')}\n\nThe year-to-date amounts I used are: ${used.join('; ')}.\n\nCould you tell me what makes up the difference?\n\nThank you.`;
    const pre = el('p', 'letter', text), b = el('button', '', 'Copy the question'); b.type = 'button';
    b.onclick = async () => { try { await navigator.clipboard.writeText(text); b.textContent = 'Copied' } catch { getSelection().selectAllChildren(pre); b.textContent = 'The text is selected, ready to copy' } };
    slip.append(el('h3', '', 'A question you can send to payroll'), pre, b);
  }
  out.append(slip);
}
for (const y of YEARS) $('year').append(el('option', '', String(y)));
let timer; $('ask').addEventListener('input', e => { clearTimeout(timer); if (e.target.tagName === 'SELECT') draw(); else timer = setTimeout(draw, 250) }); $('ask').addEventListener('submit', e => { e.preventDefault(); draw() });
const put = o => { for (const k of [...STUB, ...BOX, 'year', 'lifein']) $(k).value = o[k] || ''; $('eg').hidden = !o.eg; draw() };
$('try').onclick = () => { put({ eg: true, gross: '72,000.00', ret: '5,880.00', health: '2,640.00', hsa: '500.00', year: '2025', one: '65,620.00', three: '68,860.00', five: '68,860.00' }); $('out').scrollIntoView({ block: 'start' }) };
$('clear').onclick = () => { put({}); $('gross').focus() };
$('ask').addEventListener('input', () => { $('eg').hidden = true });
draw();
