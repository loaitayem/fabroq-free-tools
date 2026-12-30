/* (c) 2026 FABROQ LLC. Terms of use: https://loaitayem.github.io/fabroq-free-tools/terms/ */
// A formula that finds the missing rows. Each idea is worked out on every row of the column before it is offered.
export function makeRepair(h) {
  const { asText, general, valueOf, num, trim, find, wild, canon, looks, serial, base, equal, sheetOf, ODD, GHOST, N, S, key, colName, colNo, at, outside } = h;
  const plainOf = c => c.match(ODD) ? ' ' : c.match(GHOST) ? '' : looks(c); // what an odd character should have been
  const ERR = { k: 'e', v: '#VALUE!' }, unsure = undefined; // an idea answers a value, an error Excel would show, or unsure
  const SOFT = ['blank', 'absent', 'near', 'below'];

  function dayIdeas(k, order, listOrder) { // an order nothing proves is not offered
    const out = [];
    const add = (re, o, parts) => {
      const read = v => { const m = v.k === 's' && re.exec(v.v), n = m && serial(+m[o[0]], +m[o[1]], +m[o[2]]); return n ? N(n) : v.k === '' || (v.k === 's' && !/\d/.test(v.v)) ? ERR : unsure; };
      out.push([`DATE(${parts})`, read], [`IF(ISNUMBER(${k}),${k},DATE(${parts}))`, v => v.k === 'n' ? v : read(v)]);
    };
    const slash = /^(\d\d)\/(\d\d)\/(\d{4})$/;
    if (order === 'dmy') add(slash, [3, 2, 1], `RIGHT(${k},4),MID(${k},4,2),LEFT(${k},2)`);
    if (order === 'mdy') add(slash, [3, 1, 2], `RIGHT(${k},4),LEFT(${k},2),MID(${k},4,2)`);
    add(/^(\d{4})-(\d\d)-(\d\d)$/, [1, 2, 3], `LEFT(${k},4),MID(${k},6,2),RIGHT(${k},2)`);
    const write = (f, m) => out.push([`TEXT(${k},"${f}")`, v => {
      if (v.k === 's') return v; if (v.k !== 'n' || v.v < 61) return unsure;
      const d = new Date(Math.round((v.v - base()) * 864e5)), p = n => String(n).padStart(2, '0');
      return S(m(d.getUTCFullYear(), p(d.getUTCMonth() + 1), p(d.getUTCDate())));
    }]);
    if (listOrder === 'dmy') write('dd/mm/yyyy', (y, m, d) => `${d}/${m}/${y}`);
    if (listOrder === 'mdy') write('mm/dd/yyyy', (y, m, d) => `${m}/${d}/${y}`);
    write('yyyy-mm-dd', (y, m, d) => `${y}-${m}-${d}`);
    return out;
  }

  return function repair(group) {
    const qs = group.all, why = q => q.r ? q.r.why[0] : q.wrong?.why ? q.wrong.why[0] : '', target = q => q.r ? q.r.x : q.wrong.right, lost = qs.filter(q => q.r ? !SOFT.includes(q.r.why[0]) : q.wrong && q.wrong.right), q0 = qs[0];
    if (!lost.length) return null;
    const { L, g, fn } = q0, upright = fn === 'VLOOKUP' || fn === 'HLOOKUP', asked = L.asked || new Set(), asks = x => asked.has(key(x.r, x.c));
    let a = Infinity, b = -1, grow = false;
    for (const q of qs) { a = Math.min(a, q.a); b = Math.max(b, q.b); }
    const slid = qs.some(q => q.a !== q0.a || q.b !== q0.b);
    for (const q of lost) if (why(q) === 'outside') { const p = L.pos(target(q)); a = Math.min(a, p); b = Math.max(b, p); grow = true; }
    const moved = grow || slid, full = g.all && !grow;
    if (moved) { // up to the end of the list
      let last = -1;
      for (const x of L.cells) { const p = L.pos(x); if (p >= a && p <= b) last = Math.max(last, p); else if (p === last + 1 && last >= 0 && !asks(x) && !x.f) last = p; }
      if (last >= 0) b = last;
    }
    const own = [...group.cells.values()], clash = (s, c1, c2, from, to) => { // the list must not reach into the formulas, or the cells that ask
      const inside = (r, c) => q0.across ? r >= c1 && r <= c2 && c >= from && c <= to : c >= c1 && c <= c2 && r >= from && r <= to;
      return s === group.sheet && own.some(x => inside(x.r, x.c));
    };
    if (grow && L.cells.some(x => L.pos(x) >= a && L.pos(x) <= b && (L.pos(x) < q0.a || L.pos(x) > q0.b) && asks(x))) return null;
    const named = s => s === group.sheet ? '' : `'${s.name.replace(/'/g, "''")}'!`;
    const given = q0.args[1].trim(), home = sheetOf(given) || named(g.s), i0 = q0.across ? g.r1 : g.c1;
    const block = (sheet, c1, c2, from, to) => sheet + (q0.across ? `$${colName(from)}$${c1 + 1}:$${colName(to)}$${c2 + 1}` : `$${colName(c1)}$${from + 1}:$${colName(c2)}$${to + 1}`);
    if (moved && clash(g.s, i0, i0 + q0.width - 1, a, b)) return null;
    const table = moved ? block(home, i0, i0 + q0.width - 1, a, b) : given, k = q0.args[0].trim();
    const e = /[-+*/&=<>]/.test(k.replace(/'[^']*'/g, '').replace(/\(.*\)/, '')) ? `(${k})` : k;
    const put = call => { let f = q0.x.f; for (const [p, z] of group.calls) f = f.slice(0, p) + call + f.slice(z); return '=' + f.replace(/_xlfn\.|_xlws\./gi, '').replace(/\[\]/g, ''); };

    const odd = new Map(); // the odd characters met in these rows, and what each should have been
    for (const q of lost) {
      const other = target(q) && why(q) !== 'outside' && why(q) !== 'column' ? asText(valueOf(target(q))) : '';
      for (const t of [asText(q.v), other]) for (const c of t || '') { const w = plainOf(c); if (w !== c && c.length === 1 && why(q)) odd.set(c, w); }
    }
    const many = odd.size > 6, swap = t => { for (const [c, w] of odd) t = t.split(c).join(w); return trim(t); };
    const wrap = x => { for (const [c, w] of odd) x = `SUBSTITUTE(${x},UNICHAR(${c.charCodeAt(0)}),"${w === '"' ? '""' : w}")`; return `TRIM(${x})`; };
    const sizes = new Set(L.cells.filter(x => x.k === 's' && /^\d+$/.test(x.v) && L.pos(x) >= a && L.pos(x) <= b).map(x => x.v.length)), z = sizes.size === 1 ? [...sizes][0] : 0;
    const text = v => asText(v) ?? '\0', asNum = v => v.k === 'b' ? ERR : num(v); // VALUE(TRUE) is an error, --TRUE is not

    const soft = (t, f) => [[t, f], [`IFERROR(${t},${k})`, v => { const w = f(v); return w && w.k === 'e' ? v : w; }]]; // the second keeps the cells that are no number
    const keys = [[k, v => v], [`${e}&""`, v => S(text(v))], ...soft(`VALUE(${k})`, asNum), [`TRIM(${k})`, v => S(trim(text(v)))], ...soft(`INT(${k})`, v => { const n = num(v); return n && n.k === 'n' ? N(Math.floor(n.v)) : n; })];
    if (lost.some(q => why(q) === 'round')) keys.push(...soft(`ROUND(${k},9)`, v => { const n = num(v); return n && n.k === 'n' ? N(+n.v.toFixed(9)) : n; }));
    if (odd.size && !many) keys.push([wrap(k), v => S(swap(text(v)))], ...soft(`VALUE(${wrap(k)})`, v => num(S(swap(text(v))))));
    if (q0.wilds && lost.some(q => why(q) === 'tilde' || q.wrong?.kind === 'wild')) keys.push([`SUBSTITUTE(SUBSTITUTE(SUBSTITUTE(${k},"~","~~"),"*","~*"),"?","~?")`, v => S(text(v).replace(/[~*?]/g, '~$&'))]);
    if (z > 1) keys.push([`TEXT(${k},"${'0'.repeat(z)}")`, v => { if (v.k === 'b') return S(text(v)); const n = num(v); if (!n) return unsure; if (n.k === 'e') return S(text(v)); return Number.isInteger(n.v) && n.v >= 0 ? S(general(n.v).padStart(z, '0')) : unsure; }]);
    if (lost.some(q => why(q) === 'date')) keys.push(...dayIdeas(k, q0.order, L.order));
    // undefined: not safe to offer. null: no row found, as before
    const tries = keys.map(([s, f]) => ({ text: s, hit: v => { const w = f(v); if (!w || w.k === 'e') return undefined; const l = find(L, w, a, b, q0.wilds); return (q0.last ? l[l.length - 1] : l[0]) || null; } }));
    let guard = false;
    if (!many && !q0.last) {
      const even = new Map(); let filled = 0;
      for (const x of L.cells) { const p = L.pos(x); if (p < a || p > b || x.k === 'e') continue; const t = asText(valueOf(x)); if (t !== null) { const w = swap(t).toLowerCase(); if (w) filled++; if (!even.has(w)) even.set(w, x); } }
      const last = L.cells.reduce((m, x) => Math.max(m, L.pos(x)), 0), empty = filled < (full ? last + 1 : b - a + 1); // TRIM makes an empty cell of the list equal to an empty search
      const bare = qs.filter(q => swap(text(q.v)) === ''); guard = empty && bare.length > 0;
      tries.push({ both: true, hit: v => { const t = asText(v); if (t === null) return undefined; const w = swap(t); if (w === '') return !guard || trim(t) === '' ? null : undefined; return wild(w) ? undefined : even.get(w.toLowerCase()) || null; } }); // MATCH would read the * in it
    }

    const beside = new Set(lost.map(q => why(q) === 'column' ? (q0.across ? target(q).r : target(q).c) : -1)), c9 = beside.size === 1 ? [...beside][0] : -1;
    const oneIndex = qs.every(q => q.index === q0.index);
    if (upright && oneIndex && c9 >= 0 && group.cols === 1 && !g.table && qs.every(q => q.r && !slid)) { // the searched column is simply another one
      const hi = full ? L.cells.reduce((m, x) => Math.max(m, L.pos(x)), b > 1e6 ? 0 : b) : b, hi2 = full ? Math.max(hi, ...lost.map(q => L.pos(target(q)))) : b, answer = i0 + q0.index - 1;
      const all = i => full ? `${home}$${colName(i)}:$${colName(i)}` : block(home, i, i, a, hi2), call = `INDEX(${all(answer)},MATCH(${k},${all(c9)},0))`;
      if (!(full && q0.across)) return { formula: put(call), core: call, cell: at(q0.x.r, q0.x.c), won: lost.length, of: lost.length, both: false, moved: false, beside: q0.across ? `row ${c9 + 1}` : `column ${colName(c9)}`, rows: [a + 1, b + 1] };
    }

    let best = null; const alike = (y, q) => y === target(q) || canon(text(valueOf(y))) === canon(text(q.v));
    for (const t of tries) {
      if (t.text === k && !moved && q0.mode === 0) continue;
      let won = 0, safe = true;
      for (const q of qs) {
        const y = t.hit(q.v);
        if (y === undefined || q.band) safe = false;
        else if (q.hit && !q.wrong) safe = y === q.hit || (!!y && equal(q.at(y), q.at(q.hit)));
        else if (!lost.includes(q)) safe = y === null || (!!q.wrong && !q.wrong.right && y === null);
        else if (y) { if (q.wrong ? y === q.wrong.right || (q.wrong.should && equal(q.at(y), q.wrong.should)) : alike(y, q)) won++; else safe = false; }
        if (!safe) break;
      }
      if (safe && won > (best ? best.won : 0)) best = { ...t, won };
    }
    if (!best) return null;

    const tail = upright ? [q0.args[2].trim(), 'FALSE'] : fn === 'MATCH' ? ['0'] : q0.args.slice(2).map(t => t.trim());
    let call, after = f => f;
    if (moved && (fn === 'MATCH' || fn === 'XMATCH')) { // the answers have to come from the same rows
      let n = 0, bad = false;
      const re = /(?<![\w.$])(\$?)([A-Z]{1,3})(\$?)(\d+):(\$?)([A-Z]{1,3})(\$?)(\d+)(?![\w(])/g;
      after = f => outside(f, p => p.replace(re, (m, _, c1, _2, r1, _3, c2, _4, r2) => {
        const A = q0.across ? colNo(c1) : r1 - 1, B = q0.across ? colNo(c2) : r2 - 1;
        if (A !== q0.a || B !== q0.b) return m;
        n++; if (clash(group.sheet, q0.across ? r1 - 1 : colNo(c1), q0.across ? r2 - 1 : colNo(c2), a, b)) bad = true; return q0.across ? block('', r1 - 1, r2 - 1, a, b) : block('', colNo(c1), colNo(c2), a, b);
      }));
      let left = q0.x.f; for (const [p, z] of group.calls) left = left.slice(0, p) + '\u0001' + left.slice(z); after(left); if (!n || bad) return null;
    }
    if (moved && fn === 'XLOOKUP') {
      const r = q0.back; if (!r || (q0.across ? r.c1 !== g.c1 : r.r1 !== g.r1)) return null;
      const [c1, c2] = q0.across ? [r.r1, r.r2] : [r.c1, r.c2]; if (clash(r.s, c1, c2, a, b)) return null;
      tail[0] = block(sheetOf(tail[0]) || named(r.s), c1, c2, a, b);
    }
    if (!best.both) call = `${fn}(${[best.text, table, ...tail].join(',')})`;
    else {
      const last = L.cells.reduce((m, x) => Math.max(m, L.pos(x)), 0), lo = full ? 0 : a, hi = full ? last : b;
      const m = `MATCH(${guard ? `IF(TRIM(${k})="",NA(),${wrap(k)})` : wrap(k)},INDEX(${wrap(full || moved || upright ? block(home, i0, i0, lo, hi) : given)},0),0)`;
      if (upright) {
        if (!oneIndex || (group.cols > 1 && !/^\d+$/.test(q0.args[2].trim()))) return null; // each row may ask for a column of its own
        call = `INDEX(${block(home, i0 + q0.index - 1, i0 + q0.index - 1, lo, hi)},${m})`;
      } else if (fn === 'XLOOKUP') {
        if (q0.told || !q0.back) return null;
        call = `INDEX(${full ? block(sheetOf(tail[0]) || named(q0.back.s), q0.across ? q0.back.r1 : q0.back.c1, q0.across ? q0.back.r2 : q0.back.c2, lo, hi) : tail[0]},${m})`;
      } else call = m;
    }
    let f = q0.x.f; for (const [p, z] of group.calls) f = f.slice(0, p) + '\u0001' + f.slice(z);
    const formula = '=' + after(f).split('\u0001').join(call).replace(/_xlfn\.|_xlws\./gi, '').replace(/\[\]/g, '');
    return { formula, core: call.replace(/_xlfn\.|_xlws\./gi, '').replace(/\[\]/g, ''), cell: at(q0.x.r, q0.x.c), won: best.won, of: lost.length, both: !!best.both, moved, left: lost.filter(q => !best.hit(q.v) && q.from && !q.from.s.cells.get(key(q.from.r, q.from.c))?.f && !['column', 'outside'].includes(why(q))).map(q => { const y = target(q), tidy = t => canon(t) === t.toLowerCase(); return y && tidy(text(q.v)) && !tidy(text(valueOf(y))) ? (q.s === group.sheet ? '' : q.s.name + ' ') + at(y.r, y.c) : at(q.from.r, q.from.c); }).filter((c, i, l) => l.indexOf(c) === i), rows: [a + 1, b + 1] };
  };
}
