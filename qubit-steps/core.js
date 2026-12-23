// Qubit Steps: exact two-qubit state-vector simulator and level data.
// Basis index i = 2*b0 + b1, where b0 is qubit q[0] (top wire) and b1 is q[1].
(function (root) {
  const R = Math.SQRT1_2;
  const MASK = [2, 1];

  // 2x2 complex matrices as [re00, im00, re01, im01, re10, im10, re11, im11]
  const ONE = {
    H: [R, 0, R, 0, R, 0, -R, 0],
    X: [0, 0, 1, 0, 1, 0, 0, 0],
    Z: [1, 0, 0, 0, 0, 0, -1, 0],
    S: [1, 0, 0, 0, 0, 0, 0, 1],
    Y: [0, 0, 0, -1, 0, 1, 0, 0],
  };

  function start() {
    return { re: [1, 0, 0, 0], im: [0, 0, 0, 0] };
  }

  function apply(state, gate) {
    const re = state.re.slice(), im = state.im.slice();
    const cx = /^CX([01])([01])$/.exec(gate);
    if (cx) {
      const c = MASK[+cx[1]], t = MASK[+cx[2]];
      if (c === t) throw new Error('bad gate ' + gate);
      for (let i = 0; i < 4; i++) {
        if ((i & c) && !(i & t)) {
          const j = i | t;
          [re[i], re[j]] = [re[j], re[i]];
          [im[i], im[j]] = [im[j], im[i]];
        }
      }
      return { re, im };
    }
    const one = /^([HXZSY])([01])$/.exec(gate);
    if (!one) throw new Error('bad gate ' + gate);
    const m = ONE[one[1]], mask = MASK[+one[2]];
    for (let i = 0; i < 4; i++) {
      if (i & mask) continue;
      const j = i | mask;
      const ar = re[i], ai = im[i], br = re[j], bi = im[j];
      re[i] = m[0] * ar - m[1] * ai + m[2] * br - m[3] * bi;
      im[i] = m[0] * ai + m[1] * ar + m[2] * bi + m[3] * br;
      re[j] = m[4] * ar - m[5] * ai + m[6] * br - m[7] * bi;
      im[j] = m[4] * ai + m[5] * ar + m[6] * bi + m[7] * br;
    }
    return { re, im };
  }

  function run(gates) {
    return gates.reduce(apply, start());
  }

  // |<target|state>|^2, so a global phase does not count.
  function fidelity(state, target) {
    let r = 0, i = 0;
    for (let k = 0; k < 4; k++) {
      const tr = target.re[k], ti = target.im[k];
      r += tr * state.re[k] + ti * state.im[k];
      i += tr * state.im[k] - ti * state.re[k];
    }
    return r * r + i * i;
  }

  function matches(state, target) {
    return fidelity(state, target) > 0.9999;
  }

  // Target written as amplitudes for |00>, |01>, |10>, |11>; complex as [re, im].
  function T(list) {
    const re = [], im = [];
    let n = 0;
    for (const a of list) {
      const [x, y] = Array.isArray(a) ? a : [a, 0];
      re.push(x); im.push(y); n += x * x + y * y;
    }
    const s = 1 / Math.sqrt(n);
    return { re: re.map(v => v * s), im: im.map(v => v * s) };
  }

  const ALL1 = g => [g + '0', g + '1'];
  const CX = ['CX01', 'CX10'];

  const LEVELS = [
    { name: 'One flip', allow: ALL1('X'), par: 1, target: T([0, 0, 1, 0]), solution: ['X0'],
      task: 'Make every reading come out as 10.',
      hint: 'The first digit belongs to q0, the top wire.',
      learned: 'X swaps 0 and 1. Ordinary computers have the same gate and call it NOT.' },
    { name: 'Two flips', allow: ALL1('X'), par: 2, target: T([0, 0, 0, 1]), solution: ['X0', 'X1'],
      task: 'Make every reading come out as 11.',
      hint: 'Each wire needs its own gate.',
      learned: 'Each X changed only the digit of its own wire.' },
    { name: 'A fair coin', allow: [...ALL1('H'), ...ALL1('X')], par: 1, target: T([1, 0, 1, 0]), solution: ['H0'],
      task: 'Turn q0 into a coin toss: 00 half the time, 10 the other half.',
      hint: 'H is new here. Put it on the wire whose digit should change.',
      learned: 'After H, q0 has no fixed answer. Each reading gives 0 or 1 with even odds. Press “Measure 100 times” and see.' },
    { name: 'Two coins', allow: ALL1('H'), par: 2, target: T([1, 1, 1, 1]), solution: ['H0', 'H1'],
      task: 'Make all four answers equally likely.',
      hint: 'One coin toss gives two possible answers. Two tosses give four.',
      learned: 'These are two separate coin tosses. What q0 shows tells you nothing about q1.' },
    { name: 'The hidden sign', allow: [...ALL1('H'), ...ALL1('X')], par: 2, target: T([1, 0, -1, 0]), solution: ['X0', 'H0'],
      task: 'The same odds as the fair coin, but the arrow under 10 has to point left.',
      hint: 'H treats a 1 differently from a 0. Make the 1 first.',
      learned: 'A bar turns red when its arrow points left. Measure it 100 times, though, and the readings look like any fair coin. An arrow never shows up in a reading, but the next gates react to it.' },
    { name: 'Sign into a flip', allow: [...ALL1('H'), ...ALL1('Z')], par: 3, target: T([0, 0, 1, 0]), solution: ['H0', 'Z0', 'H0'],
      task: 'Make every reading come out as 10. This time there is no X.',
      hint: 'Z only turns an arrow. Try it between two H gates.',
      learned: 'H, Z, H does the job of X. The turned arrow made one answer cancel out and the other add up. Quantum programs rely on this.' },
    { name: 'Linked pair', allow: [...ALL1('H'), ...CX], par: 2, target: T([1, 0, 0, 1]), solution: ['H0', 'CX01'],
      task: 'Make the two qubits always agree: 00 half the time, 11 the other half.',
      hint: 'Toss one coin with H. Then let CNOT pass the result to the other wire.',
      learned: 'The two qubits are now entangled. Each one alone is a coin toss, yet the two always match. This is called a Bell pair.' },
    { name: 'Opposite pair', allow: [...ALL1('H'), ...ALL1('X'), ...CX], par: 3, target: T([0, 1, 1, 0]), solution: ['H0', 'CX01', 'X1'],
      task: 'Now make them always disagree: 01 half the time, 10 the other half.',
      hint: 'Build the linked pair again. Which gate turns “same” into “different”?',
      learned: 'A single X on either wire turns “always the same” into “always different”. This is a Bell pair too.' },
    { name: 'Quarter turn', allow: [...ALL1('H'), ...ALL1('S')], par: 2, target: T([1, 0, [0, 1], 0]), solution: ['H0', 'S0'],
      task: 'A fair coin on q0, with the arrow under 10 pointing straight up.',
      hint: 'S turns the arrow of a 1 by a quarter. First there has to be a chance of a 1.',
      learned: 'An arrow can point any way round the circle, not just left or right. In formulas, straight up is written +i.' },
    { name: 'Signed pair', allow: [...ALL1('H'), ...ALL1('Z'), ...CX], par: 3, target: T([1, 0, 0, -1]), solution: ['H0', 'Z0', 'CX01'],
      task: 'The linked pair again, but the arrow under 11 has to point left.',
      hint: 'Build the linked pair first. Then try Z on either wire.',
      learned: 'There are four Bell pairs. Puzzles 7, 8 and 10 make three of them.' },
    { name: 'Swap without swapping', allow: ['X0', ...CX], par: 3, target: T([0, 1, 0, 0]), solution: ['X0', 'CX01', 'CX10'],
      task: 'Make every reading come out as 01. X only works on q0 here.',
      hint: 'Make a 1 on q0 and pass it down with one CNOT. Then use the other CNOT to clear q0.',
      learned: 'The 1 is on q1 now, and q0 is back to 0. To swap any two qubits, use three CNOTs and point the middle one the opposite way.' },
    { name: 'One sign in four', allow: [...ALL1('H'), ...CX], par: 3, target: T([1, 1, 1, -1]), solution: ['H0', 'CX01', 'H1'],
      task: 'Make all four answers equally likely, with only the arrow under 11 pointing left.',
      hint: 'Start from the linked pair. One more gate spreads it over all four answers.',
      learned: 'The odds look like two separate coins, but these qubits are entangled. Only the one arrow gives it away.' },
  ];

  const QASM_NAME = { H: 'h', X: 'x', Z: 'z', S: 's', Y: 'y' };

  function toQasm(gates) {
    const lines = ['OPENQASM 3.0;', 'include "stdgates.inc";', 'qubit[2] q;', 'bit[2] c;'];
    for (const g of gates) {
      const cx = /^CX([01])([01])$/.exec(g);
      if (cx) lines.push(`cx q[${cx[1]}], q[${cx[2]}];`);
      else lines.push(`${QASM_NAME[g[0]]} q[${g[1]}];`);
    }
    lines.push('c = measure q;');
    return lines.join('\n') + '\n';
  }

  const api = { start, apply, run, fidelity, matches, LEVELS, toQasm, T };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.QubitSteps = api;
})(this);
