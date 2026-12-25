/* (c) 2026 FABROQ LLC. Terms of use: https://loaitayem.github.io/fabroq-free-tools/terms/ */
'use strict';

const STORAGE_KEY = 'fabroq.subcal.v1';
const MAX_CHARGES = 200;
const MAX_PASTE_CHARS = 100000;

// Clearly invented fictional sample data so the calendar works on first open.
const SAMPLE_CHARGES = [
  { id: 'sample-1', name: 'Music Box', cents: 1199, day: 2 },
  { id: 'sample-2', name: 'StreamFlix', cents: 1699, day: 6 },
  { id: 'sample-3', name: 'CloudVault', cents: 999, day: 11 },
  { id: 'sample-4', name: 'Iron Gym', cents: 2499, day: 16 },
  { id: 'sample-5', name: 'Bean Club', cents: 1850, day: 19 },
  { id: 'sample-6', name: 'News Daily', cents: 800, day: 22 },
  { id: 'sample-7', name: 'Photo Pro', cents: 1499, day: 26 },
  { id: 'sample-8', name: 'Backup Drive', cents: 1250, day: 31 }
];

const moneyFmt = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

function formatMoney(cents) {
  return moneyFmt.format(cents / 100);
}

function ordinal(n) {
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return n + 'th';
  const mod10 = n % 10;
  if (mod10 === 1) return n + 'st';
  if (mod10 === 2) return n + 'nd';
  if (mod10 === 3) return n + 'rd';
  return n + 'th';
}

function daysInMonth(year, monthIndex) {
  return new Date(year, monthIndex + 1, 0).getDate();
}

function resolveDayForMonth(day, year, monthIndex) {
  const lastDay = daysInMonth(year, monthIndex);
  if (day > lastDay) {
    return { day: lastDay, clamped: true, originalDay: day };
  }
  return { day, clamped: false, originalDay: day };
}

function parseAmountToCents(raw) {
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw) || raw <= 0) return NaN;
    const cents = Math.round(raw * 100);
    return Number.isSafeInteger(cents) && cents > 0 ? cents : NaN;
  }
  if (typeof raw !== 'string') return NaN;
  const trimmed = raw.trim();
  if (!trimmed) return NaN;
  // Reject accounting negatives like ($12.00), minus signs, or scientific notation
  if (/^\(.*\)$/.test(trimmed) || /[−–-]/.test(trimmed) || /[eE]/.test(trimmed)) return NaN;
  const cleaned = trimmed.replace(/^\$\s*/, '').replace(/^USD\s*/i, '').trim();
  if (!/^(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,2})?$/.test(cleaned)) return NaN;
  const numeric = Number(cleaned.replace(/,/g, ''));
  if (!Number.isFinite(numeric) || numeric <= 0) return NaN;
  const cents = Math.round(numeric * 100);
  if (!Number.isSafeInteger(cents) || cents <= 0 || cents > 100000000) return NaN;
  return cents;
}

function parseDayOfMonth(raw) {
  if (typeof raw === 'number') {
    return Number.isInteger(raw) && raw >= 1 && raw <= 31 ? raw : NaN;
  }
  if (typeof raw !== 'string') return NaN;
  const trimmed = raw.trim().replace(/^day\s+/i, '').replace(/(st|nd|rd|th)$/i, '');
  if (!/^\d{1,2}$/.test(trimmed)) return NaN;
  const n = Number(trimmed);
  return n >= 1 && n <= 31 ? n : NaN;
}

function makeId(prefix = 'chg') {
  return prefix + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7);
}

function validateCharge({ name, amount, day, id }) {
  const cleanName = typeof name === 'string' ? name.trim().replace(/\s+/g, ' ') : '';
  if (!cleanName) {
    return { ok: false, error: 'Give the charge a name before adding it.' };
  }
  if (cleanName.length > 80) {
    return { ok: false, error: 'Shorten the charge name to 80 characters or fewer.' };
  }
  const cents = parseAmountToCents(amount);
  if (!Number.isFinite(cents)) {
    return { ok: false, error: 'Enter a positive dollar amount like 14.99 (no negative numbers or letters).' };
  }
  const parsedDay = parseDayOfMonth(day);
  if (!Number.isFinite(parsedDay)) {
    return { ok: false, error: 'Enter a billing day of the month from 1 to 31.' };
  }
  return {
    ok: true,
    charge: {
      id: id || makeId(),
      name: cleanName,
      cents,
      day: parsedDay
    }
  };
}

