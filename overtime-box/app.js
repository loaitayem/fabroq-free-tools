/* (c) 2026 FABROQ LLC. Terms of use: https://loaitayem.github.io/fabroq-free-tools/terms/ */
import { money, weeks, check, worth, CAP } from './rule.js';
const $ = id => document.getElementById(id), usd = c => (c / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }), D = c => '$' + usd(c);
const el = (t, cls, ...kids) => { const e = document.createElement(t); if (cls) e.className = cls; e.append(...kids.filter(k => k !== null && k !== undefined)); return e };
const FIELDS = ['a15', 'a20', 'box', 'half'];

// What was done to get the printed number, told as a likely cause
const WHY = {
  whole: 'It’s the same as all your overtime pay. Only the extra half belongs there.',
  whole15: 'It’s the same as your whole time-and-a-half line. Only the extra half belongs there, a third of it.',
  half: 'It’s half of your overtime line. The extra half is a third of time-and-a-half pay, not half of it.',
  halves: 'It’s half of both overtime lines. Right would be a third of the time-and-a-half pay and a quarter of the double time.',
  'double-half': 'It fits if the whole double-time extra was counted. Federal law only asks for time and a half, so half of that extra stays out.',
  'double-half-only': 'It’s half of your double-time pay. Federal law only asks for time and a half, so a quarter counts.',
  'third-all': 'It’s a third of both lines together. A third is right for time and a half. For double time it’s a quarter.',
  'third-double': 'It’s a third of your double-time pay. For double time it’s a quarter.',
  'no-double': 'It’s what you get when the double time is left out. The part of it that federal law asks for counts too.',
  'only-double': 'It’s what you get from the double time alone. The time-and-a-half line seems to be missing.',
  'no-half': 'It’s what you get without the lines that hold only the extra half. Those lines count in full.',
  'only-half': 'It’s the same as the lines that hold only the extra half. The other overtime seems to be missing.',
  straight: 'It’s the ordinary part of your overtime pay. The other part, the extra, is what belongs there.',
  twice: 'It’s what you get when the extra half is taken out twice: a third, and then a third of that again.',
  quarter: 'It’s a quarter of your overtime pay. A quarter is right for double time only. For time and a half it’s a third.',
  cap: 'It’s exactly $12,500.00, the most one person can take off. That limit is for your tax return. Box 12 should show the full amount.',
  cap2: 'It’s exactly $25,000.00, the most a couple can take off. That limit is for your tax return. Box 12 should show the full amount.',
  'every-hour': 'It’s what you get when every overtime hour is counted, also the ones in weeks of 40 hours or less. Only hours past 40 in a week count.',
  'third-half': 'It’s a third of the line that holds only the extra half. That line counts in full.',
};

function read() {
  const v = {}, bad = [];
  for (const id of FIELDS) { v[id] = money($(id).value); const wrong = Number.isNaN(v[id]); $(id).setAttribute('aria-invalid', wrong); if (wrong) { bad.push($(id).value); v[id] = null } }
  v.start = document.querySelector('[name=start]:checked').value;
  const free = v.start === 'other' || v.start === 'unsure'; $('weekly').hidden = !free;
  const w = free ? weeks($('weeks').value) : { list: [], bad: [] }; v.list = w.list;
  $('bad').textContent = bad.length ? `“${bad[0]}” isn’t an amount I can read. Write it like 11,700.00.` : '';
  $('badweeks').textContent = w.bad.length ? (w.bad[0].why === 'rate' ? `Line ${w.bad[0].line} has no hourly rate. Put it after the hours, like “46 24.00”.` : `I can’t read line ${w.bad[0].line}: “${w.bad[0].text.slice(0, 50)}”. Write hours, then the rate, like “46 24.00”.`) : '';
  const long = w.list.findIndex(x => x.hours > 80); if (long >= 0 && !w.bad.length) $('badweeks').textContent = `One line has ${w.list[long].hours} hours. If your pay stub covers two weeks, write each week on its own line.`;
  v.tips = $('tips').checked; return { v, stop: bad.length + w.bad.length > 0 };
}

