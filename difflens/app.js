/* (c) 2026 FABROQ LLC. Terms of use: https://loaitayem.github.io/fabroq-free-tools/terms/ */
'use strict';

const $ = selector => document.querySelector(selector);
const a = $('#a'), b = $('#b'), mode = $('#mode'), key = $('#key');
const samples = [
  `Invoice,Client,Amount,Status
INV-101,Blue Pine,480.00,Paid
INV-102,Orbit Press,320.00,Pending
INV-103,Juniper Co,850.00,Paid
INV-104,North Pier,125.00,Pending
INV-105,Moss Studio,640.00,Paid`,
  `Invoice,Client,Amount,Status
INV-101,Blue Pine,480.00,Paid
INV-102,Orbit Press,320.00,Paid
INV-103,Juniper Co,895.00,Paid
INV-105,Moss Studio,640.00,Paid
INV-106,Atlas Works,210.00,Pending`
];
const MAX_CHARS = 500000, MAX_LINES = 3000, PAGE = 50;
const limitMessage = 'That’s a big export. Try a section with up to 500,000 characters per side.';
const fail = message => { throw new Error(message); };
const lines = text => text === '' ? [] : text.split('\n', MAX_LINES + 1);
const lineCount = text => text ? 1 + (text.match(/\n/g) || []).length : 0;
const unit = (n, noun) => n.toLocaleString('en-US') + ' ' + noun + (n === 1 ? '' : 's');

// Quoted commas, escaped quotes and embedded newlines belong to one field.
// Reject ambiguous headers and ragged records before matching anything.
function readCSV(text, side) {
  const rows = [];
  let row = [], value = '', quoted = false, closed = false, cells = 0;
  const invalid = () => fail('Check the quotes in ' + side + ' near record ' + (rows.length + 1) + '.');
  text = text.replace(/^\uFEFF/, '');
  for (let i = 0; i <= text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === undefined) invalid();
      if (ch !== '"') value += ch;
      else if (text[i+1] === '"') { value += '"'; i++; }
      else { quoted = false; closed = true; }
    } else if (ch === ',' || ch === '\n' || ch === undefined) {
      if (ch !== ',' && !row.length && !closed && value === '') continue;
      if (++cells > 100000 || row.length >= 256) fail('Try a smaller CSV with up to 256 columns and 100,000 cells per side.');
      row.push(value);
      value = '';
      closed = false;
      if (ch !== ',') {
        if (rows.length && row.length !== rows[0].length)
          fail(side + ' has a different number of fields in record ' + (rows.length + 1) + '. Check the commas and quotes.');
        rows.push(row);
        row = [];
      }
    } else if (closed) invalid();
    else if (ch === '"') {
      if (value !== '') invalid();
      quoted = true;
    } else value += ch;
  }
  const header = rows.shift() || [];
  if (header.length < 2) fail('Use a CSV header with at least two comma-separated columns in ' + side + '.');
  if (header.some(name => !name.trim()) || new Set(header).size !== header.length)
    fail('Each column in ' + side + ' needs a unique, nonempty name.');
  if (header.some(name => name.length > 128)) fail('Shorten CSV column names to 128 characters or fewer.');
  const columns = new Map(header.map((name, index) => [name, index]));
  return {rows, header, columns, side};
}

function indexRows(csv, column) {
  const records = new Map();
  for (const row of csv.rows) {
    const id = row[csv.columns.get(column)];
    if (!id.trim() || records.has(id))
      fail('A key in ' + csv.side + ' is ' + (id.trim() ? 'repeated' : 'blank') +
        '. Pick a column with a unique value in every row, or compare by text lines.');
    records.set(id, row);
  }
  return records;
}

function diffCSV(left, right, column) {
  const old = indexRows(left, column), current = indexRows(right, column);
  const ids = new Set([...old.keys(), ...current.keys()]);
  const fields = new Set([...left.header, ...right.header]);
  fields.delete(column);
  const result = {total:ids.size, column, items:[], added:0, removed:0, changed:0};
  const describe = (csv, row) => csv.header.flatMap((name,i) =>
    name === column ? [] : [name + ' = ' + display(row[i])]).join('\n');
  for (const id of ids) {
    const before = old.get(id), after = current.get(id);
    if (!before || !after) {
      const kind = before ? 'removed' : 'added';
      result[kind]++;
      result.items.push({kind, id, field:'Full row',
        before:before && describe(left, before), after:after && describe(right, after)});
      continue;
    }
    const start = result.items.length;
    for (const field of fields) {
      const x = before[left.columns.get(field)], y = after[right.columns.get(field)];
      if (x !== y) result.items.push({kind:'changed', id, field, before:x, after:y});
    }
    if (result.items.length !== start) result.changed++;
  }
  return result;
}