function splitDelimitedLine(line, delimiter) {
  const fields = [];
  let current = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (quoted && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        quoted = !quoted;
      }
    } else if (!quoted && ch === delimiter) {
      fields.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  if (quoted) return null;
  fields.push(current.trim());
  return fields;
}

// "Rent, 1,200.50, 31": the comma inside the amount is not a separator.
// "Phone, 9,99, 10" could mean 9.99 or 99, so the line is skipped, never guessed.
function splitCommaLine(line) {
  if (!line.includes('"')) {
    const grouped = line.match(/^(.*?),\s*(\$?\s*\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?)\s*,\s*([^,]+)$/);
    if (grouped) return [grouped[1].trim(), grouped[2], grouped[3].trim()];
    if (/,\s*\$?\s*\d+,\d[\d.]*\s*,[^,]+$/.test(line)) return null;
  }
  return splitDelimitedLine(line, ',');
}

function isHeaderLine(fields) {
  if (!fields || fields.length < 3) return false;
  const joined = fields.map(f => f.toLowerCase()).join(' ');
  return /(name|service|merchant|subscription|charge)/.test(joined) &&
    /(amount|price|cost|usd|\$)/.test(joined) &&
    /(day|date|dom|bill)/.test(joined);
}

function parsePaste(text) {
  if (typeof text !== 'string' || !text.trim()) {
    return {
      charges: [],
      skipped: [],
      notice: 'Nothing was pasted. Add lines like "Music Box, 11.99, 2" (Name, Amount, Day).'
    };
  }
  if (text.length > MAX_PASTE_CHARS) {
    return {
      charges: [],
      skipped: [],
      notice: 'That paste is too large. Keep it under 100,000 characters.'
    };
  }
  const rawLines = text.replace(/^\uFEFF/, '').split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  if (!rawLines.length) {
    return {
      charges: [],
      skipped: [],
      notice: 'Nothing was pasted. Add lines like "Music Box, 11.99, 2".'
    };
  }

  const charges = [];
  const skipped = [];

  for (let idx = 0; idx < rawLines.length; idx++) {
    const line = rawLines[idx];
    let fields = null;
    if (line.includes('\t')) fields = splitDelimitedLine(line, '\t');
    else if (line.includes('|')) fields = splitDelimitedLine(line, '|');
    else if (line.includes(',')) fields = splitCommaLine(line);
    else if (line.includes(';')) fields = splitDelimitedLine(line, ';');

    if (idx === 0 && isHeaderLine(fields)) continue;

    if (!fields || fields.length < 3) {
      skipped.push({ line: idx + 1, raw: line, reason: 'Expected Name, Amount, Day' });
      continue;
    }

    // Allow extra trailing columns or merge commas in an unquoted name? Stick to clean first 3 columns
    // unless last two look like amount and day (handles unquoted commas in name).
    let name = fields[0];
    let amount = fields[1];
    let day = fields[2];
    if (fields.length > 3) {
      const altAmt = parseAmountToCents(fields[fields.length - 2]);
      const altDay = parseDayOfMonth(fields[fields.length - 1]);
      if (Number.isFinite(altAmt) && Number.isFinite(altDay)) {
        name = fields.slice(0, fields.length - 2).join(', ');
        amount = fields[fields.length - 2];
        day = fields[fields.length - 1];
      }
    }

    const res = validateCharge({ name, amount, day });
    if (!res.ok) {
      skipped.push({ line: idx + 1, raw: line, reason: res.error });
      continue;
    }
    if (charges.length >= MAX_CHARGES) {
      skipped.push({ line: idx + 1, raw: line, reason: 'Limit of ' + MAX_CHARGES + ' charges reached' });
      continue;
    }
    charges.push(res.charge);
  }

  if (!charges.length) {
    return {
      charges: [],
      skipped,
      notice: 'Could not read any recurring charges. Use one per line: Name, Amount, Day (for example: Music Box, 11.99, 2).'
    };
  }

  let notice = '';
  if (skipped.length) {
    notice = 'Loaded ' + charges.length + (charges.length === 1 ? ' charge' : ' charges') +
      '. Skipped ' + skipped.length + (skipped.length === 1 ? ' line' : ' lines') +
      ' that did not have a name, positive amount, and day from 1 to 31.';
  }
  return { charges, skipped, notice };
}