function parts(v, s, c) {
  const rows = [], row = (a, b, c) => rows.push(el('tr', '', el('td', '', a), el('td', 'n', b), el('td', 'n', c)));
  if (s.kind === 'weeks') { row('Weeks you typed', String(s.count), ''); row('Weeks over 40 hours', String(s.over), usd(s.sum)); if (s.capped && !c?.value) row('The extra half on your pay stub, the most that can count', '', usd(s.value)) }
  else {
    if (v.a15) row('Time and a half, a third of it', usd(v.a15), usd(v.a15 / 3));
    if (v.a20) row('Double time, a quarter of it', usd(v.a20), usd(v.a20 / 4));
    if (v.half) row('Lines with only the extra half, all of it', usd(v.half), usd(v.half));
  }
  const sum = el('tr', 'sum', el('td', '', s.kind === 'most' ? 'At most' : 'Next to TT'), el('td', 'n', ''), el('td', 'n', usd(c.value ?? s.value)));
  return el('table', '', el('caption', '', 'How it’s counted'), el('tbody', '', ...rows, sum));
}

function head(c) {
  const V = D(c.should.value), g = D(Math.abs(c.gap || 0)), most = c.should.kind === 'most', weekly = c.should.kind === 'weeks';
  if (c.part && (c.say === 'right' || c.say === 'close')) return c.say === 'right' ? 'It fits the weeks you typed so far.' : `It’s ${g} off the weeks you typed so far.`;
  if (c.part) return `${c.should.count === 1 ? 'One week gives' : c.should.count + ' weeks give'} ${V} so far.`;
  return { ahead: most ? `At most ${V} belongs next to TT.` : `About ${V} belongs next to TT.`, right: most ? 'Every overtime hour was counted. That may be too much.' : c.should.kind === 'weeks' ? 'It’s right.' : 'It matches your pay stub.', close: `It’s ${g} off. That’s close enough.`, none: `There’s nothing next to TT. Your ${weekly ? 'weeks' : 'overtime lines'} give about ${V}.`, 'none-maybe': 'It’s empty. For some jobs that’s right.', depends: c.why[0] === 'no-double' || !c.box ? `Your double time, ${D(c.should.value - c.box)}, isn’t in it.` : 'It could be right. It depends on your double time.', above: `It’s ${g} more than your ${weekly ? 'weeks' : 'overtime lines'} give.`, low: weekly || c.cap ? `It looks ${g} too low.` : `It’s ${g} less than your overtime lines give.`, high: `It looks ${g} too high.`, 'below-most': c.why.length ? 'It stops at the tax limit, and it shouldn’t.' : 'It could be right. Your weeks would tell.' }[c.say];
}

function money4(c) { // what the gap is worth
  const The = c.should.kind === 'weeks' && c.say === 'low' || c.cap ? 'The missing part is' : 'If it’s a mistake, the missing part is', w = worth(c.should.value, c.box), at = x => `${D(Math.round(x * .12))} if you’re in the 12% bracket, ${D(Math.round(x * .22))} in the 22% one`;
  const tail = ' That’s if no other W-2 of yours has overtime on it. Above an income of $150,000, or $300,000 on a joint return, it’s less.';
  if (w.alone === 0 && w.joint === 0) return 'It won’t change your tax. You’re past the most that can be taken off either way. Still, the box should be right.';
  if (w.alone === 0) return `If you file alone it won’t change your tax: ${D(CAP)} is the most that counts. On a joint return the missing part is worth about ${at(w.joint)}.${tail}`;
  return w.alone === w.joint ? `${The} worth about ${at(w.alone)}.${tail}` : `If you file alone, the missing part is worth about ${at(w.alone)}. It’s more on a joint return.${tail}`;
}

// Whose W-2 can be empty, or lower than the stub's lines, and still right
const EXEMPT = 'your job is exempt from federal overtime, even if you were paid extra. That goes for most salaried managers and professionals, teachers, many truck, rail and airline jobs, and some farm and seasonal work';
const short = v => v.start === 'eighty' ? 'for hours within 8 a day and 80 in two weeks' : 'in weeks where you worked 40 hours or less';
const paidOff = v => v.start === 'eighty' ? 'A holiday or a day off can do that.' : 'Vacation, sick and holiday hours can do that: you’re paid overtime, but they don’t count towards the 40.';

