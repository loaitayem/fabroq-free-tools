/* (c) 2026 FABROQ LLC. Terms of use: https://loaitayem.github.io/fabroq-free-tools/terms/ */
"use strict";
// The bundled example also works on file URLs without reading another local file.
const sample = "Date,Description,Amount\n2026-06-02,SAMPLE SPOTIFY USA,-11.99\n2026-06-05,SAMPLE NFLX *BILLING,-15.49\n2026-06-07,\"SAMPLE CORNER GROCERY, MARKET\",-143.27\n2026-06-10,SAMPLE METRO TRANSIT,-38.27\n2026-06-14,SAMPLE PLANET FITNESS,-24.99\n2026-06-17,SAMPLE DROPBOX *PLUS,-11.99\n2026-06-21,SAMPLE AUDIBLE,-14.99\n2026-06-23,SAMPLE RIVER BOOKS,-58.51\n2026-06-28,SAMPLE DEPOSIT,900.00\n2026-07-02,SAMPLE SPOTIFY USA,-11.99\n2026-07-05,SAMPLE NETFLIX.COM,-15.49\n2026-07-07,\"SAMPLE CORNER GROCERY, MARKET\",-163.67\n2026-07-12,SAMPLE METRO TRANSIT,-92.84\n2026-07-14,SAMPLE PLANET FITNESS,-24.99\n2026-07-17,SAMPLE DROPBOX *PLUS,-11.99\n2026-07-21,SAMPLE AUDIBLE,-14.99\n2026-07-23,SAMPLE CITY BIKE REPAIR,-113.54\n2026-07-28,SAMPLE DEPOSIT,900.00\n2026-08-02,SAMPLE SPOTIFY USA,-11.99\n2026-08-05,SAMPLE NFLX *BILLING,-15.49\n2026-08-07,\"SAMPLE CORNER GROCERY, MARKET\",-106.32\n2026-08-14,SAMPLE METRO TRANSIT,-45.74\n2026-08-14,SAMPLE PLANET FITNESS,-24.99\n2026-08-17,SAMPLE DROPBOX *PLUS,-11.99\n2026-08-21,SAMPLE AUDIBLE,-14.99\n2026-08-23,SAMPLE CAFE GROVE,-27.99\n2026-08-28,SAMPLE DEPOSIT,900.00\n2026-09-02,SAMPLE SPOTIFY USA,-11.99\n2026-09-05,SAMPLE NETFLIX.COM,-15.49\n2026-09-07,\"SAMPLE CORNER GROCERY, MARKET\",-164.73\n2026-09-16,SAMPLE METRO TRANSIT,-86.84\n2026-09-14,SAMPLE PLANET FITNESS,-24.99\n2026-09-17,SAMPLE DROPBOX *PLUS,-11.99\n2026-09-21,SAMPLE AUDIBLE,-14.99\n2026-09-23,SAMPLE TRAIL OUTFITTERS,-184.48\n2026-09-28,SAMPLE DEPOSIT,900.00\n2026-10-02,SAMPLE SPOTIFY USA,-11.99\n2026-10-05,SAMPLE NFLX *BILLING,-15.49\n2026-10-07,\"SAMPLE CORNER GROCERY, MARKET\",-143.92\n2026-10-18,SAMPLE METRO TRANSIT,-26.37\n2026-10-14,SAMPLE PLANET FITNESS,-24.99\n2026-10-17,SAMPLE DROPBOX *PLUS,-11.99\n2026-10-21,SAMPLE AUDIBLE,-14.99\n2026-10-23,SAMPLE HARBOR DINER,-67.76\n2026-10-28,SAMPLE DEPOSIT,900.00\n2026-11-02,SAMPLE SPOTIFY USA,-11.99\n2026-11-05,SAMPLE NETFLIX.COM,-16.99\n2026-11-07,\"SAMPLE CORNER GROCERY, MARKET\",-196.26\n2026-11-20,SAMPLE METRO TRANSIT,-78.54\n2026-11-14,SAMPLE PLANET FITNESS,-24.99\n2026-11-17,SAMPLE DROPBOX *PLUS,-11.99\n2026-11-21,SAMPLE AUDIBLE,-14.99\n2026-11-23,SAMPLE OAK HOME GOODS,-104.25\n2026-11-28,SAMPLE DEPOSIT,900.00\n";
const rules = [
  ["NETFLIX", "Netflix"],
  ["NFLX", "Netflix"],
  ["HULU", "Hulu"],
  ["DISNEY PLUS", "Disney+"],
  ["DISNEYPLUS", "Disney+"],
  ["HBO MAX", "Max (HBO Max)"],
  ["PARAMOUNT", "Paramount+"],
  ["PEACOCK", "Peacock"],
  ["CRUNCHYROLL", "Crunchyroll"],
  ["STARZ", "Starz"],
  ["SHOWTIME", "Showtime"],
  ["SLING", "Sling TV"],
  ["FUBO", "fuboTV"],
  ["DIRECTV", "DIRECTV"],
  ["ESPN", "ESPN"],
  ["YOUTUBE", "YouTube (Premium / TV / Music)"],
  ["SPOTIFY", "Spotify"],
  ["PANDORA", "Pandora"],
  ["SIRIUSXM", "SiriusXM"],
  ["TIDAL", "TIDAL"],
  ["DEEZER", "Deezer"],
  ["AUDIBLE", "Audible"],
  ["KINDLE UNLTD", "Kindle Unlimited"],
  ["SCRIBD", "Everand (Scribd)"],
  ["EVERAND", "Everand (Scribd)"],
  ["NYTIMES", "The New York Times"],
  ["WSJ", "The Wall Street Journal"],
  ["WASHINGTONPOST", "The Washington Post"],
  ["AMAZON PRIME", "Amazon Prime"],
  ["PRIME VIDEO", "Amazon Prime Video"],
  ["DASHPASS", "DoorDash DashPass"],
  ["UBER ONE", "Uber One"],
  ["INSTACART", "Instacart"],
  ["APPLE.COM/BILL", "Apple subscriptions (App Store, iCloud+, Music, TV+)"],
  ["ITUNES.COM/BILL", "Apple subscriptions (App Store, iCloud+, Music, TV+)"],
  ["GOOGLE ONE", "Google One"],
  ["GOOGLE STORAGE", "Google One"],
  ["DROPBOX", "Dropbox"],
  ["ICLOUD", "iCloud+"],
  ["MICROSOFT 365", "Microsoft 365"],
  ["ADOBE", "Adobe"],
  ["CANVA", "Canva"],
  ["NOTION LABS", "Notion"],
  ["EVERNOTE", "Evernote"],
  ["GRAMMARLY", "Grammarly"],
  ["GITHUB", "GitHub"],
  ["ZOOM.US", "Zoom"],
  ["SLACK", "Slack"],
  ["MAILCHIMP", "Mailchimp"],
  ["SQUARESPACE", "Squarespace"],
  ["GODADDY", "GoDaddy"],
  ["NAMECHEAP", "Namecheap"],
  ["WIX.COM", "Wix"],
  ["SHOPIFY", "Shopify"],
  ["YNAB", "YNAB (You Need A Budget)"],
  ["LINKEDIN", "LinkedIn (Premium)"],
  ["CHATGPT", "ChatGPT (OpenAI)"],
  ["OPENAI", "OpenAI"],
  ["ANTHROPIC", "Claude (Anthropic)"],
  ["CLAUDE.AI", "Claude (Anthropic)"],
  ["XBOX", "Xbox (Game Pass / Live)"],
  ["PLAYSTATION", "PlayStation (Plus / Network)"],
  ["NINTENDO", "Nintendo (Switch Online)"],
  ["TWITCH", "Twitch"],
  ["1PASSWORD", "1Password"],
  ["LASTPASS", "LastPass"],
  ["DASHLANE", "Dashlane"],
  ["NORDVPN", "NordVPN"],
  ["EXPRESSVPN", "ExpressVPN"],
  ["MCAFEE", "McAfee"],
  ["NORTON", "Norton"],
  ["MALWAREBYTES", "Malwarebytes"],
  ["PATREON", "Patreon"],
  ["PELOTON", "Peloton"],
  ["PLANET FITNESS", "Planet Fitness"],
  ["LA FITNESS", "LA Fitness"],
  ["ANYTIME FITNESS", "Anytime Fitness"],
  ["ORANGETHEORY", "Orangetheory Fitness"],
  ["YMCA", "YMCA"],
  ["NOOM", "Noom"],
  ["HEADSPACE", "Headspace"],
  ["DUOLINGO", "Duolingo"],
  ["MASTERCLASS", "MasterClass"],
  ["COURSERA", "Coursera"],
  ["SKILLSHARE", "Skillshare"],
  ["HELLOFRESH", "HelloFresh"],
  ["BLUE APRON", "Blue Apron"],
  ["SPECTRUM", "Spectrum"],
  ["XFINITY", "Xfinity"],
  ["VERIZON", "Verizon"],
  ["T-MOBILE", "T-Mobile"],
];
const $ = id => document.getElementById(id);
function el(tag, text, cls) {
  const node = document.createElement(tag);
  if (text != null) node.textContent = text;
  if (cls) node.className = cls;
  return node;
}
function clean(s) {
  return s.toUpperCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}