function sumCents(charges) {
  return charges.reduce((sum, item) => sum + item.cents, 0);
}

function buildMonthModel(charges, year, monthIndex) {
  const totalDays = daysInMonth(year, monthIndex);
  const firstWeekday = new Date(year, monthIndex, 1).getDay();
  const byDay = new Map();
  let clampedCount = 0;
  const clampedItems = [];

  for (const ch of charges) {
    const resolved = resolveDayForMonth(ch.day, year, monthIndex);
    const entry = {
      ...ch,
      effectiveDay: resolved.day,
      clamped: resolved.clamped,
      originalDay: resolved.originalDay
    };
    if (resolved.clamped) {
      clampedCount++;
      clampedItems.push(entry);
    }
    if (!byDay.has(resolved.day)) byDay.set(resolved.day, []);
    byDay.get(resolved.day).push(entry);
  }

  for (const list of byDay.values()) {
    list.sort((a, b) => b.cents - a.cents || a.name.localeCompare(b.name));
  }

  let heaviestDay = null;
  let heaviestCents = 0;
  for (const [day, list] of byDay.entries()) {
    const daySum = sumCents(list);
    if (daySum > heaviestCents) {
      heaviestCents = daySum;
      heaviestDay = day;
    }
  }

  return {
    year,
    monthIndex,
    daysInMonth: totalDays,
    firstWeekday,
    byDay,
    totalCents: sumCents(charges),
    clampedCount,
    clampedItems,
    heaviestDay,
    heaviestCents
  };
}

function dateKey(year, monthIndex, day) {
  return year + '-' + String(monthIndex + 1).padStart(2, '0') + '-' + String(day).padStart(2, '0');
}

function findUpcomingCharges(charges, anchorDate, windowDays = 7) {
  const start = new Date(anchorDate.getFullYear(), anchorDate.getMonth(), anchorDate.getDate());
  const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + windowDays);
  const upcomingKeys = new Set();

  for (let offset = 0; offset <= windowDays; offset++) {
    const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + offset);
    upcomingKeys.add(dateKey(d.getFullYear(), d.getMonth(), d.getDate()));
  }

  // Months spanned by [start, end]
  const months = new Map();
  for (let offset = 0; offset <= windowDays; offset++) {
    const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + offset);
    const key = d.getFullYear() + '-' + d.getMonth();
    if (!months.has(key)) months.set(key, { year: d.getFullYear(), monthIndex: d.getMonth() });
  }

  const items = [];
  for (const { year, monthIndex } of months.values()) {
    for (const charge of charges) {
      const resolved = resolveDayForMonth(charge.day, year, monthIndex);
      const hitDate = new Date(year, monthIndex, resolved.day);
      if (hitDate >= start && hitDate <= end) {
        items.push({
          charge,
          date: hitDate,
          key: dateKey(year, monthIndex, resolved.day),
          clamped: resolved.clamped,
          originalDay: resolved.originalDay
        });
      }
    }
  }

  items.sort((a, b) => a.date - b.date || b.charge.cents - a.charge.cents || a.charge.name.localeCompare(b.charge.name));
  const totalCents = items.reduce((sum, item) => sum + item.charge.cents, 0);

  return { start, end, upcomingKeys, items, totalCents };
}

function sanitizeStoredCharges(list) {
  if (!Array.isArray(list)) return null;
  const out = [];
  for (const item of list) {
    if (!item || typeof item !== 'object') continue;
    const name = typeof item.name === 'string' ? item.name.trim() : '';
    const cents = Number(item.cents);
    const day = Number(item.day);
    if (!name || !Number.isInteger(cents) || cents <= 0 || !Number.isInteger(day) || day < 1 || day > 31) continue;
    out.push({
      id: typeof item.id === 'string' && item.id ? item.id : makeId(),
      name: name.slice(0, 80),
      cents,
      day
    });
    if (out.length >= MAX_CHARGES) break;
  }
  return out;
}

