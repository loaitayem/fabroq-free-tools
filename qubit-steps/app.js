// Qubit Steps: draws the puzzle. The two-qubit arithmetic and the puzzles are in core.js.
(function () {
  const Q = window.QubitSteps, L = Q.LEVELS;
  const $ = id => document.getElementById(id);
  const KETS = ['00', '01', '10', '11'];
  const MOST = 12;
  const ARROWS_FROM = 2; // puzzles 1 and 2 have no arrows to compare
  const MEANS = {
    X: 'swaps 0 and 1.',
    H: 'turns a definite 0 or 1 into a coin toss. A second H right after it undoes that.',
    Z: 'turns the arrow halfway round wherever this qubit is 1.',
    S: 'gives the arrow a quarter turn counterclockwise wherever this qubit is 1.',
    CNOT: 'q0→q1 flips q1 wherever q0 is 1. The other CNOT works the opposite way.',
  };
  let solved = {}, level = 0, gates = [], runs = null;
  const readSaved = key => { try { return localStorage.getItem(key); } catch (e) { return null; } };
  const save = () => { try { localStorage.setItem('qubit-steps-solved', JSON.stringify(solved)); localStorage.setItem('qubit-steps-level', String(level)); } catch (e) { /* private window: play goes on unsaved */ } };
  try {
    const kept = JSON.parse(readSaved('qubit-steps-solved') || '{}');
    L.forEach((lv, i) => { const n = kept && kept[i]; if (Number.isInteger(n) && n >= lv.par && n <= MOST) solved[i] = n; });
  } catch (e) { solved = {}; }
  const at = parseInt(readSaved('qubit-steps-level'), 10);
  if (at >= 0 && at < L.length) level = at;

  function make(tag, attrs, parent, text) {
    const svg = /^(svg|g|line|circle|rect|path|text|title)$/.test(tag);
    const e = svg ? document.createElementNS('http://www.w3.org/2000/svg', tag) : document.createElement(tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (text !== undefined) e.textContent = text;
    if (parent) parent.appendChild(e);
    return e;
  }

  const odds = (s, k) => s.re[k] ** 2 + s.im[k] ** 2;
  const turn = (s, k) => (Math.round(Math.atan2(s.im[k], s.re[k]) * 180 / Math.PI) + 360) % 360;
  const percent = p => `${Math.round(p * 1000) / 10}%`;
  const DIRECTION = { 0: 'right', 45: 'up and right', 90: 'up', 135: 'up and left', 180: 'left', 225: 'down and left', 270: 'down', 315: 'down and right' };
  const pointing = d => DIRECTION[d] || `at ${d} degrees`;

  // The bar's color follows the arrow: green right, blue up, rust left, ochre down.
  function color(d) {
    const stops = [[13, 107, 84], [43, 95, 168], [180, 69, 31], [138, 109, 0], [13, 107, 84]];
    const i = Math.floor(d / 90), t = (d % 90) / 90;
    return `rgb(${stops[i].map((v, k) => Math.round(v + (stops[i + 1][k] - v) * t)).join(',')})`;
  }

  function arrow(svg, cls, d, r) {
    const a = d * Math.PI / 180, p = (len, off) => `${(20 + len * Math.cos(a + off)).toFixed(1)} ${(20 - len * Math.sin(a + off)).toFixed(1)}`;
    const tail = p(r, Math.PI), tip = p(r, 0);
    make('path', { class: cls, d: `M${tail}L${tip}M${p(r * 0.62, 0.75)}L${tip}L${p(r * 0.62, -0.75)}` }, svg);
  }

  function drawAnswers(state) {
    const target = L[level].target, box = $('answers');
    if (!box.children.length) {
      KETS.forEach(ket => {
        const a = make('div', { class: 'answer', role: 'img' }, box);
        const well = make('div', { class: 'well' }, a);
        make('div', { class: 'now' }, well); make('div', { class: 'goal' }, well);
        make('div', { class: 'digits' }, a, ket); make('div', { class: 'odds' }, a);
      });
    }
    KETS.forEach((ket, k) => {
      const a = box.children[k], p = odds(state, k), g = odds(target, k);
      const has = p > 1e-9, wants = g > 1e-9, arrows = level >= ARROWS_FROM;
      const now = a.querySelector('.now'), goal = a.querySelector('.goal');
      now.style.height = `${p * 100}%`;
      if (has) now.style.backgroundColor = color(turn(state, k));
      goal.style.height = `${g * 100}%`; goal.hidden = !wants;
      a.querySelector('.odds').textContent = runs ? `${runs[k]} of 100` : percent(p);
      const old = a.querySelector('.dial'); if (old) old.remove();
      if (arrows) {
        const d = make('svg', { class: 'dial', viewBox: '0 0 40 40' }, a);
        make('circle', { class: 'ring', cx: 20, cy: 20, r: 18 }, d);
        if (wants) arrow(d, 'want', turn(target, k), 12);
        if (has) arrow(d, 'have', turn(state, k), 13);
      }
      let words = `Answer ${ket}: ${percent(p)} now, goal ${percent(g)}.`;
      if (arrows && has) words += ` Arrow points ${pointing(turn(state, k))}.`;
      if (arrows && wants) words += ` Goal arrow points ${pointing(turn(target, k))}.`;
      if (runs) words += ` Measured ${runs[k]} times in 100.`;
      a.setAttribute('aria-label', words);
    });
  }

  const pair = g => /^CX([01])([01])$/.exec(g);
  const say = g => { const c = pair(g); return c ? `CNOT from q${c[1]} to q${c[2]}` : `${g[0]} on q${g[1]}`; };

  function drawWires() {
    const box = $('wires'), step = 48, x0 = 62, y = [30, 86];
    const w = Math.max(box.clientWidth || 320, x0 + gates.length * step + 14);
    box.textContent = '';
    const svg = make('svg', { width: w, height: 116, viewBox: `0 0 ${w} 116` }, box);
    y.forEach((yy, q) => {
      make('text', { x: 0, y: yy + 5, 'font-size': 15, fill: '#48605b' }, svg, `q${q}`);
      make('text', { x: 30, y: yy + 7, 'font-size': 20, 'font-weight': 700, fill: '#142b28' }, svg, '0');
      make('line', { x1: 50, y1: yy, x2: w - 4, y2: yy, stroke: '#142b28', 'stroke-width': 1.5 }, svg);
    });
    gates.forEach((g, i) => {
      const x = x0 + i * step + 24, c = pair(g);
      const e = make('g', { class: 'placed', role: 'button', tabindex: 0, 'aria-label': `Remove gate ${i + 1}: ${say(g)}` }, svg);
      make('title', {}, e, 'Remove this gate');
      if (c) {
        const from = y[+c[1]], to = y[+c[2]];
        make('rect', { x: x - 22, y: 6, width: 44, height: 104, fill: 'transparent', stroke: 'none' }, e);
        make('line', { x1: x, y1: from, x2: x, y2: to, stroke: '#142b28', 'stroke-width': 2 }, e);
        make('circle', { cx: x, cy: from, r: 6, fill: '#142b28' }, e);
        make('circle', { class: 'ringed', cx: x, cy: to, r: 14, fill: '#fffef9', stroke: '#142b28', 'stroke-width': 2 }, e);
        make('path', { d: `M${x - 14} ${to}h28M${x} ${to - 14}v28`, stroke: '#142b28', 'stroke-width': 2 }, e);
      } else {
        const yy = y[+g[1]];
        make('rect', { x: x - 22, y: yy - 22, width: 44, height: 44, rx: 6, fill: '#fffef9', stroke: '#142b28', 'stroke-width': 2 }, e);
        make('text', { x, y: yy + 7, 'text-anchor': 'middle', 'font-size': 20, 'font-weight': 700, fill: '#142b28' }, e, g[0]);
      }
      const remove = () => { gates.splice(i, 1); changed(); $('wires').focus({ preventScroll: true }); };
      e.addEventListener('click', remove);
      e.addEventListener('keydown', ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); remove(); } });
    });
    box.scrollLeft = w;
  }

  function drawGates() {
    const allow = L[level].allow, box = $('gates'), means = $('means');
    box.textContent = ''; means.textContent = '';
    const rows = [['On q0', allow.filter(g => /^[A-Z]0$/.test(g))], ['On q1', allow.filter(g => /^[A-Z]1$/.test(g))], ['Both', allow.filter(g => pair(g))]];
    for (const [name, list] of rows) {
      if (!list.length) continue;
      make('span', { class: 'on' }, box, name);
      const row = make('div', { class: 'row' }, box);
      for (const g of list) {
        const c = pair(g), b = make('button', { type: 'button', 'aria-label': `Place ${say(g)}`, 'data-gate': g }, row, c ? `CNOT q${c[1]}→q${c[2]}` : g[0]);
        if (c) b.className = 'two';
        b.addEventListener('click', () => { if (gates.length < MOST) { gates.push(g); changed(); afterSolving(); } });
      }
    }
    for (const g of new Set(allow.map(a => pair(a) ? 'CNOT' : a[0]))) {
      const li = make('li', {}, means); make('b', {}, li, g); li.append(' ' + MEANS[g]);
    }
  }

  function drawDots() {
    const box = $('dots');
    box.textContent = '';
    L.forEach((lv, i) => {
      const best = solved[i] === lv.par;
      const b = make('button', { type: 'button', class: (best ? 'best' : solved[i] ? 'done' : '') + (i === level ? ' here' : ''), 'aria-label': `Puzzle ${i + 1}, ${lv.name}${best ? ', solved in the fewest gates' : solved[i] ? ', solved' : ''}` }, box, i + 1);
      if (i === level) b.setAttribute('aria-current', 'true');
      b.addEventListener('click', () => go(i));
    });
  }

  const count = n => `${n} gate${n === 1 ? '' : 's'}`;

  // The gate just pressed disappears when the puzzle is solved, so the keyboard goes on from the next step.
  function afterSolving() {
    if ($('won').hidden) return;
    const next = !$('go').hidden ? $('go') : !$('again').hidden ? $('again') : $('measure');
    next.focus({ preventScroll: true });
  }

  function changed() { runs = null; draw(); }

  function draw() {
    const lv = L[level], state = Q.run(gates), win = Q.matches(state, lv.target);
    const fits = KETS.every((_, k) => Math.abs(odds(state, k) - odds(lv.target, k)) < 1e-9);
    drawAnswers(state); drawWires();
    const full = gates.length >= MOST, held = full && $('gates').contains(document.activeElement);
    for (const b of $('gates').querySelectorAll('button')) b.disabled = full;
    if (held) $('undo').focus({ preventScroll: true });
    $('arrowkey').hidden = level < ARROWS_FROM;
    $('count').textContent = gates.length ? count(gates.length) : 'No gates yet';
    $('undo').disabled = $('clear').disabled = !gates.length;
    $('note').textContent = runs ? 'Each of the 100 runs started again from 00.'
      : win ? '' : fits ? 'The bars fit. An arrow still points the wrong way.'
      : gates.length >= MOST ? 'Twelve gates is the limit. Tap one to take it out.'
      : gates.length ? 'Tap a gate on a wire to take it out.' : `Both qubits start as 0. Fill the dashed boxes${level < ARROWS_FROM ? '' : ' and match the pale arrows'}.`;
    $('play').hidden = win; $('won').hidden = !win;
    if (win) {
      if (!solved[level] || gates.length < solved[level]) solved[level] = gates.length;
      save();
      const best = gates.length === lv.par, last = level === L.length - 1;
      $('wonhead').textContent = best ? `Solved with ${count(lv.par)}, the fewest possible.` : `Solved with ${count(gates.length)}. It can be done with ${lv.par}.`;
      $('learned').textContent = lv.learned;
      const turned = KETS.some((_, k) => odds(state, k) > 1e-9 && turn(state, k) !== turn(lv.target, k));
      $('same').hidden = !turned;
      $('same').textContent = !turned ? '' : KETS.filter((_, k) => odds(state, k) > 1e-9).length === 1 ? 'Your arrow doesn’t point the same way as the goal’s. With only one arrow, no measurement can tell the difference, so it counts.' : 'Your arrows are all turned by the same amount. No measurement can tell the difference, so it counts.';
      $('go').hidden = last; $('again').hidden = best; $('next').hidden = last && best;
    }
    const all = L.every((_, i) => solved[i]), fewest = L.filter((l, i) => solved[i] === l.par).length;
    $('end').hidden = !all;
    $('endtext').textContent = fewest === L.length ? 'Every one with the fewest gates possible.' : `${fewest} of them with the fewest gates possible. The pale green numbers below can still be done with fewer.`;
    $('code').textContent = Q.toQasm(gates);
    drawDots();
  }

  function go(i) {
    level = i; gates = []; runs = null; save();
    $('title').textContent = `${i + 1}. ${L[i].name}`;
    $('task').textContent = L[i].task;
    $('hint').textContent = L[i].hint; $('hint').hidden = true; $('hintbutton').hidden = false;
    drawGates(); draw();
    if (window.scrollY > 0) window.scrollTo(0, 0);
  }

  function measure() {
    const s = Q.run(gates); runs = [0, 0, 0, 0];
    for (let n = 0; n < 100; n++) {
      let r = Math.random(), k = 0;
      while (k < 3 && r >= odds(s, k)) { r -= odds(s, k); k++; }
      if (odds(s, k) < 1e-9) k = [0, 1, 2, 3].reduce((a, b) => odds(s, b) > odds(s, a) ? b : a); // a rounding leftover never shows an impossible answer
      runs[k]++;
    }
    draw();
  }

  function copyText(button, text) {
    const label = button.textContent, done = t => { button.textContent = t; setTimeout(() => { button.textContent = label; }, 1800); };
    if (button.dataset.busy) return;
    button.dataset.busy = '1'; setTimeout(() => { delete button.dataset.busy; }, 1900);
    if (navigator.clipboard) navigator.clipboard.writeText(text).then(() => done('Copied'), () => done('Your browser didn’t allow it'));
    else done('Your browser didn’t allow it');
  }

  $('undo').addEventListener('click', () => { gates.pop(); changed(); });
  $('clear').addEventListener('click', () => { gates = []; changed(); });
  $('again').addEventListener('click', () => { gates = []; changed(); });
  $('go').addEventListener('click', () => go(level + 1));
  $('measure').addEventListener('click', measure);
  $('hintbutton').addEventListener('click', () => { $('hint').hidden = false; $('hintbutton').hidden = true; });
  $('copy').addEventListener('click', () => copyText($('copy'), $('code').textContent));
  $('share').addEventListener('click', () => copyText($('share'), 'https://loaitayem.github.io/fabroq-free-tools/qubit-steps/'));
  let width = 0;
  window.addEventListener('resize', () => { if (window.innerWidth !== width) { width = window.innerWidth; drawWires(); } });
  go(level);
})();