function tipped(slip, p) { // the stub's line shows the lower wage, so no number from here
  slip.append(el('h2', '', 'With tips, these lines aren’t enough.'));
  p('If your employer counts tips towards the minimum wage, overtime is worked out from the full minimum wage, not from the lower wage on your stub. The extra half is then more than a third of your overtime line, so a W-2 number that looks high can be right.');
  p('It’s at least half the minimum wage for each hour past 40 in a week. At the federal $7.25, 200 such hours give $725.00. If your state’s minimum is higher, ask payroll which one they used.');
  p('Do they pay you the full minimum wage or more before tips? Then untick the box, and the lines are enough.');
}

function letter(v, c) {
  const s = c.should, V = D(s.value), B = D(c.box || 0), from = s.kind === 'weeks' ? 'From my hours' : 'From my last pay stub', lines = [];
  if (s.kind === 'weeks') lines.push(`I went through ${s.count} weeks. ${s.over} of them had more than 40 hours worked. Half the regular rate for the hours past 40 comes to ${D(s.sum)}.${s.capped ? ` My pay stub shows ${V} for the extra half, so I used that.` : ''}`);
  else {
    if (v.a15) lines.push(`Overtime at time and a half: ${D(v.a15)}. The extra half is a third: ${D(v.a15 / 3)}.`);
    if (v.a20) lines.push(`Double time: ${D(v.a20)}. The part federal law requires is a quarter: ${D(v.a20 / 4)}.`);
    if (v.half) lines.push(`Lines with only the extra half: ${D(v.half)}.`);
  }
  const body = lines.join('\n');
  if (c.say === 'ahead') return `Hello,\n\nCould you tell me which number will be on my 2026 W-2 in box 12, code TT (qualified overtime)?\n\n${s.kind === 'weeks' ? 'From my hours' : 'From the year-to-date column of my last pay stub'} I get ${s.kind === 'most' ? 'at most' : 'about'} ${V}:\n\n${body}\n\nI can only deduct what is printed there, so I’d like to sort out any difference before the W-2s go out.\n\nThank you`;
  const q = { whole: 'The number equals my full overtime pay. Was the extra half taken out?', whole15: 'The number equals my full time-and-a-half pay. Was the extra half taken out?', half: 'The number is half of that pay. Should it be a third?', halves: 'The number is half of that pay. Should it be a third, and a quarter of the double time?', 'no-double': 'The number matches if the double time was left out. Is that what happened?', 'only-double': 'The number matches the double time alone. Was the time-and-a-half line left out?', 'no-half': 'The number matches if the premium-only lines were left out. Is that what happened?', 'only-half': 'The number matches the premium-only lines alone. Was the other overtime left out?', twice: 'The number matches if the extra half was taken out twice. Is that what happened?', quarter: 'The number is a quarter of all my overtime pay. For time and a half it should be a third.', cap: 'The number is exactly $12,500. That limit applies on my tax return. The IRS says box 12 has to show the full amount (question 10).', cap2: 'The number is exactly $25,000. That limit applies on a tax return. The IRS says box 12 has to show the full amount (question 10).', 'third-half': 'The number is a third of the premium-only line. Was a third taken out of a line that was already only the extra half?', 'double-half-only': 'The number is half of my double time. Should it be a quarter?', 'third-double': 'The number is a third of my double time. Should it be a quarter?', 'every-hour': 'The number matches if hours in weeks of 40 or less were counted too. Is that what happened?', 'third-all': 'The number is a third of both lines. For double time it should be a quarter.', 'double-half': 'The number matches if the whole double-time extra was counted. Federal law requires only half of it.', straight: 'The number matches the ordinary part of the overtime pay. Was that part used by mistake?' }[c.why[0]] || 'Could you tell me how the number was worked out?';
  return `Hello,\n\n${c.box ? `Box 12 of my 2026 W-2 shows ${B} with code TT (qualified overtime). ${from} I get ${s.kind === 'most' ? 'at most' : 'about'} ${V}:` : `My 2026 W-2 has no amount with code TT (qualified overtime) in box 12. ${from} I get ${s.kind === 'most' ? 'at most' : 'about'} ${V}:`}\n\n${body}\n\n${c.box ? q : 'Could you tell me why it was left out?'}\n\nIf it needs correcting, please send me a W-2c. ${c.gap < 0 ? 'I can only deduct what is printed in that box' : 'I may only deduct the qualified overtime I was really paid'} (IRS fact sheet FS-2026-13, questions 11, ${c.gap < 0 ? '20 and 22' : 'and 21'}).\n\nThank you`.replace('questions 11, and 21', 'questions 11 and 21');
}