function createStore(storage) {
  let state = null;
  let clearArmed = false;

  function readStorage() {
    try {
      const raw = storage ? storage.getItem(STORAGE_KEY) : null;
      if (raw === null) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return null;
      const charges = sanitizeStoredCharges(parsed.charges);
      if (charges === null) return null;
      return {
        isSample: Boolean(parsed.isSample),
        charges
      };
    } catch {
      return null;
    }
  }

  function writeStorage(nextState) {
    if (!storage) return;
    try {
      storage.setItem(STORAGE_KEY, JSON.stringify({
        version: 1,
        isSample: nextState.isSample,
        charges: nextState.charges
      }));
    } catch {
      // Ignore storage quota/private-mode errors without breaking UI.
    }
  }

  const saved = readStorage();
  if (saved) {
    state = saved;
  } else {
    state = {
      isSample: true,
      charges: SAMPLE_CHARGES.map(c => ({ ...c }))
    };
  }

  function disarmClear() {
    clearArmed = false;
  }

  function getState() {
    return {
      isSample: state.isSample,
      charges: state.charges.map(c => ({ ...c }))
    };
  }

  function addCharge(charge) {
    disarmClear();
    const base = state.isSample ? [] : state.charges;
    const next = {
      isSample: false,
      charges: [...base, { id: charge.id || makeId(), name: charge.name, cents: charge.cents, day: charge.day }].slice(0, MAX_CHARGES)
    };
    state = next;
    writeStorage(state);
    return getState();
  }

  function addChargeKeepingSample(charge) {
    disarmClear();
    const next = {
      isSample: false,
      charges: [...state.charges, { id: charge.id || makeId(), name: charge.name, cents: charge.cents, day: charge.day }].slice(0, MAX_CHARGES)
    };
    state = next;
    writeStorage(state);
    return getState();
  }

  function replaceCharges(charges) {
    disarmClear();
    state = {
      isSample: false,
      charges: charges.slice(0, MAX_CHARGES).map(c => ({
        id: c.id || makeId(),
        name: c.name,
        cents: c.cents,
        day: c.day
      }))
    };
    writeStorage(state);
    return getState();
  }

  function appendCharges(charges) {
    disarmClear();
    const existing = state.isSample ? [] : state.charges;
    state = {
      isSample: false,
      charges: [
        ...existing,
        ...charges.map(c => ({
          id: c.id || makeId(),
          name: c.name,
          cents: c.cents,
          day: c.day
        }))
      ].slice(0, MAX_CHARGES)
    };
    writeStorage(state);
    return getState();
  }

  function removeCharge(id) {
    disarmClear();
    state = {
      isSample: false,
      charges: state.charges.filter(c => c.id !== id)
    };
    writeStorage(state);
    return getState();
  }

  function loadSample() {
    disarmClear();
    state = {
      isSample: true,
      charges: SAMPLE_CHARGES.map(c => ({ ...c }))
    };
    writeStorage(state);
    return getState();
  }

  function requestClear() {
    if (!clearArmed) {
      clearArmed = true;
      return { armed: true, cleared: false };
    }
    clearArmed = false;
    state = { isSample: false, charges: [] };
    if (storage) {
      try {
        storage.removeItem(STORAGE_KEY);
        writeStorage(state);
      } catch {
        // Ignore storage errors
      }
    }
    return { armed: false, cleared: true };
  }

  function isClearArmed() {
    return clearArmed;
  }

  return {
    getState,
    addCharge,
    addChargeKeepingSample,
    replaceCharges,
    appendCharges,
    removeCharge,
    loadSample,
    requestClear,
    disarmClear,
    isClearArmed
  };
}