const names = rules.map(([key, value]) => [' ' + clean(key) + ' ', value]);
function merchant(raw) {
  const normalized = clean(raw);
  const rule = names.find(([key]) => (' ' + normalized + ' ').includes(key));
  if (rule) return rule[1];
  const short = normalized.replace(/^(?:(?:SAMPLE|POS|DEBIT CARD|PURCHASE|RECURRING|PAYPAL|CARD PURCHASE) )+/, '')
    .replace(/(?: (?:\d{3,}|[A-Z]{0,3}\d{6,}))+$/, '');
  return (short || normalized || raw).toLowerCase().replace(/\b[a-z]/g, c => c.toUpperCase());
}

// Read quoted delimiters, escaped quotes, CRLF and multiline descriptions.
function rows(text, separator) {
  const result = [];
  let quoted = false, field = '', row = [];
  for (let i = 0; i <= text.length; i++) {
    const c = text[i];
    if (c === '"') {
      if (quoted && text[i+1] === '"') { field += '"'; i++; }
      else if (quoted || field.trim() === '') quoted = !quoted;
      else field += c;
    } else if (!quoted && (c === separator || c === '\n' || c === '\r' || c === undefined)) {
      row.push(field.trim());
      field = '';
      if (c !== separator) {
        if (row.some(Boolean)) result.push(row);
        row = [];
      }
    } else field += c;
  }
  if (quoted) throw Error('An opening quote has no closing quote. Check the CSV and try again.');
  return result;
}
function columns(text) {
  text = text.trim();
  const header = text.split(/[\r\n]/, 1)[0];
  const sep = [',',';','\t'].sort((a,b) => header.split(b).length - header.split(a).length)[0];
  const [titles = [], ...data] = rows(text, sep);
  const keys = titles.map(clean);
  const index = (...labels) => labels.map(label => keys.indexOf(label)).find(n => n >= 0);
  const date = index('DATE','TRANSACTION DATE','POSTED DATE','POST DATE','POSTING DATE','TRANSACTION TIME','BOOKING DATE','TRAN DATE','COMPLETED DATE');
  const description = index('DESCRIPTION','MERCHANT','MERCHANT NAME','PAYEE','TRANSACTION DESCRIPTION','NAME','MEMO','DETAILS','NARRATIVE','TRANSACTION DETAILS','PARTICULARS');
  const amount = index('AMOUNT','TRANSACTION AMOUNT','AMOUNT USD','USD AMOUNT','VALUE','AMOUNT EUR','AMOUNT GBP','AMOUNT CAD');
  const debit = index('DEBIT','DEBITS','DEBIT AMOUNT','WITHDRAWAL','WITHDRAWALS','MONEY OUT','CHARGE','CHARGES');
  if (date == null || description == null || (amount ?? debit) == null)
    throw Error('Include a header with Date, Description and Amount (or Debit), followed by your transactions.');
  if (!data.length) throw Error('There are no transactions under the header.');
  const type = index('TYPE','TRANSACTION TYPE','DEBIT CREDIT','CREDIT DEBIT','DR CR');
  const items = data.map(row => ({
    rawDate: row[date] || '', name: row[description] || '',
    blank: !row[amount ?? debit], value: cents(row[amount ?? debit] || ''), type: clean(row[type] || '')
  }));
  const split = amount == null;
  const votes = items.reduce((sum, t) => {
    if (!t.value) return sum;
    const sign = Math.sign(t.value);
    if (/^(PURCHASE|DEBIT|SALE|DR)$/.test(t.type)) return sum + sign * 3;
    if (/^(REFUND|CREDIT|PAYMENT|CR)$/.test(t.type)) return sum - sign * 3;
    return sum + sign;
  }, 0);
  const dmy = items.some(t => /^(1[3-9]|2\d|3[01])[-/.]\d{1,2}[-/.]/.test(t.rawDate));
  const currency = text.includes('€') ? 'EUR' : text.includes('£') ? 'GBP' : text.includes('₹') ? 'INR'
    : header.match(/\b(USD|CAD|EUR|GBP|AUD|INR|NZD|CHF)\b/i)?.[1].toUpperCase() || 'USD';
  const input = {items, split, sign: votes > 0 ? 1 : -1, order: dmy ? 'dmy' : 'mdy', currency};
  return dmy ? input : chooseOrder(input);
}
// 01/07 can be January 7 or July 1. When no date in the file settles it, read the file both ways: the right
// order finds more repeating charges and keeps the rows in date order. The reader is told which one was used.
function chooseOrder(input) {
  const numeric = input.items.map(t => t.rawDate.match(/^(\d{1,2})[-/.](\d{1,2})[-/.]\d{1,4}/)).filter(Boolean);
  const open = numeric.find(d => d[1] !== d[2]);
  if (!open || numeric.some(d => Number(d[2]) > 12)) return input;
  const score = order => {
    const dates = input.items.map(t => readDate(t.rawDate,order)).filter(Boolean).map(Number);
    let up = 0, down = 0;
    for (let i=1; i<dates.length; i++) { if (dates[i] > dates[i-1]) up++; if (dates[i] < dates[i-1]) down++; }
    let found = 0;
    try {
      const {matches,count} = analyze({...input,order},false); // names joined on a guess must not settle the date order
      found = matches.length;
      // A few days of one month, read the wrong way, all land on one day of many months and daily coffee looks like a
      // subscription. Believe such a reading only when every purchase belongs to a repeating charge.
      if (new Set(dates.map(d => new Date(d).getUTCDate())).size === 1 &&
          matches.reduce((sum,m) => sum + m.history.length,0) < count) found = -1;
    } catch { /* the caller reports unreadable files */ }
    return [found, -Math.min(up,down)];
  };
  const a = score('mdy'), b = score('dmy');
  const order = b[0] > a[0] || b[0] === a[0] && b[1] > a[1] ? 'dmy' : 'mdy';
  return {...input, order, unsure: open[0]};
}
function cents(input) {
  let s = input.replace(/[−–]/g,'-').replace(/[$€£₹\s]/g,'').replace(/^(USD|CAD|EUR|GBP|AUD|INR|NZD|CHF)/i,'');
  if (/^\(.*\)$/.test(s)) s = '-' + s.slice(1,-1);
  if (/,\d{1,2}$/.test(s)) {
    if (!/^[+-]?(?:\d{1,3}(?:\.\d{3})*|\d+),\d{1,2}$/.test(s)) return NaN;
    s = s.replace(/\./g,'').replace(',','.');
  }
  if (!/^[+-]?(?:(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,2})?|\.\d{1,2})$/.test(s)) return NaN;
  const value = Math.round(Number(s.replace(/,/g,'')) * 100);
  return Number.isSafeInteger(value) ? value : NaN;
}
function readDate(raw, order) {
  const parts = raw.match(/^(\d{1,4})[-/.](\d{1,2})[-/.](\d{1,4})(?:[ T]\d\d?:.*)?$/);
  if (!parts) return null;
  let [y,m,d] = parts[1].length === 4 ? [parts[1],parts[2],parts[3]]
    : order === 'dmy' ? [parts[3],parts[2],parts[1]] : [parts[3],parts[1],parts[2]];
  y = Number(y) + (y.length === 2 ? 2000 : 0);
  const date = new Date(Date.UTC(y, m - 1, Number(d)));
  return y >= 1900 && y < 10000 && date.getUTCMonth() === m - 1 && date.getUTCDate() === Number(d) ? date : null;
}
const periods = [
  ['Weekly',52,7,1],['Every 2 weeks',26,14,2],['Monthly',12,30.44,4],
  ['Quarterly',4,91.31,6],['Yearly',1,365.25,8]
];
function findMatches(group) {
  // Split on timing gaps and on large changes in price to avoid counting irregular visits.
  const matches = [];
  for (const [label, perYear, days, tolerance] of periods) {
    let start = 0, low = group[0].cost, high = low;
    for (let i=1; i<=group.length; i++) {
      const t = group[i];
      const gap = t && (t.date - group[i-1].date) / 86400000;
      if (t && Math.abs(gap-days) <= tolerance &&
          Math.max(t.cost,high) <= Math.min(t.cost,low)*1.2) {
        low = Math.min(low,t.cost);
        high = Math.max(high,t.cost);
        continue;
      }
      if (i-start >= 3) {
        const last = group[i-1];
        matches.push({label, perYear, last, history:group.slice(start,i), yearly:last.cost*perYear});
      }
      start = i;
      low = high = t?.cost;
    }
  }
  return matches.sort((a,b) => b.last.date - a.last.date)[0];
}
// An unlisted merchant can be written several ways: a store number, a company ending, a word cut short by the bank.
const ruled = new Set(rules.map(([,value]) => value));
function nameWords(name) {
  const all = clean(name).split(' '), words = all.filter(word => !/\d/.test(word)), tag = all.filter(word => /\d/.test(word));
  while (words.length > 1 && /^(INC|LLC|LTD|CORP|GMBH|COM|[A-Z]{2})$/.test(words.at(-1))) {
    const end = words.pop();
    if (end.length === 2) tag.push(end);
  }
  // Two names that each carry a number or a state, and not the same one, are two places or two plans.
  return Object.assign(words,{tag:tag.join(' ')});
}
function sameName(a, b) {
  return !(a.tag && b.tag && a.tag !== b.tag) && a.length === b.length && a.join('').length >= 6 && b.join('').length >= 6 && a.every((word,i) => word === b[i] ||
    i === a.length-1 && Math.min(word.length,b[i].length) >= 3 && (word.startsWith(b[i]) || b[i].startsWith(word)));
}
// Join such names only when every charge under all of them then fits one steady rhythm, so two real services stay apart.
function joinNames(groups) {
  const sets = [], shelf = new Map();
  for (const [name, group] of groups) {
    const words = nameWords(name);
    // Names that can be the same share every word but the last, and its first three letters. Compare only those,
    // and no more than 50: a shop that writes a new code on every purchase would freeze the page.
    const key = [...words.slice(0,-1),(words.at(-1) || '').slice(0,3)].join(' ');
    const near = ruled.has(name) ? [] : shelf.get(key) || [];
    const set = near.find(s => s.names.every(other => sameName(words,other)));
    if (set) { set.names.push(words); set.groups.push(group); continue; }
    const fresh = {names:[words], groups:[group]};
    sets.push(fresh);
    if (!ruled.has(name) && near.length < 50) shelf.set(key,[...near,fresh]);
  }
  return sets.flatMap(s => {
    if (s.groups.length === 1) return s.groups;
    const all = s.groups.flat().sort((a,b) => a.date - b.date);
    const match = findMatches(all);
    // Two monthly plans half a month apart look like one every 2 weeks, so join only to a month or longer.
    // Visits vary in price; a plan keeps its price, with one change at most.
    const changes = all.filter((t,i) => i && t.cost !== all[i-1].cost).length;
    return match?.history.length === all.length && match.perYear <= 12 && changes < 2 ? [all] : s.groups;
  });
}
function analyze(input, join = true) {
  const purchases = [], months = new Map(), groups = new Map();
  let skipped = 0, ignored = 0;
  for (const item of input.items) {
    const date = readDate(item.rawDate, input.order);
    const cost = input.split ? Math.abs(item.value) : item.value * input.sign;
    if (input.split && item.blank) { ignored++; continue; }
    if (!date || !item.name || !Number.isFinite(cost)) { skipped++; continue; }
    if (cost <= 0 || /^(CREDIT|CR|REFUND|DEPOSIT|PAYMENT RECEIVED)$/.test(item.type)) { ignored++; continue; }
    purchases.push({date, cost, raw:item.name, merchant:merchant(item.name)});
  }
  if (!purchases.length && !ignored) throw Error('No readable purchases. Use dates like 2026-03-15 and amounts like -19.95.');
  purchases.sort((a,b) => a.date - b.date);
  for (const t of purchases) {
    const key = t.date.toISOString().slice(0,7);
    if (!months.has(key)) months.set(key,{date:t.date,total:0,rows:[]});
    const month = months.get(key);
    month.total += t.cost;
    month.rows.push(t);
    if (!groups.has(t.merchant)) groups.set(t.merchant,[]);
    groups.get(t.merchant).push(t);
  }
  const matches = (join ? joinNames(groups) : [...groups.values()]).map(findMatches).filter(Boolean).sort((a,b) => b.yearly - a.yearly);
  return {months:[...months.values()], matches, skipped, ignored, count:purchases.length};
}
let current, format;
const money = n => format.format(n/100);
function dateLabel(date, day = true) {
  return date.toLocaleDateString('en-US',{month:'short',day:day?'numeric':undefined,year:'numeric',timeZone:'UTC'});
}
function detail(title, subtitle, rows) {
  $('detailTitle').textContent = title;
  $('detailText').textContent = subtitle;
  $('transactions').replaceChildren();
  for (const t of [...rows].reverse()) {
    const line = el('div',null,'transaction');
    const desc = el('div',t.raw);
    desc.append(el('small',dateLabel(t.date)));
    line.append(desc,el('strong',money(t.cost)));
    $('transactions').append(line);
  }
  $('detail').showModal();
  $('detail').scrollTop = 0;
}
function svgNode(tag, attrs) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [key,value] of Object.entries(attrs)) node.setAttribute(key,value);
  return node;
}
$('detail').onclose = () => {
  $('transactions').replaceChildren();
  $('detailTitle').textContent = $('detailText').textContent = '';
};
function chart(months) {
  const bars = $('bars');
  bars.replaceChildren();
  $('range').textContent = '';
  if (!months.length) {
    bars.append(el('p','No purchases. Check the sign in Import settings.'));
    return;
  }
  const first = months[0].date, end = months.at(-1).date;
  const short = date => date.toLocaleString('en-US',{month:'short',timeZone:'UTC'});
  const crossesYear = first.getUTCFullYear() !== end.getUTCFullYear();
  $('range').textContent = (months.length === 1 ? '' : (crossesYear ? dateLabel(first,false) : short(first))+' – ')+dateLabel(end,false);
  const peak = months.reduce((n,m) => Math.max(n,m.total),0);
  for (const m of months) {
    const value = money(m.total);
    const label = dateLabel(m.date,false);
    const button = el('button',null,'bar');
    button.setAttribute('aria-label', 'Review ' + label + ', ' + value);
    const height = Math.max(2, 110 * m.total/peak);
    const graph = svgNode('svg',{viewBox:'0 0 52 '+height,height,preserveAspectRatio:'none','aria-hidden':'true'});
    graph.append(svgNode('rect',{x:0,y:0,width:52,height,rx:Math.min(5,height/2)}));
    button.append(el('b',value),graph,el('span',crossesYear ? label : short(m.date)));
    button.onclick = () => detail(label,value+' spent across '+m.rows.length+(m.rows.length===1?' purchase':' purchases'),m.rows);
    bars.append(button);
  }
  bars.scrollLeft = bars.scrollWidth;
}
// Only fixed icon paths are used here. Statement text always goes through textContent.
const logos = new Map([
  ['Netflix',['netflix','#ee1421','M5 3h5l6 15V3h5v21l-5-.7L10 9v14.3L5 24Z']],
  ['Dropbox',['dropbox','#1961ff','M7 2l6 4-6 4-6-4Zm12 0 6 4-6 4-6-4ZM7 10l6 4-6 4-6-4Zm12 0 6 4-6 4-6-4Zm-6 6 6 4-6 4-6-4Z']],
  ['Planet Fitness',['planet','#ffdb55','M1 11h24v4H1zM4 7h3v12H4zm4-2h3v16H8zm7 0h3v16h-3zm4 2h3v12h-3z']],
  ['Audible',['audible','#d77b00','M1 12l12 9 12-9v3L13 24 1 15Zm3 0Q13 0 22 12 13 6 4 12Zm4 2q5-7 10 0-5-3-10 0Z']],
  ['Spotify',['spotify','#32dc7d','M13 1a12 12 0 1 0 .001 0']]
]);
function icon(name) {
  const logo = el('span',null,'logo');
  logo.setAttribute('aria-hidden','true');
  if (!logos.has(name)) logo.textContent = Array.from(name)[0].toUpperCase();
  else {
    const [cls,fill,d] = logos.get(name);
    logo.classList.add(cls);
    const svg = svgNode('svg',{viewBox:'0 0 26 26'});
    svg.append(svgNode('path',{d,fill}));
    if (name === 'Spotify') svg.append(svgNode('path',{d:'M5 9Q13 6 21 10M6 13Q13 10 20 14M7 17Q13 15 19 18',fill:'none',stroke:'#122721','stroke-width':2,'stroke-linecap':'round'}));
    logo.append(svg);
  }
  return logo;
}
function review(matches) {
  const list = $('list');
  list.replaceChildren();
  if (!matches.length) list.append(el('p','No steady pattern found. Try a longer statement with three or more charges per merchant.','empty'));
  function update() {
    const selected = matches.filter(m => m.confirmed);
    const value = selected.reduce((sum,m) => sum + m.yearly,0);
    $('confirmed').textContent = selected.length+' of '+matches.length+' confirmed'+
      (selected.length ? ' · '+money(value/12)+'/mo' : '');
  }
  update();
  for (const m of matches) {
    const row = el('div',null,'grid entry');
    const merchant = el('button',null,'merchant');
    const name = el('span',m.last.merchant,'name');
    const diff = m.last.cost - m.history.at(-2).cost;
    if (diff) name.append(el('span',(diff>0 ? '↑ ' : '↓ ')+money(Math.abs(diff)),'pill'));
    merchant.append(icon(m.last.merchant),name);
    merchant.setAttribute('aria-label','View '+m.last.merchant+' charge history');
    merchant.onclick = () => detail(m.last.merchant,m.history.length+' charges · '+m.label+
      ' · '+money(m.yearly)+' per year at the latest rate',m.history);
    const confirm = el('button','Confirm','review');
    confirm.setAttribute('aria-pressed','false');
    confirm.setAttribute('aria-label','Confirm '+m.last.merchant);
    confirm.onclick = () => {
      m.confirmed = !m.confirmed;
      confirm.setAttribute('aria-pressed',String(m.confirmed));
      confirm.textContent = m.confirmed ? '✓ Confirmed' : 'Confirm';
      update();
    };
    row.append(merchant,el('span',m.label,'cadence'),el('span',dateLabel(m.last.date),'date'),
      el('strong',money(m.last.cost),'amount'),confirm);
    list.append(row);
  }
}
function render(input) {
  const {months,matches,skipped,ignored,count} = analyze(input);
  current = input;
  format = new Intl.NumberFormat('en-US',{style:'currency',currency:input.currency});
  $('sourceName').textContent = input.demo ? 'Sample data' : input.title;
  $('summary').textContent = (input.example ? 'Invented example · ' : '')+count+(count===1?' purchase · ':' purchases · ')+ignored+' excluded'+
    (input.demo ? '' : ' · '+(input.split?'Debit column':input.sign>0?'Positive purchases':'Negative purchases')+
      ' · '+input.currency+' · '+(input.order==='mdy'?'M/D/Y':'D/M/Y'));
  $('download').hidden = !input.demo;
  $('reset').hidden = $('settings').hidden = input.demo;
  $('notice').hidden = !skipped && !input.unsure;
  $('notice').textContent = [
    input.unsure && 'The dates in this file can be read two ways. '+input.unsure+' was read as '+
      dateLabel(readDate(input.unsure,input.order))+'. If that is wrong, change the date order in Import settings.',
    skipped && skipped+(skipped===1?' row':' rows')+' skipped. Check dates, descriptions and amounts.'
  ].filter(Boolean).join(' ');
  const yearly = matches.reduce((sum,m) => sum + m.yearly,0);
  $('monthly').textContent = money(yearly/12);
  $('monthly').closest('.hero').classList.toggle('wide',money(yearly/12).length>7);
  $('annual').textContent = money(yearly)+' per year';
  $('matches').textContent = matches.length+' likely subscription'+(matches.length===1?'':'s');
  $('count').textContent = matches.length;
  chart(months);
  review(matches);
}
function load(text,title,demo=false) {
  render({...columns(text),title,demo,example:demo || text.trim().replaceAll('\r','') === sample.trim()});
}
function warn(message) {
  $('notice').hidden = false;
  $('notice').textContent = message+' The previous results are still shown.';
}
for (const button of document.querySelectorAll('[data-open]')) {
  button.onclick = () => {
    const dialog = $(button.dataset.open);
    dialog.showModal();
    dialog.scrollTop = 0;
    if (dialog.id === 'paste') $('csv').focus();
  };
}
for (const button of document.querySelectorAll('.close')) button.onclick = () => button.closest('dialog').close();
$('paste').onclose = () => { $('csv').value = $('pasteError').textContent = ''; };
$('scan').onclick = () => {
  try {
    load($('csv').value,'Pasted CSV');
    $('paste').close();
  } catch (e) { $('pasteError').textContent = e.message; }
};
$('choose').onclick = () => $('file').click();
$('file').onchange = () => {
  const file = $('file').files[0];
  $('file').value = '';
  if (!file) return;
  const reader = new FileReader();
  $('choose').disabled = true;
  document.querySelector('[data-open=paste]').disabled = $('reset').disabled = true;
  reader.onloadend = () => {
    $('choose').disabled = $('reset').disabled = document.querySelector('[data-open=paste]').disabled = false;
  };
  reader.onerror = () => warn('Could not read this file.');
  reader.onload = () => {
    try { load(reader.result,file.name); }
    catch (e) { warn(e.message); }
  };
  reader.readAsText(file);
};
$('settings').onclick = () => {
  $('sign').disabled = current.split;
  $('sign').parentElement.hidden = current.split;
  for (const key of ['sign','order','currency']) $(key).value = current[key];
  $('optionError').textContent = '';
  $('options').showModal();
};
$('apply').onclick = () => {
  try {
    render({...current,unsure:null,sign:Number($('sign').value),order:$('order').value,currency:$('currency').value});
    $('options').close();
  } catch (e) { $('optionError').textContent = e.message; }
};
$('reset').onclick = () => load(sample,'Sample data',true);
$('reset').click();