// Validate without reserializing numbers, duplicate keys or string escapes.
// Compact and expanded JSON then share the same comparison lines.
function jsonLines(text) {
  const tokens = text.match(/"(?:[^"\\]|\\.)*"|[{}[\],:]|[^\s{}[\],:"]+/g);
  const out = [];
  let depth = 0, line = '';
  function flush() {
    if (out.length >= MAX_LINES) fail(lineLimit);
    out.push('  '.repeat(Math.min(depth, 20)) + line);
    line = '';
  }
  for (const token of tokens) {
    if (token === '{' || token === '[') { line += token; flush(); depth++; }
    else if (token === '}' || token === ']') { if (line) flush(); depth--; line = token; }
    else if (token === ',') flush(); // A new sibling should not mark the preceding line as changed.
    else line += token === ':' ? ': ' : token;
  }
  if (line) flush();
  return out;
}
const lineLimit = 'Try a shorter section. Line comparisons support up to 3,000 lines per side after formatting.';

// Trim equal ends, align unchanged lines by longest common subsequence,
// then pair deletions and insertions only within the same unmatched gap.
function diffLines(x, y) {
  if (Math.max(x.length, y.length) > MAX_LINES) fail(lineLimit);
  let first = 0, m = x.length, n = y.length;
  while (first < m && first < n && x[first] === y[first]) first++;
  while (m > first && n > first && x[m-1] === y[n-1]) { m--; n--; }
  const result = {total:x.length, items:[], added:0, removed:0, changed:0};
  if (first === m && first === n) return result;
  const lengths = Array.from({length:m+1}, () => new Uint16Array(n+1));
  for (let i=m-1; i>=first; i--) {
    for (let j=n-1; j>=first; j--) {
      lengths[i][j] = x[i] === y[j] ? 1+lengths[i+1][j+1] :
        Math.max(lengths[i+1][j], lengths[i][j+1]);
    }
  }
  let i = first, j = first;
  while (i < m || j < n) {
    if (i < m && j < n && x[i] === y[j]) { i++; j++; continue; }
    let u = i, v = j;
    while ((i < m || j < n) && (i === m || j === n || x[i] !== y[j])) {
      if (j === n || (i < m && lengths[i+1][j] >= lengths[i][j+1])) i++;
      else j++;
    }
    while (u < i || v < j) {
      const kind = u === i ? 'added' : v === j ? 'removed' : 'changed';
      const id = [u < i ? 'A' + (u+1) : '', v < j ? 'B' + (v+1) : ''].filter(Boolean).join(' → ');
      result[kind]++;
      result.items.push({kind, id, before:u < i ? x[u++] : undefined, after:v < j ? y[v++] : undefined});
    }
  }
  result.total += result.added;
  return result;
}

let result, page = 0, timer;
function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}
function display(value) {
  if (value === undefined) return '—';
  return value === '' || value.trim() !== value ? JSON.stringify(value) : value;
}
function renderPage() {
  const {items, column} = result;
  const first = page * PAGE, last = Math.min(first + PAGE, items.length);
  $('.pages').hidden = items.length <= PAGE;
  $('#range').textContent = (first + 1) + '–' + last + ' of ' + items.length;
  $('#prev').disabled = page === 0;
  $('#next').disabled = last === items.length;
  if (!items.length) {
    $('#output').replaceChildren(element('p', 'No differences found.', 'empty'));
    return;
  }
  const table = element('table', undefined, column ? 'csv' : 'lines');
  const titles = column ? ['Status', column, 'Field'] : ['Status', 'Line'];
  const header = table.createTHead().insertRow();
  for (const title of [...titles, 'A · Original', 'B · Revised']) {
    const th = element('th', title);
    th.scope = 'col';
    header.append(th);
  }
  const body = table.createTBody();
  for (const item of items.slice(first, last)) {
    const row = body.insertRow();
    const name = item.kind[0].toUpperCase() + item.kind.slice(1);
    row.insertCell().append(element('span', name, 'badge ' + item.kind));
    row.insertCell().textContent = display(item.id);
    if (column) row.insertCell().textContent = item.field;
    for (const side of ['before', 'after']) {
      const cell = row.insertCell();
      const missing = item[side] === undefined;
      cell.className = missing ? 'null' : side;
      cell.dataset.side = side === 'before' ? 'A' : 'B';
      if (missing) cell.textContent = item.kind === 'changed' ? '(no column)' : '—';
      else cell.textContent = result.json ? item[side] : display(item[side]);
    }
  }
  $('#output').replaceChildren(table);
}