// Browser UI bootstrap
if (typeof document !== 'undefined') {
  const $ = id => document.getElementById(id);

  function el(tag, text, cls) {
    const node = document.createElement(tag);
    if (text != null) node.textContent = text;
    if (cls) node.className = cls;
    return node;
  }

  function formatShortDate(date) {
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  }

  function formatMonthYear(year, monthIndex) {
    return new Date(year, monthIndex, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  }

  let safeStorage = null;
  try { safeStorage = window.localStorage; } catch { safeStorage = null; }

  const store = createStore(safeStorage);
  const now = new Date();
  let viewYear = now.getFullYear();
  let viewMonth = now.getMonth();
  let viewMode = 'grid';

  function showNotice(message) {
    const box = $('notice');
    box.hidden = !message;
    box.textContent = message || '';
  }

  function showAddError(message) {
    const box = $('addError');
    box.hidden = !message;
    box.textContent = message || '';
  }

  function syncClearButton() {
    const btn = $('clearAll');
    const hint = $('clearHint');
    const armed = store.isClearArmed();
    btn.dataset.armed = String(armed);
    btn.setAttribute('aria-pressed', String(armed));
    btn.textContent = armed ? 'Confirm clear?' : 'Clear all';
    btn.disabled = !armed && store.getState().charges.length === 0;
    hint.hidden = !armed;
    hint.textContent = armed ? 'Click again to clear only your saved calendar data.' : '';
  }

  function openDayDialog(year, monthIndex, day, items) {
    const date = new Date(year, monthIndex, day);
    $('dayDialogTitle').textContent = date.toLocaleDateString('en-US', {
      weekday: 'long', month: 'long', day: 'numeric', year: 'numeric'
    });
    const total = sumCents(items);
    $('dayDialogSub').textContent = items.length
      ? items.length + (items.length === 1 ? ' recurring charge · ' : ' recurring charges · ') + formatMoney(total) + ' on this day'
      : 'No recurring charges on this day.';

    const list = $('dayDialogList');
    list.replaceChildren();
    if (!items.length) {
      list.append(el('p', 'Nothing scheduled here yet.', 'subline'));
    } else {
      for (const item of items) {
        const row = el('div', null, 'day-dialog-item');
        const meta = el('div', null, 'day-dialog-meta');
        meta.append(el('strong', item.name));
        meta.append(el('span', item.clamped
          ? 'Billed on the ' + ordinal(item.originalDay) + ' · moved to the ' + ordinal(day) + ' this month'
          : 'Billed on the ' + ordinal(item.day) + ' of every month', 'subline'));

        const right = el('div', null, 'day-dialog-right');
        right.append(el('strong', formatMoney(item.cents)));
        const del = el('button', 'Remove', 'remove-btn');
        del.type = 'button';
        del.setAttribute('aria-label', 'Remove ' + item.name);
        del.onclick = () => {
          store.removeCharge(item.id);
          showNotice('');
          $('dayDialog').close();
          render();
        };
        right.append(del);

        row.append(meta, right);
        list.append(row);
      }
    }
    $('dayDialog').showModal();
  }

  function render() {
    const state = store.getState();
    const today = new Date();
    const todayKey = dateKey(today.getFullYear(), today.getMonth(), today.getDate());
    const model = buildMonthModel(state.charges, viewYear, viewMonth);
    const upcoming = findUpcomingCharges(state.charges, today, 7);

    // Source strip
    $('sourceBadge').textContent = state.isSample ? 'Sample data' : 'Saved in browser';
    const countLabel = state.charges.length + (state.charges.length === 1 ? ' recurring charge' : ' recurring charges');
    $('sourceSummary').textContent = state.isSample
      ? 'Invented example · ' + countLabel + ' · Paste or add your own anytime'
      : countLabel + ' · Stored locally on this device';
    syncClearButton();

    // Hero totals
    $('monthlyTotal').textContent = formatMoney(model.totalCents);
    $('yearlyTotal').textContent = formatMoney(model.totalCents * 12) + ' a year across ' + countLabel;
    if (model.heaviestDay != null) {
      $('heroFoot').textContent = 'Heaviest day in ' +
        new Date(viewYear, viewMonth, 1).toLocaleDateString('en-US', { month: 'short' }) +
        ': the ' + ordinal(model.heaviestDay) + ' (' + formatMoney(model.heaviestCents) + ')';
    } else {
      $('heroFoot').textContent = 'Add a charge below or paste a list to fill the month.';
    }

    // Next 7 days card
    $('upcomingWindow').textContent = formatShortDate(upcoming.start) + ' – ' + formatShortDate(upcoming.end);
    $('upcomingTotal').textContent = formatMoney(upcoming.totalCents) + ' due';
    const upList = $('upcomingList');
    upList.replaceChildren();
    if (!upcoming.items.length) {
      upList.append(el('p', state.charges.length
        ? 'Nothing hits in the next 7 days. Enjoy the quiet stretch.'
        : 'No charges on the calendar yet.', 'upcoming-empty'));
    } else {
      for (const item of upcoming.items) {
        const row = el('div', null, 'upcoming-item');
        const label = item.key === todayKey ? 'Today' : formatShortDate(item.date);
        row.append(el('span', label, 'upcoming-date'));
        const nameWrap = el('span', item.charge.name, 'upcoming-name');
        if (item.clamped) {
          nameWrap.append(document.createTextNode(' '));
          nameWrap.append(el('span', 'Day ' + item.originalDay + ' → ' + item.date.getDate(), 'moved-tag'));
        }
        row.append(nameWrap, el('strong', formatMoney(item.charge.cents), 'upcoming-amt'));
        upList.append(row);
      }
    }

    // Calendar header & view mode
    $('monthTitle').textContent = formatMonthYear(viewYear, viewMonth);
    $('clampedLegend').hidden = model.clampedCount === 0;
    const calCard = document.querySelector('.calendar-card');
    calCard.classList.toggle('mode-list', viewMode === 'list');
    $('viewGrid').setAttribute('aria-pressed', String(viewMode === 'grid'));
    $('viewList').setAttribute('aria-pressed', String(viewMode === 'list'));

    // Build month grid
    const grid = $('calendarGrid');
    grid.replaceChildren();
    for (let i = 0; i < model.firstWeekday; i++) {
      const pad = el('div', null, 'day-cell is-pad');
      pad.setAttribute('aria-hidden', 'true');
      grid.append(pad);
    }

    for (let day = 1; day <= model.daysInMonth; day++) {
      const key = dateKey(viewYear, viewMonth, day);
      const items = model.byDay.get(day) || [];
      const isToday = key === todayKey;
      const isUpcoming = upcoming.upcomingKeys.has(key);

      const cell = el('div', null, 'day-cell' + (isToday ? ' is-today' : '') + (isUpcoming ? ' is-upcoming' : ''));
      cell.setAttribute('role', 'gridcell');
      cell.dataset.day = String(day);
      if (isUpcoming) cell.dataset.upcoming = 'true';
      if (isToday) cell.dataset.today = 'true';

      const top = el('div', null, 'day-top');
      const num = el('span', String(day), 'day-num');
      if (isToday) num.append(el('span', 'Today', 'today-tag'));
      top.append(num);
      if (items.length > 1) {
        top.append(el('span', formatMoney(sumCents(items)), 'day-sum'));
      }
      cell.append(top);

      if (items.length) {
        const list = el('div', null, 'day-items');
        for (const item of items) {
          const chip = el('button', null, 'chip');
          chip.type = 'button';
          chip.title = item.name + ' · ' + formatMoney(item.cents);
          chip.setAttribute('aria-label', item.name + ', ' + formatMoney(item.cents) + ' on ' + formatShortDate(new Date(viewYear, viewMonth, day)));
          const line = el('span', null, 'chip-line');
          line.append(el('span', item.name, 'chip-name'), el('span', formatMoney(item.cents), 'chip-amt'));
          chip.append(line);
          if (item.clamped) {
            chip.append(el('span', 'Day ' + item.originalDay + ' → ' + day, 'moved-tag'));
          }
          chip.onclick = () => openDayDialog(viewYear, viewMonth, day, items);
          list.append(chip);
        }
        cell.append(list);
      }

      grid.append(cell);
    }

    const totalCells = model.firstWeekday + model.daysInMonth;
    const trailing = (7 - (totalCells % 7)) % 7;
    for (let i = 0; i < trailing; i++) {
      const pad = el('div', null, 'day-cell is-pad');
      pad.setAttribute('aria-hidden', 'true');
      grid.append(pad);
    }

    // Build chronological list view (used on mobile + optional desktop List mode)
    const listWrap = $('listWrap');
    listWrap.replaceChildren();
    const flat = [];
    for (let day = 1; day <= model.daysInMonth; day++) {
      const items = model.byDay.get(day);
      if (items) {
        for (const item of items) flat.push({ day, item });
      }
    }

    if (!flat.length) {
      listWrap.append(el('p', 'No recurring charges yet. Add one above or paste a list.', 'empty-state'));
    } else {
      for (const { day, item } of flat) {
        const key = dateKey(viewYear, viewMonth, day);
        const isToday = key === todayKey;
        const isUpcoming = upcoming.upcomingKeys.has(key);
        const row = el('div', null, 'list-row' + (isUpcoming ? ' is-upcoming' : ''));
        if (isUpcoming) row.dataset.upcoming = 'true';

        const dateCol = el('div', null, 'list-date');
        dateCol.append(el('span', formatShortDate(new Date(viewYear, viewMonth, day))));
        if (isToday) dateCol.append(el('span', 'Today', 'today-tag'));

        const main = el('div', null, 'list-main');
        main.append(el('span', item.name, 'list-name'));
        const badges = el('div', null, 'list-badges');
        if (isUpcoming) badges.append(el('span', 'Next 7 days', 'soon-tag'));
        if (item.clamped) badges.append(el('span', 'Moved from day ' + item.originalDay, 'moved-tag'));
        if (badges.childNodes.length) main.append(badges);

        const amt = el('strong', formatMoney(item.cents), 'list-amt');
        const del = el('button', 'Remove', 'remove-btn');
        del.type = 'button';
        del.setAttribute('aria-label', 'Remove ' + item.name);
        del.onclick = () => {
          store.removeCharge(item.id);
          showNotice('');
          render();
        };

        row.append(dateCol, main, amt, del);
        listWrap.append(row);
      }
    }

    // Short-month clamping explanation
    const clampNote = $('clampNote');
    if (model.clampedCount > 0) {
      const monthName = new Date(viewYear, viewMonth, 1).toLocaleDateString('en-US', { month: 'long' });
      clampNote.hidden = false;
      clampNote.textContent = monthName + ' has ' + model.daysInMonth + ' days, so ' +
        model.clampedCount + (model.clampedCount === 1 ? ' charge' : ' charges') +
        ' scheduled after the ' + ordinal(model.daysInMonth) +
        ' ' + (model.clampedCount === 1 ? 'is' : 'are') + ' placed on ' +
        monthName + ' ' + model.daysInMonth + '.';
    } else {
      clampNote.hidden = true;
      clampNote.textContent = '';
    }
  }

  // Event wiring
  $('addForm').addEventListener('submit', event => {
    event.preventDefault();
    showAddError('');
    const result = validateCharge({
      name: $('chargeName').value,
      amount: $('chargeAmount').value,
      day: $('chargeDay').value
    });
    if (!result.ok) {
      showAddError(result.error);
      return;
    }
    store.addChargeKeepingSample(result.charge);
    $('chargeName').value = '';
    $('chargeAmount').value = '';
    $('chargeDay').value = '';
    showNotice('');
    render();
    $('chargeName').focus();
  });

  $('openPaste').onclick = () => {
    store.disarmClear();
    syncClearButton();
    $('pasteError').hidden = true;
    $('pasteError').textContent = '';
    $('pasteDialog').showModal();
    $('pasteInput').focus();
  };

  function handlePasteSubmit(mode) {
    const parsed = parsePaste($('pasteInput').value);
    if (!parsed.charges.length) {
      $('pasteError').hidden = false;
      $('pasteError').textContent = parsed.notice;
      return;
    }
    if (mode === 'replace') store.replaceCharges(parsed.charges);
    else store.appendCharges(parsed.charges);
    $('pasteInput').value = '';
    $('pasteDialog').close();
    showNotice(parsed.notice);
    render();
  }

  $('pasteReplace').onclick = () => handlePasteSubmit('replace');
  $('pasteAppend').onclick = () => handlePasteSubmit('append');

  $('loadSample').onclick = () => {
    store.loadSample();
    showNotice('');
    showAddError('');
    render();
  };

  $('clearAll').onclick = () => {
    const outcome = store.requestClear();
    if (outcome.cleared) {
      showNotice('Cleared your saved calendar data from this browser.');
      render();
    } else {
      syncClearButton();
    }
  };

  $('prevMonth').onclick = () => {
    store.disarmClear();
    viewMonth--;
    if (viewMonth < 0) { viewMonth = 11; viewYear--; }
    render();
  };

  $('nextMonth').onclick = () => {
    store.disarmClear();
    viewMonth++;
    if (viewMonth > 11) { viewMonth = 0; viewYear++; }
    render();
  };

  $('goToday').onclick = () => {
    store.disarmClear();
    const t = new Date();
    viewYear = t.getFullYear();
    viewMonth = t.getMonth();
    render();
  };

  $('viewGrid').onclick = () => { viewMode = 'grid'; render(); };
  $('viewList').onclick = () => { viewMode = 'list'; render(); };

  for (const btn of document.querySelectorAll('dialog .close')) {
    btn.onclick = () => btn.closest('dialog').close();
  }

  render();
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    STORAGE_KEY,
    SAMPLE_CHARGES,
    formatMoney,
    daysInMonth,
    resolveDayForMonth,
    parseAmountToCents,
    parseDayOfMonth,
    validateCharge,
    parsePaste,
    sumCents,
    buildMonthModel,
    findUpcomingCharges,
    createStore
  };
}