function draw() {
  const { v, stop } = read(), out = $('out'); const typed = [...document.querySelectorAll('#ask input[inputmode],#ask textarea')].some(i => i.value); $('clear').hidden = !typed; $('try').hidden = typed;
  const any = v.a15 || v.a20 || v.half || v.list.length; if (stop || !any) { out.replaceChildren(); return }
  const note = text => { const b = el('button', '', 'Copy'); b.type = 'button'; const pre = el('div', 'letter', text);
    b.onclick = async () => { try { await navigator.clipboard.writeText(text); b.textContent = 'Copied' } catch { getSelection().selectAllChildren(pre); b.textContent = 'Selected, now copy it' } setTimeout(() => b.textContent = 'Copy', 2500) }; return [pre, b] };
  if (v.tips) { const slip = el('div', 'slip'); tipped(slip, t => slip.append(el('p', '', t))); slip.append(el('h3', '', 'To find out, write this to payroll'), ...note(`Hello,\n\n${v.box ? `Box 12 of my 2026 W-2 shows ${D(v.box)} with code TT (qualified overtime).` : v.box === 0 ? 'My 2026 W-2 has no amount with code TT (qualified overtime) in box 12.' : 'I’d like to check the qualified overtime in box 12, code TT, of my 2026 W-2.'} I’m paid with a tip credit. Could you tell me how many overtime hours you counted, and which regular rate you used for them?\n\nThank you`)); out.replaceChildren(slip); return }
  const x = { a15: v.a15 || 0, a20: v.a20 || 0, half: v.half || 0, start: v.start, list: v.list }, c = check(x, v.box), s = c.should, slip = el('div', 'slip'); c.part = s.kind === 'weeks' && ['high', 'above', 'right', 'close'].includes(c.say) && !$('all').checked; c.cap = /^cap/.test(c.why[0] || '');
  const open = !c.cap && s.kind === 'lines'; // the stub's lines alone can't settle it
  if (!s.value && !v.box) { slip.append(el('h2', '', 'Nothing belongs next to TT.'), el('p', '', 'None of these weeks has more than 40 hours worked. Overtime pay for a long day or a weekend can still be yours, but this deduction only covers hours past 40 in a week.')); out.replaceChildren(slip); return }
  slip.append(el('h2', '', head(c)));
  const pair = el('div', 'pair'), bx = (cls, cap, n, off) => el('div', 'box ' + cls, el('span', 'cap', cap), el('span', '', el('i', '', 'TT'), off ? el('u', '', n) : n));
  const off = !c.part && (c.say === 'high' || c.say === 'low' && !open);
  if (c.box !== null) pair.append(bx(off ? 'tt off' : 'tt', 'On your W-2', c.box ? usd(c.box) : 'nothing', off && c.box > 0));
  pair.append(bx('mine', s.kind === 'weeks' ? 'From your weeks' : s.kind === 'most' ? 'From your pay stub, at most' : 'From your pay stub', usd(c.value ?? s.value))); slip.append(pair);
  const p = t => slip.append(el('p', '', t));
  if (c.part && (c.say === 'right' || c.say === 'close')) p('The W-2 covers the whole year. If there are more weeks past 40 hours, it’s too low, so add them. If these are all your weeks with overtime pay, tick the box under them.');
  else if (c.part) p(`The W-2 covers the whole year, so add the other weeks. If these are all your weeks with overtime pay, tick the box under them.${c.why.includes('every-hour') ? ` One thing already: the W-2 number is what you get when every overtime hour on your pay stub is counted, also the ones in weeks of 40 hours or less. Those don’t belong in it.` : ''}`);
  else if (c.say !== 'depends') c.why.slice(0, 2).forEach((id, i) => p(i ? 'Or: ' + WHY[id][0].toLowerCase() + WHY[id].slice(1) : WHY[id]));
  if (c.why[0] === 'whole' && v.a15 && !v.a20) p('One exception: if your stub pays all hours at the ordinary rate and this line is only the extra on top, the number is right. Put the line under “Lines with only the extra half” to see.');
  if (/^double-half/.test(c.why[0] || '') && !c.part) p('One exception: if your stub pays all hours at the ordinary rate and the double-time line is only the extra on top, the number is right. Half of such a line counts. Put that half under “Lines with only the extra half” to see.');
  if (c.say === 'none') {
    p(`That’s right if ${EXEMPT}.${s.kind === 'lines' ? ` It’s also right if all of that overtime was paid ${short(v)}. ${paidOff(v)}` : ''}`);
    p('If not, the number is missing.');
  }
  if (c.say === 'low' && c.why.length && open) p(`Payroll may have made that mistake. But the number is right if ${v.a15 && !v.a20 && !v.half ? `about ${D(Math.min(-c.gap * 3, v.a15))}` : 'part'} of that overtime was paid ${short(v)}. ${paidOff(v)} Look at those ${v.start === 'eighty' ? 'days' : 'weeks'} before you ask.`);
  if (c.say === 'low' && !c.why.length && s.kind === 'weeks') p('I can’t tell what happened. Check that your lines hold only hours you worked, without vacation, sick and holiday hours. A paycheck from around New Year belongs to the year you were paid.');
  else if (c.say === 'low' && !c.why.length) p(`I can’t tell from these lines what happened. It may be honest. ${v.start === 'eighty' ? 'Holiday or vacation hours can hold extra pay that doesn’t count.' : 'Weeks with vacation, sick or holiday hours can hold overtime pay that doesn’t count, because only hours you worked count towards the 40.'} If you had two rates of pay, a third is only close. A paycheck from around New Year belongs to the year you were paid. Or some weeks are missing, for example from before a change of payroll company.`);
  if (c.say === 'depends') {
    const all = c.why[0] === 'no-double' || !c.box, line = v.start === 'eighty' ? 'within 8 hours a day and 80 in two weeks' : 'in weeks of 40 hours worked or less';
    p(all ? `The W-2 is right if the double time was for holidays or Sundays ${line}. It doesn’t count then.${c.box ? '' : ` It’s also right if ${EXEMPT}.`}` : `The W-2 is right if some of the double time was for holidays or Sundays ${line}. That part doesn’t count.`);
    p(`If you had already worked ${v.start === 'eighty' ? 'past those limits' : 'more than 40 hours in those weeks'}, ${all ? 'about' : 'up to'} ${D(-c.gap)} is missing. Look at the ${v.start === 'eighty' ? 'days' : 'weeks'} with double time before you ask.`);
    const other = c.why.find(id => id !== 'no-double'); if (other && !all) p('There’s another way to get this number. ' + WHY[other]);
  }
  if (c.say === 'above' && !c.part) {
    p('That can be right. If you got commission, a bonus or shift pay for your work, the law puts it into your hourly rate, and the extra half grows with it. That can be a lot. Two rates of pay in one week can raise it too. If you get tips, tick the box about tips.');
    p('Or your stub doesn’t show it all: payroll changed to another company during the year and the stub started again, or a line holds only the extra on top of ordinary pay. If it has a line such as “overtime adjustment”, type it under “Lines with only the extra half”.');
    p(`If none of that fits${s.kind === 'weeks' ? ' and your weeks are complete' : ' and you only got one hourly rate'}, the number is too high. Then ask.`);
  }
  if (c.say === 'high' && !s.value && !c.why.length && !c.part) p('None of the weeks you typed has more than 40 hours worked, so nothing should be there.');
  if (c.say === 'right' && s.kind === 'weeks' && !c.part) p('The number on your W-2 follows from your weeks. Use it as it is.');
  if (c.say === 'right' && s.kind === 'lines') p(v.start === 'eighty' ? 'You can use it, unless some of that overtime was paid for hours within 8 a day and 80 in two weeks, for example on a holiday. That part shouldn’t be in it.' : 'You can use it, unless some of that overtime was paid in a week where you worked 40 hours or less. That happens when vacation, sick or holiday hours count towards the 40. That part shouldn’t be in it, even if the W-2 says so.');
  if (c.say === 'right' && s.kind === 'lines') p('If you get tips, tick the box about tips first. These lines aren’t enough then.');
  if (c.say === 'close' && !c.part) p('Rounding in every week, or a paycheck around New Year, can do this. It isn’t worth a letter.');
  if (s.kind === 'most') p((c.say === 'none-maybe' ? `At most ${D(s.value)} could belong there. ` : '') + 'Only hours past 40 in a week count. Pay for a long day, a weekend or a holiday in a shorter week stays out, so the true number may be lower. Put your weeks in above to get it.');
  if (c.say === 'ahead' && s.kind !== 'most') p('Your employer has to give you the W-2 by February 1, 2027. A wrong number is easier to fix before it’s printed, so it’s worth asking now. If your job is exempt from federal overtime, nothing will be there.');
  if (['low', 'none'].includes(c.say)) p(money4(c) + ' You can’t add it yourself: the IRS only accepts what’s printed on the W-2, or on a corrected one, the W-2c.');
  if (c.say === 'high' && !c.part) p((c.why.length && s.kind !== 'weeks' ? 'Commission, a bonus or tips can raise the number too, so ask first if you got any. With tips, tick the box about tips. It can also be right if payroll changed during the year and the stub started again. If you only got your hourly pay and the stub covers the whole year, don’t' : 'Don’t') + ' use the number as it is. The IRS only lets you count the extra half you were really paid, even if the W-2 shows more.');
  const ask = (['low', 'high', 'none', 'depends', 'above'].includes(c.say) && !c.part) || c.say === 'ahead' || (c.say === 'below-most' && c.why.length);
  if (s.kind === 'weeks' && s.count < 45 && c.say === 'ahead') p('That’s from the weeks you typed. The W-2 covers every week paid in 2026.');
  if (s.capped && c.say === 'ahead') p('Your weeks give more than the extra half on your pay stub. Shift pay or a bonus can do that. If the stub has a line for it, such as “overtime adjustment”, type it under “Lines with only the extra half”.');
  slip.append(parts(v, s, c));
  if (ask) {
    const those = v.start === 'eighty' ? 'If those hours were past the limits, write this to payroll' : 'If those weeks were over 40 hours, write this to payroll';
    slip.append(el('h3', '', c.say === 'depends' || c.say === 'low' && c.why.length && open ? those : c.say === 'none' ? 'If it’s missing, write this to payroll' : c.say === 'above' ? 'To find out, write this to payroll' : c.say === 'ahead' ? 'Ask payroll before it’s printed' : 'What to write to payroll'), ...note(letter(v, c)));
  }
  out.replaceChildren(slip);
}

let t; $('ask').addEventListener('input', () => { clearTimeout(t); t = setTimeout(draw, 250) }); $('ask').addEventListener('submit', e => e.preventDefault());
const put = o => { for (const i of document.querySelectorAll('#ask input[inputmode],#ask textarea')) i.value = o[i.id] || ''; $('all').checked = $('tips').checked = false; document.querySelector(`[name=start][value=${o.start || 'forty'}]`).checked = true; draw() };
$('try').onclick = () => { put({ a15: '11,700.00', box: '1,300.00' }); $('out').prepend(el('p', 'note', 'This is an invented worker. Clear it and type your own numbers.')); $('out').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth', block: 'nearest' }) };
$('clear').onclick = () => { put({}); $('a15').focus() };
draw();