function notice(message = '', warning = false) {
  $('#notice').hidden = !message;
  $('#notice').classList.toggle('warn', warning);
  $('#notice').textContent = message;
}
function reset() {
  clearTimeout(timer);
  result = null;
  $('#results').hidden = true;
  $('#output').replaceChildren();
  notice();
}

function prepare() {
  const x = a.value, y = b.value;
  $('#match').hidden = true;
  mode.options[0].textContent = 'Auto';
  if (Math.max(x.length, y.length) > MAX_CHARS) {
    $('#countA').textContent = $('#countB').textContent = '';
    fail(limitMessage);
  }
  $('#countA').textContent = unit(lineCount(x), 'line');
  $('#countB').textContent = unit(lineCount(y), 'line');
  const auto = mode.value === 'auto';
  const looksJSON = [x,y].every(t => /^\s*[[{]/.test(t));
  if (mode.value === 'json' || (auto && looksJSON)) {
    try {
      JSON.parse(x);
      JSON.parse(y);
      mode.options[0].textContent = 'Auto · JSON';
      return {format:'json', x, y};
    } catch {
      if (!auto) fail('Check the JSON in both boxes, or switch to text lines.');
      notice('Couldn’t parse both sides as JSON. Comparing the original text lines.');
    }
  }
  const looksCSV = [x,y].every(t => t.split('\n', 1)[0].includes(','));
  if (mode.value === 'csv' || (auto && looksCSV && !looksJSON)) {
    try {
      const left = readCSV(x, 'A'), right = readCSV(y, 'B');
      const shared = left.header.filter(h => right.columns.has(h));
      if (!shared.length) fail('Both CSVs need a matching column name to use as a key.');
      if (!auto || left.rows.length || right.rows.length) {
        const previous = key.value;
        key.replaceChildren(...shared.map(name => new Option(name, name)));
        if (shared.includes(previous)) key.value = previous;
        $('#match').hidden = false;
        mode.options[0].textContent = 'Auto · CSV';
        return {format:'csv', left, right};
      }
    } catch (error) {
      if (!auto) throw error;
      notice(error.message + ' Comparing text lines instead.');
    }
  }
  if (x || y) mode.options[0].textContent = 'Auto · Text';
  return {format:'text', x, y};
}

function refresh(compare) {
  reset();
  try {
    const data = prepare();
    if (!compare) return;
    if (!a.value && !b.value) fail('Paste a version into either box, or load the sample.');
    if (data.format === 'csv') result = diffCSV(data.left, data.right, key.value);
    else {
      const split = data.format === 'json' ? jsonLines : lines;
      result = diffLines(split(data.x), split(data.y));
      result.json = data.format === 'json';
    }
    const noun = {csv:'row',json:'JSON line',text:'line'}[data.format];
    $('#summary').replaceChildren(element('span', unit(result.total, noun)),
      ...['added','removed','changed'].map(kind => element('span', result[kind] + ' ' + kind, 'badge ' + kind)));
    page = 0;
    renderPage();
    $('#results').hidden = false;
  } catch (error) { notice(error.message, true); }
}

for (const input of [a,b]) {
  input.addEventListener('paste', event => {
    const incoming = event.clipboardData?.getData('text/plain');
    if (incoming && incoming.length + input.value.length - (input.selectionEnd - input.selectionStart) > MAX_CHARS) {
      event.preventDefault();
      reset();
      notice('Paste skipped. ' + limitMessage, true);
    }
  });
  input.addEventListener('input', () => {
    reset();
    $('#match').hidden = true;
    timer = setTimeout(() => refresh(false), 120);
  });
}
function load(x, y) {
  a.value = x;
  b.value = y;
  key.replaceChildren();
  mode.value = 'auto';
  refresh(Boolean(x || y));
}
$('#clear').onclick = () => { load('', ''); a.focus(); };
$('#sample').onclick = () => load(...samples);
$('#swap').onclick = () => {
  [a.value, b.value] = [b.value, a.value];
  refresh(true);
};
$('#compare').onclick = mode.onchange = key.onchange = () => refresh(true);
for (const [button, step] of [['#prev', -1], ['#next', 1]]) {
  $(button).onclick = () => {
    page += step;
    renderPage();
    $('#heading').scrollIntoView({block:'start'});
  };
}
load(...samples);
