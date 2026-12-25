/* (c) 2026 FABROQ LLC. Terms of use: https://loaitayem.github.io/fabroq-free-tools/terms/ */
// Finds what Excel changed in a saved table and what can be put back. A value goes back unasked only when the rest of the file shows what it was. Everything else is a question.
import { saved, accents, MON } from './excel.js';

const LATE = { MA: '010-027 055', RI: '028-029', NH: '030-038', ME: '039-049', VT: '050-054 056-059', CT: '060-069', NJ: '070-089', NY: '005 063', PR: '006-007 009', VI: '008', AE: '090-098' };
const NAMES = { MASSACHUSETTS: 'MA', 'RHODE ISLAND': 'RI', 'NEW HAMPSHIRE': 'NH', MAINE: 'ME', VERMONT: 'VT', CONNECTICUT: 'CT', 'NEW JERSEY': 'NJ', 'NEW YORK': 'NY', 'PUERTO RICO': 'PR' };
const USA = new Set('AL AK AZ AR CA CO CT DE FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY DC PR VI GU AE AP AA'.split(' '));
const minus = (a, b) => { const k = new Set(b); return a.filter(x => !k.has(x)) };
const inState = (zip, st) => { const z = zip.slice(0, 3); return (LATE[st] || '').split(' ').some(g => { const [a, b = a] = g.split('-'); return a && z >= a && z <= b }) };
export const mod10 = d => { let s = 0; for (let i = d.length - 2, w = 3; i >= 0; i--, w = 4 - w) s += +d[i] * w; return (10 - s % 10) % 10 === +d[d.length - 1] };
const isbn10 = d => [...d].reduce((s, x, i) => s + (10 - i) * x, 0) % 11 === 0;
const isbn10x = v => [...v.toUpperCase()].reduce((s, x, i) => s + (10 - i) * (x === 'X' ? 10 : +x), 0) % 11 === 0;
const routing = d => [...d].reduce((s, x, i) => s + [3, 7, 1][i % 3] * x, 0) % 10 === 0 && /^(0[1-9]|1[0-2])/.test(d);
const words = h => ` ${h.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase().replace(/[^a-z0-9#]+/g, ' ').trim()} `;
const has = (h, re) => new RegExp(` (${re})s? `).test(h);
const NOTCODE = 'phone|telephone|tel|mobile|cell|fax|qty|quantity|amount|amt|price|cost|total|count|age|year|date|sum|balance|rate|score|weight|height|size|stock|units|sales|hours|days|percent|lat|latitude|longitude|lng|lon|number of .*|rank|no of .*|num of .*';
const CODE = 'id|code|sku|no|num|nr|number|#|account|acct|part|item|employee|badge|member|ref|reference|extension|ext|order|invoice|customer|ticket|serial|case|plu|store|branch|dept|department';
const MONEY = NOTCODE + '|subtotal|discount|tax|revenue|income|turnover|profit|loss|budget|value|gdp|population|views|followers|timestamp|time|epoch|unix|ms|bytes|usd|eur|gbp|idr|vnd|krw|jpy', BARS = 'upc|ean|gtin|barcode|bar code|upca|upc a|ean13|ean 13|isbn|isbn13|isbn 13|asin|imei|iccid|tracking|tracking number|card|iban';
const CENTS = 'amount|amt|price|cost|total|subtotal|balance|sales|discount|tax|revenue|income|turnover|profit|loss|budget|usd|eur|gbp|fee|charge|refund|payment|paid|wage|salary|msrp|rrp', MEASURE = 'weight|height|width|length|depth|size|sizing|qty|quantity|count|units|age|year|score|rate|percent|percentage|pct|ratio|share|margin|markup|hours|days|stock';
const SIZES = 'size|sizing|pack|pk|age|grade|range|ratio|fraction|dimension|score|set|case|carton|bundle', NODAY = 'size|sizing|pack|pk|age|age group|grade|ratio|fraction|dimension|carton|bundle';
const DAYS = 'date|day|birthday|dob|born|month|due|deadline|when|period|week|anniversary|time';
const KINDS = 'size|sizing|colou?r|shade|variant|variation|option|option\\d|type|kind|style|volume|weight|grams|length|waist|width|height|pack|set|case|carton|bundle|scent|flavou?r|material|finish|edition|format|model|count|units|pieces';
const PLACE = 'bin|shelf|shelves|rack|aisle|slot|position|location|loc|place|store|branch|warehouse|depot|room|zone|city|town|state|province|region|country|zip|postcode|postal|address|street|customer|client|buyer|recipient|seller|vendor|supplier|contact|name|person|employee|email|e mail|phone|telephone|mobile|channel|market', EVENT = 'tracking|shipment|parcel|waybill|awb|label|order|invoice|transaction|payment|receipt|confirmation|reference|ref|booking|case|ticket|return (no|num|number|id|code|ref|reference|label|#)|refund|rma|claim|payout|sscc';
const UNIT = 'imei\\d?|meid|serial|sn|s n|s ns|sim|esim|iccid|gift card|gift code|lot|batch|batches|device|rfid|microchip|pallet|lpn|engine|chassis|frame|check|licen[sc]e|voucher|coupon|certificate|activation|registration|vin|asset|warranty|policy|cheque|card'; // one per piece, not one per product
// a format the row names: UPC-A, UPC E, EAN 8, GTIN-14, ITF-14, a length as 12 or 13 digits, or a number alone between commas, slashes or bars, as in 12/13/14 or 13 / GTIN-14. A number beside other words counts something else: 12 pack, 14/pack, Case of 14, 14 inches, 13 cm, 14in, 3/4
const FMT = /\b(upc|ean|gtin|jan|itf)(?:[\s-]?(a|e|8|12|13|14))?\b|(?<![\w.-])(8|12|13|14)[\s-]?digits?\b|(?<=(?:^|[,|;]|(?:\d|\b(?:upc|ean|gtin|jan|itf)(?:[\s-]?[ae])?)\s*\/)\s*)(8|12|13|14)(?=\s*(?:[,|;]|$|\/\s*(?:\d|(?:upc|ean|gtin|jan|itf)\b)))/gi;
// 12/13/14 and 13 / GTIN-14 list barcode lengths. 14/24 in and 12/14 cm measure the goods: every part between the slashes has to be a length or a barcode name
const lengths = (s, i) => { const a = Math.max(s.lastIndexOf(',', i), s.lastIndexOf(';', i), s.lastIndexOf('|', i)) + 1, e = s.slice(i).search(/[,;|]/), seg = s.slice(a, e < 0 ? s.length : i + e); return seg.split('/').every(p => /^\s*(?:(?:upc|ean|gtin|jan|itf)(?:[\s-]?(?:a|e|8|12|13|14))?|8|12|13|14)(?:[\s-]?digits?)?\s*$/i.test(p)) };
const GOODS = 'upc|ean|gtin|barcode|bar code|upca|ean13|isbn|isbn13|asin|sku|mpn|plu|item|article|product|part|style|model|catalog(ue)?|variant|handle'; // one per product
const COUNT = /^((line|row|item|seq\w*|serial|running)[ ._-]*)?(#|no\.?|nr\.?|num|number|id|line|row|index|idx|pos|seq\w*)$/i;
const MAYBE = 'delivered|delivery|shipped|shipping|ship|arrived|arrives|arrival|received|sent|ordered|expires|expired|expiry|expiration|start|started|end|ended|opened|closed|paid|posted|sold|updated|created|published|released|checked|visit|visited|appointment|schedule|scheduled|signed|joined|hired|booked|since|until|eta|etd'; // may hold dates or ranges
// "No. of items" and "# of boxes" count things; "Price Date Numbers" names codes like "Price Date Number".
// "Order no" and "Branch" name codes. "Order net" and "Branch deposits" name amounts.
// a heading that says code, SKU or MPN names a code even beside Stock or Size; amounts are columns whose equal numbers are the same amount
// One money decision, used both for the two decimal places and for storing the column as numbers in the copy. A unit makes a total a measurement: Total Volume (mL) and Total Distance (km) keep the digits they were written with. A price, fee or charge per kg is still money
const UNITS = 'ml|l|litre|liter|cl|dl|gal|gallon|km|mi|mile|m|meter|metre|cm|mm|ft|in|inch|kg|g|gram|mg|lb|lbs|oz|kwh|kw|mph|kph|volume|distance|mass|calories|kcal|steps|minutes|mins|seconds|secs|h|hr|hrs|hour|j|kj|joule|watt|energy|duration|time|area|temperature|pressure|speed|voltage|frequency|btu|therm|mwh|gwh|mw|gw|tonne|ton|yd|yard|acre|hectare|bbl|barrel|lumen', PAID = 'price|cost|fee|charge|refund|payment|paid|wage|salary|msrp|rrp|usd|eur|gbp|tax|discount|revenue|income|sales|profit|loss|budget|turnover';
// The list above can never name every unit, so a unit's symbol in brackets counts too: (J), (h), (kWh), (m/s²), (°C), (%). A currency in brackets, as (USD), is not a unit, and Total(s) is a plural
const SYMBOL = '(?:(?:[pnµμumcdhkMG]|da)?(?:mol|m|g|s|A|L|l|J|Wh|W|V|N|Pa|Hz|C|F|Ω|ohm|eV|cal|bar|bit|byte)|h|hr|hrs|hours?|min|mins|sec|secs|days?|wk|yr|°C|°F|°|%|ppm|ppb|dB|rpm|psi|in|ft|yd|mi|oz|lb|lbs|gal|qt|pt|ac|ha|mph|kph|kn|pcs|pc|units?)(?:[²³]|\\^?-?\\d)?', INUNIT = new RegExp(`(?<![A-Za-z])\\(\\s*${SYMBOL}(?:\\s*[/·*. ]\\s*${SYMBOL})*\\s*\\)`);
// No list names every unit either: BTU, therms, bbl, credits. So the rule runs the other way. Whatever stands in brackets makes the column a measurement, unless the brackets name money themselves:
// a currency, as (USD), ($) or (US$), or words such as net, gross, each, per kg or incl. VAT. A measurement keeps the digits it was written with: no decimal places are added to it
const ISO = 'usd|eur|gbp|jpy|cad|aud|chf|cny|sek|nok|dkk|pln|czk|huf|inr|brl|mxn|zar|nzd|sgd|hkd|krw', BRACKET = /[(\[]\s*([^()\[\]]*?)\s*[)\]]/g;
const unit = head => /[%°‰]/.test(head) || INUNIT.test(head) || [...head.matchAll(BRACKET)].some(([, t]) => t && !/^s$/i.test(t) && !/^[A-Za-z]{0,2}[$€£¥₹]$/.test(t) && !has(words(t), `${PAID}|${CENTS}|${ISO}|net|gross|vat|gst|incl|inc|including|excl|ex|excluding|each|per`));
// kWh, MWh and kJ carry a capital inside the word: the heading is read once more without splitting at capitals, or Total kWh would be taken for money
const flat = head => ` ${head.toLowerCase().replace(/[^a-z0-9#]+/g, ' ').trim()} `;
// Total, subtotal, amount and balance are not money by themselves: there is a total of points, of credits, of pallets, of emissions, and no list holds every such word. So these headings count as money
// only when every other word in them is a plain one, as in Order total, Net amount or Balance due. A word the page does not know, as in Total points, leaves the column a measurement.
// A unit beside the word, in brackets or not, says what the numbers count: Sales (kg), Discount %, Budget hours. Only a price, cost, fee or wage stays money beside a unit, as in Price per kg or Cost (kg)
const PRICED = 'price|cost|fee|charge|wage|salary|msrp|rrp|usd|eur|gbp';
const PLAIN = 'the|a|an|of|in|for|to|and|or|per|by|this|last|next|net|gross|grand|sub|line|order|item|invoice|bill|billed|due|owed|owing|outstanding|open|opening|closing|ending|starting|start|end|current|previous|prior|new|old|final|est|estimated|actual|expected|monthly|annual|yearly|weekly|daily|quarterly|month|quarter|week|ytd|mtd|q1|q2|q3|q4|incl|inc|including|excl|ex|excluding|vat|gst|before|after|with|without|shipping|freight|delivery|handling|retail|wholesale|sale|regular|original|base|min|max|avg|average|account|acct|customer|client|vendor|supplier|product|service|labor|labour|material|other|misc|remaining|available|carried|forward|brought|running|cash|bank|card|money|dollar|euro|pound|us|ca|au|\\d+';
const known = h => h.trim().split(' ').every(w => has(` ${w} `, `${CENTS}|${PLAIN}`));
// A heading that ends in Date is about a day, whatever stands before it: Payment Date, Fee Date and Price Date hold no amounts. After a preposition the date is only a limit, as in Sales to date or Balance as of date, and the heading stays money
const dayEnd = h => / (?!(?:to|of|by|at|per|on|for|till|until|through|thru|in) )[a-z0-9#]+ dates? $/.test(h);
export const money = head => { const h = words(head); return has(h, CENTS) && !dayHead(head) && !dayEnd(h) && !has(h, MEASURE) && !codes(head) && (has(h, PRICED) || !has(h, UNITS) && !has(flat(head), UNITS) && !unit(head) && (has(h, PAID) || known(h))) };
// headings of numbers nobody adds up: a ZIP code, a phone number, a year, a size, a shelf, a version. A column is never taken for amounts by its plain numbers under one of these
const NOSUM = 'zip|postcode|post code|postal|phone|telephone|tel|mobile|cell|fax|ext|extension|year|yr|age|rank|ranking|grade|level|tier|size|sizing|colou?r|shade|variant|variation|option|type|kind|style|pack|pk|set|case|carton|bundle|model|edition|format|version|ver|bin|shelf|shelves|rack|aisle|slot|position|location|loc|room|zone|floor|address|street|lat|latitude|lng|lon|long|longitude|lot|batch|serial|ratio|fraction|dimension|range|rating|score|percent|pct|rate|step|stage|priority|line|row|index|page|chapter|section';
export const unsummed = head => dated(head) || COUNT.test(head.trim()) || has(words(head), NOSUM);
// headings of labels, places, sizes, names and notes: a text cell under one of these is not something a sum should have counted, so the page says nothing about it. A list of exclusions: a heading that is not here is never silent
const LABEL = 'zip|postcode|post code|postal|phone|telephone|tel|mobile|cell|fax|ext|extension|year|yr|age|rank|ranking|grade|level|tier|size|sizing|colou?r|shade|variant|variation|option|type|kind|style|pack|pk|set|case|carton|bundle|model|edition|format|version|ver|bin|shelf|shelves|rack|aisle|slot|position|location|loc|room|zone|floor|address|street|lat|latitude|lng|lon|long|longitude|lot|batch|serial|step|stage|priority|line|row|index|page|chapter|section|note|comment|remark|description|desc|memo|message|name|title|label|text|detail|symbol|alias|gene|product|brand|category|city|state|country|region|status|tag';
export const label = head => COUNT.test(head.trim()) || has(words(head), LABEL);
// a column people add up: money, or a count, quantity, weight or total by its heading. The page warns when the copy keeps a value in such a column as text
export const summed = head => amounts(head) && has(words(head), CENTS + '|qty|quantity|count|units|stock|hours|days|weight|sum|value|volume|distance|mass');
export const amounts = head => { const h = words(head); return has(h, MONEY) && !has(h, 'code|sku|mpn|serial|plu|size|sizing|id|ids|identifier|number|no|nr|num|key|ref|reference|list|tier|level|group|type') }, dated = head => has(words(head), DAYS);
export const codes = head => { const h = words(head); if (/ (no|nr|num|number|#) of /.test(h)) return false; return has(h, 'code|sku|mpn|serial|plu|id|ids|identifier|ref|reference|key|no|nr|#') || / (number|num|no|nr|id|code)s? $| # $/.test(h) || !has(h, MONEY) && (has(h, 'id|code|sku|no|num|nr|number|#|acct|ref|reference|ext|extension|serial|badge|plu|version|ver') || new RegExp(`^(${CODE}|model|section|chapter|clause)s?$`).test(h.trim().split(' ').pop())) }, bars = head => has(words(head), BARS);
const GENES = /^(?:[A-Z]{2,6}\d{1,4}[A-Z]{0,2}\d?|TP53|[A-Z]{3,6})$/;
const dayMon = /^(\d{1,2})-(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)$/, monYear = /^(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)-(\d\d)$/;

// ---- one date-looking value, the ways it may have been typed
// What a date in the cell may stand for. Day before month, as 4-3 for 4-Mar, is not on the list: under the settings this page models, Excel turns 4-3 into 3-Apr
export const FORMS = ['3-4', '3/4', 'MAR4'];
export function typed(v, form, pad, gap) {
  let m = dayMon.exec(v), a, b; const p = n => pad ? String(n).padStart(2, '0') : String(n);
  if (m) { a = MON.indexOf(m[2]) + 1; b = +m[1] } else if (m = monYear.exec(v)) { a = MON.indexOf(m[1]) + 1; b = +m[2]; if (b && b <= new Date(Date.UTC(2024, a, 0)).getUTCDate()) return null; if (form === '4-3' || form === '4/3') return null } else return null;
  return form === 'MAR4' ? MON[a - 1].toUpperCase() + b : form === '3-4' ? `${p(a)}${gap ? ' - ' : '-'}${p(b)}` : form === '3/4' ? `${p(a)}/${p(b)}` : form === '4-3' ? `${p(b)}${gap ? ' - ' : '-'}${p(a)}` : `${p(b)}/${p(a)}`;
}
// one cell, one answer to the question. Rule 4, for every caller: an answer exists only when the forward model turns it into exactly what the cell holds now
export const way = (f, x, k) => { const to = x.by ? x.by[k] : typed(x.v, k, f.pad, f.gap); return to == null || f.kind === 'whole' || f.kind === 'swap' || f.kind === 'serial' || agrees(to, x.v) ? to : null };
// the forward model agrees: Excel turns the offered text into exactly what the cell holds now. For plain digits the model is the number
// Excel stores (leading zeros dropped, at most 15 digits kept), because the text Excel shows for a long number is not what a workbook holds
const memo = new Map();
const agrees = (to, now) => { const id = to + '\u0001' + now; let r = memo.get(id); if (r === undefined) { if (memo.size > 50000) memo.clear(); memo.set(id, r = agree(to, now)) } return r };
const agree = (to, now) => { const a = String(to).trim(), b = String(now).trim(); return (saved(a) ?? '\0').trim().toUpperCase() === b.toUpperCase() || /^\d+$/.test(a) && /^\d+$/.test(b) && a.replace(/^0+(?=\d)/, '') === b.replace(/^0+(?=\d)/, '') && a.replace(/^0+/, '').length <= 15 }; // the forward model: Excel, given `to`, stores what the cell holds now
function gene(v) { // Excel ate SEPT2, MARCH1, MARCH4, DEC1, OCT4. In test/truth.tsv MARCH1 and 1MAR both become 1-Mar; of the usual gene names only MARCH1 does, so 1-Mar in a gene column was MARCH1.
  const m = dayMon.exec(v); if (!m) return null; const n = +m[1];
  return m[2] === 'Sep' && n < 15 ? { to: `SEPT${n}` } : m[2] === 'Mar' && n >= 1 && n <= 11 ? { to: `MARCH${n}` } : m[2] === 'Dec' && n === 1 ? { to: 'DEC1' } : m[2] === 'Oct' && n === 4 ? { to: 'OCT4' } : null;
}
// Excel rounds the last digit it keeps, so 681974999998 shows as 6.81975E+11: only the digits before it are sure
export const lost = v => { const m = /^-?(\d)(?:\.(\d+))?E\+(\d+)$/i.exec(v); if (!m) return null; const shown = m[1] + (m[2] || ''), all = +m[3] + 1, keep = shown.slice(0, -1); return all > shown.length ? { keep, gone: all - keep.length } : null };

// Countries where a number is dialed with a 0 in front inside the country, and what such a number looks like once that 0 is gone: [names in a Country column, the number without its 0, the name in a sentence]
// A length or a first digit is left out wherever a number of that shape is also dialed with no 0: a service number, as 1300 88 1234 in Malaysia, 1588 1234 in South Korea and 800 12345 in the Emirates, or a number given without its area code, as 2712 3456 in Taipei and 8123 4567 in Manila
export const TRUNK = [['uk|u\\.k\\.|gb|gbr|great britain|united kingdom|england|scotland|wales|northern ireland', /^([1-35789]\d{9}|[18]\d{8})$/, 'the United Kingdom'], ['au|aus|australia', /^[23478]\d{8}$/, 'Australia'], ['nz|nzl|new zealand', /^([34679]\d{7}|2\d{7,9})$/, 'New Zealand'], ['fr|fra|france', /^[1-9]\d{8}$/, 'France'], ['de|deu|germany|deutschland', /^[1-9]\d{8,10}$/, 'Germany'], ['nl|nld|netherlands|the netherlands|holland|nederland', /^[1-8]\d{8}$/, 'the Netherlands'], ['be|bel|belgium', /^([1-9]\d{7}|4\d{8})$/, 'Belgium'], ['ie|irl|ireland|republic of ireland', /^[1-9]\d{7,8}$/, 'Ireland'], ['za|zaf|south africa|rsa', /^[1-8]\d{8}$/, 'South Africa'], ['jp|jpn|japan', /^[1-9]\d{8,9}$/, 'Japan'],
  ['ph|phl|philippines|the philippines', /^([89]\d{9}|[2-8]\d{8})$/, 'the Philippines'], ['pk|pak|pakistan', /^[2-9]\d{8,9}$/, 'Pakistan'], ['ng|nga|nigeria', /^[789]\d{9}$/, 'Nigeria'], ['eg|egy|egypt', /^(1[0125]\d{8}|[24-9]\d{8})$/, 'Egypt'], ['sau|ksa|saudi arabia|kingdom of saudi arabia', /^[15]\d{8}$/, 'Saudi Arabia'], ['ae|are|uae|u\\.a\\.e\\.|united arab emirates', /^(5\d{8}|[2-4679]\d{7})$/, 'the United Arab Emirates'], ['tr|tur|turkey|türkiye|turkiye', /^[2-5]\d{9}$/, 'Turkey'], ['il|isr|israel', /^([2-489]\d{7}|[57]\d{8})$/, 'Israel'], ['se|swe|sweden', /^[1-9]\d{8}$/, 'Sweden'], ['ch|che|switzerland', /^[2-9]\d{8}$/, 'Switzerland'], ['at|aut|austria', /^[1-9]\d{8,10}$/, 'Austria'],
  ['id|idn|indonesia', /^(8\d{8,10}|[2-7]\d{8,9})$/, 'Indonesia'], ['my|mys|malaysia', /^(11\d{8}|1[02-9]\d{7}|3\d{8})$/, 'Malaysia'], ['th|tha|thailand', /^([2-57]\d{7}|[689]\d{8})$/, 'Thailand'], ['vn|vnm|vietnam|viet nam', /^([35789]\d{8}|2\d{9})$/, 'Vietnam'], ['kr|kor|korea|south korea|republic of korea', /^(1\d{8,9}|2\d{8}|[3-6]\d{8,9})$/, 'South Korea'], ['tw|twn|taiwan', /^[2-9]\d{8}$/, 'Taiwan'], ['bd|bgd|bangladesh', /^(1[3-9]\d{8}|[2-9]\d{8,9})$/, 'Bangladesh'], ['ke|ken|kenya', /^[124-7]\d{8}$/, 'Kenya'], ['gh|gha|ghana', /^[235]\d{8}$/, 'Ghana'], ['lk|lka|sri lanka', /^[1-9]\d{8}$/, 'Sri Lanka'], ['ro|rou|romania', /^[237]\d{8}$/, 'Romania'], ['ua|ukr|ukraine', /^[3-9]\d{8}$/, 'Ukraine']];
// a column of phone numbers by its heading. Phone Model, Mobile Price and Phone ID are not
export const phones = head => { const h = words(head); return (has(h, 'phone|telephone|tel|mobile|fax|whatsapp|whats app|cell no|cell number|cellphone|landline|contact no|contact number') || / cell $/.test(h)) && !has(h, 'ext|extension|model|brand|type|plan|os|imei|serial|sku|price|cost|fee|amount|case|count|code|id') };
const PHONEWORD = /^(\d+|phone|phones|telephone|tel|mobile|cell|cellphone|fax|whatsapp|landline|number|no|num|nr|contact|home|work|office|daytime|evening|main|primary|secondary|alt|alternate|other|business|direct|customer|client)$/;
// cells: [{ r, v, whole? }] without the heading. others(name) finds another column. guess: nobody has said yet which alphabet the file uses.
function column(head, cells, others, guess, twin, tied) {
  const h = words(head), out = [], done = new Set(), n = cells.length;
  // two-digit years and barcodes whose own row names a length get a question each, up to twelve other barcodes too: what one label said doesn't decide another product's
  const add = (kind, list, more = {}) => { if (!list.length) return; const parts = more.ask && kind === 'zeros' ? [...Map.groupBy(list, x => x.v.length).values()] : [list]; for (const p of parts) { const split = more.years || more.each || /check/.test(more.why) && p.length <= 12 || /length/.test(more.why) && p.length <= 3, group = split && p.length > 1 ? { n: p.length } : undefined; for (const l of split ? p.map(x => [x]) : [p]) out.push({ kind, cells: l, ...more, ...(group ? { group } : {}), ...(more.years ? { ask: more.years(l[0]) } : {}), ...(l[0].wants ? { ask: [...new Set([...l[0].wants.map(String), ...more.ask])] } : {}) }) } for (const x of list) done.add(x.r) };
  const open = () => cells.filter(x => !done.has(x.r));
  // letters read the wrong way
  if (!guess) { const odd = cells.flatMap(x => { let v = accents(x.v), w = v && accents(v); return v === null ? [] : [{ ...x, to: w ?? v }] }), used = x => !!tied?.(x.v); add('accents', odd.filter(x => !used(x))); add('held', odd.filter(used).map(({ to, ...x }) => x)) } // text that a formula, pivot table, slicer or query uses stays as it is: the page never rewrites those
  // still whole inside a workbook, only shown short
  if (!has(h, MONEY)) add('whole', open().filter(x => x.whole && x.v.length < 16).map(x => ({ ...x, by: { text: x.v } })), { ask: ['text'] }); // as text, sums leave it out and lookups by number miss it, so it is always a question
  // 1.00E+05 was a code with an E in it; 8.02464E+11 was a long number
  const es = open().filter(x => /^\d(\.\d+)?E\+\d+$/i.test(x.v)), measured = cells.some(x => /^-?\d(\.\d+)?E-\d+$/i.test(x.v));
  if (measured && (bars(head) || codes(head))) add('long', es.filter(x => lost(x.v)).map(x => ({ ...x, ...lost(x.v) }))); // a barcode is never a measurement, whatever stands beside it
  if (!measured) {
    const codes = es.filter(x => /^\d\.\d\dE\+\d+$/i.test(x.v) && +x.v.split('+')[1] < 11), shape = v => v.replace(/\d/g, '9').replace(/[A-Z]/g, 'A').replace(/[a-z]/g, 'a');
    const shapes = new Map(); for (const x of cells) if (!codes.includes(x) && /^\d+[A-Z]\d+$/i.test(x.v) && !/E\+/i.test(x.v)) shapes.set(shape(x.v), (shapes.get(shape(x.v)) || 0) + 1);
    const top = [...shapes].sort((a, b) => b[1] - a[1])[0], sure = top && shapes.size === 1 && top[1] >= 2;
    const back = codes.map(x => {
      if (!sure) return { ...x }; const [a, b] = top[0].split(/[Aa]/).map(s => s.length), e = /a/.test(top[0]) ? 'e' : 'E', d = x.v[0] + x.v.slice(2, 4), exp = +x.v.split('+')[1], fit = [];
      for (let lead = 0; lead < a; lead++) { const w = a - lead, whole = d.padEnd(w, '0').slice(0, w), k = exp - w + 1; if (w < 3 && +d.slice(w) || w > 3 || k < 0 || String(k).length > b) continue; fit.push('0'.repeat(lead) + whole + e + String(k).padStart(b, '0')) }
      const ok = fit.filter(f => saved(f) === x.v.toUpperCase()); return ok.length === 1 ? { ...x, to: ok[0] } : ok.length ? { ...x, two: ok } : { ...x };
    });
    add('ecode', back.filter(x => x.to).map(({ to, ...x }) => ({ ...x, by: { code: to } })), { ask: ['code'], like: cells.find(x => /^\d+[A-Z]\d+$/i.test(x.v) && !/E\+/i.test(x.v))?.v }); add('egone', back.filter(x => !x.to));
    const long = es.filter(x => !codes.includes(x) && lost(x.v)); add('long', long.map(x => ({ ...x, ...lost(x.v) })));
  }
  const tails = open().filter(x => /^\d{16,}$/.test(x.v)), cut = tails.filter(x => !+x.v.slice(15));
  if (cut.length && (cut.length >= 2 && cut.length * 2 > tails.length || cut.some(x => x.v.length > 17))) add('long', cut.map(x => ({ ...x, keep: x.v.slice(0, 15), gone: x.v.length - 15 })), { tail: true });
  // a phone number that became a sum
  if (has(h, 'phone|telephone|tel|mobile|fax|whatsapp|cell no|cell number') || / cell $/.test(h)) add('sum', open().filter(x => /^-\d{3,9}$/.test(x.v)));
  add('name', open().filter(x => x.v === '#NAME?'));
  // an amount Excel wrote without its last zeros, as 490.1 for 490.10 or 12 for 12.00, where most amounts in the column have two decimal places: the same amount, written again with two. A number inside a workbook stays a number, whatever it shows. A padded amount such as 02.50 is not a written amount and counts for nothing
  // Only a column of money: a weight, size, count or rate of 490.1 is a measurement, and 490.10 would be another reading. .82, -.25 and (.75) are amounts with two decimals too. A value with spaces around it, as "  12  ", was not written by Excel and stays as it is
  // Commas count only where they mark thousands, as in 1,234. In 1,23 the comma may be a decimal comma: the value is left exactly as written
  if (money(head)) { const m = v => { const k = /^(\(?)(-?\$?)(0|[1-9]\d{0,2}(?:,\d{3})+|[1-9]\d*)?(?:\.(\d+))?(\)?)$/.exec(v); return k && (k[3] || k[4]) && !k[1] === !k[5] ? k : null }, all = open().map(x => [x, m(x.v)]).filter(([x, k]) => k && !x.number && !x.spaced), two = all.filter(([, k]) => k[4]?.length === 2).length, short = all.filter(([, k]) => !k[4] || k[4].length === 1);
    if (two >= 2 && two >= .6 * all.length && two + short.length === all.length) add('cents', short.map(([x, k]) => ({ ...x, to: `${k[1]}${k[2]}${k[3] ?? ''}.${(k[4] || '').padEnd(2, '0')}${k[5]}` }))) }
  // dates where no dates belong
  if (!has(h, DAYS) && !/ (on|at) $/.test(h)) {
    const ds = open().filter(x => dayMon.test(x.v) || monYear.test(x.v)), not = minus(open(), ds);
    // Jun-42 was 6-42, 6-1942 or 6-2042: Excel writes them the same way, so each one is a question with only the spellings that really turn into it
    const years = (list, mark = '-', pad = false, gap = false) => add('date', list.map(x => { const [, mo, yy] = monYear.exec(x.v), a = MON.indexOf(mo) + 1, p = String(a).padStart(pad ? 2 : 1, '0'), sep = gap ? ' - ' : mark, by = {}; for (const [k, v] of [['short', `${p}${sep}${yy}`], ['19', `${p}${sep}19${yy}`], ['20', `${p}${sep}20${yy}`]]) if (saved(v) === x.v) by[k] = v; return { ...x, by } }).filter(x => Object.keys(x.by).length), { years: x => +monYear.exec(x.v)[2] > 29 ? ['short', '19', '20'] : ['short', '20', '19'], ask: ['short', '20', '19'] });
    if (ds.length) {
      const dash = not.filter(x => /^\d{1,3} ?- ?\d{1,3}$/.test(x.v)), slash = not.filter(x => /^\d{1,3}\/\d{1,3}$/.test(x.v)), withNo = not.filter(x => /^[A-Za-z]{2,7}\d/.test(x.v) && GENES.test(x.v.toUpperCase())).length;
      const named = has(h, 'gene|gene symbol|gene name|protein'), g = named || not.length > 3 && not.filter(x => GENES.test(x.v.toUpperCase())).length > .8 * not.length && withNo > .3 * not.length;
      const like = dash.length > slash.length ? dash : slash, mark = like === dash ? '-' : '/', rises = v => { const [a, b] = v.split(/ ?[-/] ?/).map(Number); return a <= b };
      if (g) { // people write SEPT2, mice and rats Sept2, zebrafish sept2: the other names show which
        // a column that repeats this one wherever Excel left the value alone, as Original symbol beside Gene symbol, shows what each date was: 1MAR there makes 1-Mar 1MAR, not MARCH1. A name there that never turns into this date leaves the date as written
        // A name that Excel can't turn into this date, as KRAS beside 1-Mar, shows the date isn't simply a renamed gene: it stays as written. Two columns that name two different genes, as SEP15 and SEPT15, make a question. Only names agreed by a column that matches this one on two rows or more go back unasked
        const other = twin?.(), says = x => (other?.(x.r) || []).filter(w => w.v !== x.v), b0 = ds.map(x => ({ ...x, ...gene(x.v), from: says(x) })), names = x => [...new Set(x.from.map(w => w.v))], fits = x => names(x).every(n => saved(n) === x.v);
        const abc = not.filter(x => /^[A-Za-z]{2}/.test(x.v)), LOOK = { human: [/^[A-Z]{2}/, s => s], mouse: [/^[A-Z][a-z]/, s => s[0] + s.slice(1).toLowerCase()], fish: [/^[a-z]{2}/, s => s.toLowerCase()] }, kin = abc.length > 1 && Object.keys(LOOK).find(k => abc.every(x => LOOK[k][0].test(x.v))), write = kin ? LOOK[kin][1] : s => s;
        // one name from a column that agrees on fewer than two other rows, and another spelling than the usual gene name: a question with both, never the usual name unasked
        const vetoed = b0.filter(x => x.from.length && !fits(x)), split = b0.filter(x => x.from.length && fits(x) && names(x).length > 1), told = b0.filter(x => x.from.length && fits(x) && names(x).length === 1 && x.from.some(w => w.sure)).map(({ two, from, ...x }) => ({ ...x, to: from[0].v })), weak = b0.filter(x => x.from.length && fits(x) && names(x).length === 1 && !x.from.some(w => w.sure) && x.to), b = minus(b0, [...vetoed, ...split, ...weak, ...told.map(t => b0.find(x => x.r === t.r))]).map(({ from, ...x }) => x), put = b.filter(x => x.to);
        // When that one name is the usual gene name itself, as MARCH1 beside 1-Mar, it is still one name on one row: the other spelling that Excel turns into the same date, 1MAR, is offered beside it, and nothing is written unasked
        for (const { from, to, two, ...x } of weak) { const n = names({ from })[0], m = dayMon.exec(x.v), alt = write(to) !== n ? write(to) : [write(`${+m[1]}${m[2].toUpperCase()}`)].find(s => s !== n && saved(s) === x.v), ask = alt ? [n, alt] : [n]; add('gene', [{ ...x, by: Object.fromEntries(ask.map(s => [s, s])) }], { ask, said: from.map(w => [w.h, w.v]), weak: true }) }
        if (!kin || !named) add('gene', told); if (!named) add('gene', put.map(({ to, ...x }) => ({ ...x, by: { gene: write(to) } })), { ask: ['gene'] }); else if (kin) add('gene', [...told, ...put.map(x => ({ ...x, to: write(x.to) }))].sort((a, b) => a.r - b.r)); else add('gene', put.map(({ to, ...x }) => ({ ...x, by: Object.fromEntries(Object.entries(LOOK).map(([k, l]) => [k, l[1](to)])) })), { ask: Object.keys(LOOK) });
        add('gene', b.filter(x => x.v === '15-Sep').map(x => ({ ...x, by: { SEP: write('SEP15'), SEPT: write('SEPT15') } })), { ask: ['SEP', 'SEPT'] }); add('gene2', b.filter(x => !x.to && x.v !== '15-Sep'));
        for (const { from, to, two, ...x } of split) add('gene', [{ ...x, by: Object.fromEntries(names({ from }).map(n => [n, n])) }], { ask: names({ from }), said: from.map(w => [w.h, w.v]) });
      } else if (like.length) { // American Excel reads the month first, so 2-Jan was 1-2. Where that doesn't look like its neighbours, or they are few, it is a question. 14-15 and 19-21 may be days of a month, and 24-Dec beside them a real date: only a number above 31, or the heading, shows they aren't
        const pad = like.some(x => /^0\d|[-/]0\d/.test(x.v)), spaced = like.filter(x => x.v.includes(' ')).length, gap = spaced === like.length, form = `3${mark}4`, can = ds.filter(x => typed(x.v, form, pad, gap)), near = like.reduce((a, x) => x.v.length > a.length ? x.v : a, '');
        const taken = can.map(x => typed(x.v, form, pad, gap)).find(t => cells.some(y => y.v.trim() === t));
        const sure = !has(h, MAYBE) && (has(h, NODAY) || like.some(x => x.v.split(/[-/]/).some(k => +k > 31))) && !(dash.length && slash.length) && (gap || !spaced) && like.length >= (has(h, SIZES) ? 2 : Math.max(3, ds.length / 2)) && like.filter(x => rises(x.v)).length > .9 * like.length && can.length > 0 && can.every(x => rises(typed(x.v, form, pad, gap))) && !codes(head) && !taken;
        const twoYears = ds.filter(x => monYear.test(x.v)), oneWay = minus(ds, twoYears);
        years(twoYears, mark, pad, gap); if (sure) add('date', oneWay.map(x => ({ ...x, to: typed(x.v, form, pad, gap) ?? undefined })), { form, pad, gap, like: near }); else add('date', oneWay, { pad, gap, near, taken, ask: dash.length && slash.length ? FORMS.slice(0, 2) : [form] });
      } else if (!has(h, MAYBE)) { const two = ds.filter(x => monYear.test(x.v)); years(two); if (ds.length < n || n > 2) add('date', minus(ds, two), { ask: FORMS }) }
    }
  }
  // zeros that stood in front
  const num = open().filter(x => /^\d+$/.test(x.v)), kept = cells.some(x => /^0\d+$/.test(x.v)), L = new Map(); for (const x of num) L.set(x.v.length, (L.get(x.v.length) || 0) + 1);
  const tel = phones(head);
  const max = Math.max(0, ...L.keys()), most = [...L].sort((a, b) => b[1] - a[1])[0]?.[0], to = (list, w, why) => add('zeros', list.map(x => ({ ...x, to: x.v.padStart(w, '0') })), { why, width: w });
  const ask = (list, ws, why, each) => add('zeros', list.map(x => ({ ...x, by: Object.fromEntries([...new Set(x.wants || ws)].filter(w => w > x.v.length).map(w => [w, x.v.padStart(w, '0')])) })), { why, ask: ws.map(String), ...(each ? { each } : {}) });
  // a check digit fits one number in ten by chance, so a column where few of the short ones fit holds the shop's own numbers
  const checked = (short, fit, full, w, why, off) => { if (fit.length * 4 < short.length) return; const most = fit.length >= .8 * short.length, sure = most && full || most && fit.length > 2 && full !== null; (sure ? to : (l, w, y) => ask(l, [w], y))(fit, w, why); if (off && (full || sure)) add('off', minus(short, fit), { check: true }) };
  if (has(h, 'zip|zipcode|zip code|postal|postcode|postal code')) {
    const st = others('state|province|region|st'), land = others('country|nation'), home = x => { const c = land?.(x.r); return !c || /^(us|usa|u\.s\.a?\.?|united states.*|pr|puerto rico)$/i.test(c.trim()) };
    const short = num.filter(x => [3, 4, 7, 8].includes(x.v.length) && home(x)), fix = [], off = [], us = [], plain = [];
    for (const x of short) {
      const z = x.v.padStart(x.v.length > 5 ? 9 : 5, '0'), s = st?.(x.r)?.trim().toUpperCase(), c = s && (NAMES[s] || (USA.has(s) ? s : null));
      if (c) (inState(z, c) ? fix : off).push({ ...x, to: z }); else (land?.(x.r)?.trim() ? us : plain).push({ ...x, to: z });
    }
    add('zeros', fix, { why: 'state', width: 5 }); add('zeros', us, { why: 'zip', width: 5 }); add('zeros', plain.map(({ to, ...x }) => ({ ...x, by: { zip: to } })), { why: 'zip', ask: ['zip'] }); if (fix.length || num.some(x => x.v.length === 5)) add('off', off.map(({ to: _, ...x }) => x), {}); // Swiss codes have four digits, and NE is a canton too
  } else if (has(h, 'isbn|isbn10|isbn 10')) {
    // an ISBN-10 that began with four or five zeros keeps only five or six digits, and its check digit still shows it
    const s = num.filter(x => x.v.length < 10 && x.v.length > 3); checked(s, s.filter(x => isbn10(x.v.padStart(10, '0'))), cells.some(x => /^\d{9}[\dX]$/i.test(x.v) && isbn10x(x.v)), 10, 'check');
  } else if (has(h, 'upc|ean|gtin|barcode|bar code|upca|upc a|ean13|ean 13')) {
    // an 8-digit number under a UPC heading, beside other UPCs (whole, rounded as 6.81975E+11, or short of their zeros), may be an EAN-8 or a UPC that lost four zeros: the check digit fits both, so it is a question, not silence. Under EAN, GTIN or Barcode it may be an EAN-8, as the row may say
    const twelve = cells.filter(x => /^\d{12}$/.test(x.v) && mod10(x.v) || /^\d{9,11}$/.test(x.v) && mod10(x.v) || lost(x.v) && lost(x.v).keep.length + lost(x.v).gone === 12).length, eight = num.filter(x => x.v.length === 8).length, upc8 = x => x.v.length === 8 && has(h, 'upc|upca|upc a') && !has(h, 'ean|ean8|ean13|ean 13|gtin|barcode|bar code|upce|upc e') && twelve >= 2 && twelve > eight && !said(x).includes(8);
    const told = others('format|type|symbology|digits|length|kind|barcode type', true), tok = x => { const s = told?.(x.r) || ''; return [...s.matchAll(FMT)].filter(m => !m[4] || lengths(s, m.index)).map(m => { const [t, name, tail, len0, len1] = m, len = len0 || len1, k = (tail || '').toLowerCase(), w = name ? (/^\d+$/.test(k) ? +k : k === 'e' ? 8 : k === 'a' ? 12 : /^(upc)$/i.test(name) ? 12 : /^(ean|jan)$/i.test(name) ? 13 : 14) : +len; return { t: t.trim(), w, n: !name } }).filter(k => [8, 12, 13, 14].includes(k.w)) }, said = x => [...new Set(tok(x).map(k => k.w))], s0 = num.filter(x => x.v.length !== 8 || said(x).some(w => w > 8) || upc8(x)).map(x => { const ws = said(x), up = ws.filter(w => w > x.v.length); return up.length ? { ...x, want: up[0], wants: up, names: [...new Map(tok(x).filter(k => !k.n).map(k => [k.t.toUpperCase(), [k.t, k.w]])).values()], nums: [...new Set(tok(x).filter(k => k.n).map(k => k.w))], lens: ws, clash: ws.length > 1 } : x }), fit0 = s0.filter(x => x.v.length > 5 && mod10(x.v)), gtin = has(h, 'gtin'), bar = has(h, 'barcode|bar code') || has(h, 'ean|ean13|ean 13') && has(h, 'upc|upca|upc a'), ean = !bar && has(h, 'ean|ean13|ean 13');
    const size = v => { const l = lost(v); return l ? l.keep.length + l.gone : /^\d+$/.test(v) && mod10(v) ? v.length : 0 }, full = [...new Set(cells.map(x => size(x.v)).filter(w => w > 11 && w < 15))].sort((a, b) => a - b), w = full[0], top = Math.max(12, full.at(-1) || 0), s = s0.filter(x => x.v.length < top), fit = fit0.filter(x => x.v.length < top);
    // only whole numbers show the length: a cut one only says roughly how long it was, and one or two of them may be another kind of code
    const whole = cells.filter(x => /^\d+$/.test(x.v) && x.v.length === w && mod10(x.v)).length, proof = !cells.some(x => lost(x.v)) && whole >= 2;
    if (fit.length * 4 >= s.length) { // the others show how long these were: all of one length, and the heading allows no other
      const named = !bar && (gtin || ean || has(h, 'upc|upca|upc a')), sure = named && proof && full.length === 1 && w === (gtin ? 14 : ean ? 13 : 12) && fit.length >= .8 * s.length ? fit.filter(x => x.v.length > 9 && !told?.(x.r)?.trim()) : [], rest = minus(fit, sure);
      to(sure, w, 'check'); ask(rest, [...new Set([...(rest.some(x => x.v.length < 8) ? [8] : []), ...full, ...(gtin ? [12, 13, 14] : ean ? [13] : bar ? [12, 13] : [12])])].sort((a, b) => a - b), 'length', rest.some(x => told?.(x.r)?.trim()));
      if (full.length) add('off', minus(s, fit).filter(x => !x.want), { check: true });
    }
    const said0 = s0.filter(x => x.want && !done.has(x.r)); ask(said0.filter(x => mod10(x.v)), [], 'told', true); add('off', said0.filter(x => !mod10(x.v)).map(({ want, wants, names, nums, lens, clash, ...x }) => x), { check: true });
    // each length is counted on its own: two good EAN-8 codes for each bad one show the same as two good UPCs do, whatever else the column holds
    const bad = num.filter(x => !done.has(x.r) && [8, 12, 13, 14].includes(x.v.length) && !mod10(x.v)), badAt = l => bad.filter(x => x.v.length === l).length, goodAt = l => cells.filter(x => /^\d+$/.test(x.v) && x.v.length === l && mod10(x.v)).length;
    // only whole codes are counted: a rounded number elsewhere in the column, as 8.29364E+11, is neither good nor bad, and it doesn't hide a wrong check digit
    add('off', bad.filter(x => said(x).includes(x.v.length) || goodAt(x.v.length) >= 2 && goodAt(x.v.length) >= 2 * badAt(x.v.length)).map(({ want, wants, names, nums, lens, clash, ...x }) => x), { check: true }); // a full-length code: zeros can't be the trouble, its check digit is. Two good codes of that length for each bad one show the column holds barcodes: random digits pass the check one time in ten // zeros in front can't mend a wrong check digit // the row says the code is longer than the cell, even when the column holds no longer code
  } else if (has(h, 'routing|aba|rtn|routing number|transit')) { const s = num.filter(x => x.v.length === 8); checked(s, s.filter(x => routing('0' + x.v)), num.some(x => x.v.length === 9 && routing(x.v)), 9, 'check', true) }
  else if (has(h, 'ssn|social security|social security number')) { const s = num.filter(x => /^\d{1,2}(?!00)\d\d(?!0000)\d{4}$/.test(x.v)); cells.some(x => /^\d{3}-?\d\d-?\d{4}$/.test(x.v)) ? to(s, 9, 'ssn') : ask(s, [9], 'ssn') }
  else if (has(h, 'ein|fein|tax id')) { const s = num.filter(x => x.v.length === 8), ok = has(h, 'ein|fein') && cells.some(x => /^\d\d-?\d{7}$/.test(x.v)); to(ok ? s.filter(x => x.v[0] < 7) : [], 9, 'ein'); ask(s.filter(x => !done.has(x.r)), [9], 'ein') }
  else if (has(h, 'fips|fips code|geoid')) { // states have two digits, counties three, or five with the state, tracts eleven, block groups twelve
    const county = has(h, 'county'), state = has(h, 'state') && !county, w = max < 4 ? (state ? max < 3 && 2 : county || max === 3 ? 3 : 0) : { 4: 5, 5: 5, 10: 11, 11: 11, 12: 12 }[max], s = num.filter(x => w > 3 ? x.v.length === w - 1 : x.v.length < w);
    if (w) max === w && (w < 4 ? state || county : w === 5 || has(h, w === 11 ? 'tract' : 'block group')) ? to(s, w, 'fips') : ask(s, [w], 'fips'); else if (max < 3 && !state) ask(num, [2, 3], 'fips');
  }
  // third release: a phone number that lost the 0 or the plus sign in front. Always a question: a list may hold numbers written without them on purpose.
  // Asked only where the file shows it: the country in the same row dials such a number with a 0 in front, or at least two other numbers in the column kept their 0 and have exactly one more digit, or other numbers kept a plus sign, the same country code and the same length.
  // In a CSV where a plain run of digits kept its 0 or its plus sign, Excel did not read this column as numbers, so nothing is asked there; a number cell of a workbook is asked about all the same
  else if (tel) {
    const digits = v => v.replace(/\D/g, ''), cc = d => /^[17]/.test(d) ? 1 : /^(2[07]|3[0-469]|4[013-9]|5[1-8]|6[0-6]|8[1246]|9[0-58])/.test(d) ? 2 : 3, lone = x => /^[1-9]\d{6,10}$/.test(x.v);
    const signed = cells.filter(x => /^\+[1-9][\d ().-]{6,}$/.test(x.v) && digits(x.v).length > 6), bare = cells.some(x => /^\+\d+$/.test(x.v)), plus = num.filter(x => lone(x) && (x.number || !bare)).map(x => [x, signed.find(p => { const d = digits(p.v); return d.length === x.v.length && d.slice(0, cc(d)) === x.v.slice(0, cc(d)) })]).filter(y => y[1]);
    add('phone', plus.map(([x]) => ({ ...x, by: { plus: '+' + x.v } })), { ask: ['plus'], why: 'plus', like: plus[0]?.[1].v, signed: signed.length });
    const land = others('country|nation', false, PHONEWORD), zeroed = cells.filter(x => /^\(?0[1-9][\d ().\/-]{5,}$/.test(x.v) && digits(x.v).length > 7 && digits(x.v).length < 13), rest = open().filter(x => /^\d+$/.test(x.v) && lone(x) && (x.number || !kept)), byLand = new Map(), beside = [];
    for (const x of rest) { const c = land?.(x.r)?.trim(); if (c) { const t = TRUNK.find(t => new RegExp(`^(${t[0]})$`, 'i').test(c)); if (t && t[1].test(x.v)) byLand.set(t[2], [...(byLand.get(t[2]) || []), x]) } else { const k = zeroed.filter(z => digits(z.v).length === x.v.length + 1); if (k.length > 1) beside.push([x, k[0]]) } }
    for (const [name, list] of byLand) add('phone', list.map(x => ({ ...x, by: { zero: '0' + x.v } })), { ask: ['zero'], why: 'land', land: name });
    // one question for each length, so the number shown beside them really has one more digit than every number asked about
    for (const g of Map.groupBy(beside, y => y[0].v.length).values()) add('phone', g.map(([x]) => ({ ...x, by: { zero: '0' + x.v } })), { ask: ['zero'], why: 'beside', like: g[0][1].v });
  }
  else if (codes(head) && !has(h, NOTCODE) && !kept && num.length >= 4 && most === max && max >= 3 && L.size > 1 && L.get(max) >= .6 * num.length) add('short', num.filter(x => x.v.length < max), { width: max });
  return out;
}

// table: { name, head: [text], rows: Map-like list of { r, cells: [{ v, ... } | undefined] } }
// ---- fourth release: dates whose day and month Excel swapped
// Excel set to the United States reads 03/04/2026 as March 4 and can't read 13/04/2026 at all. A list written day first comes back half dates, half text, and the dates it did read are wrong without any sign of it.
// Excel's own remedy, Text to Columns, turns the text entries into dates and leaves the wrong ones wrong. So the damage has two states, and each has its own evidence in the file:
//   'text': text dates whose day is plain (one part is above 12) beside real dates of which none falls after the 12th. Chance does not keep every real date in the first twelve days of its month.
//   'order': every entry reads the same way, the column is not in date order, and it is in order once every date that can be turned around is turned around. Two dates that can't be turned (a day above 12) have to be there to hold the order.
// It is always a question, never done unasked. The forward model holds by construction: the date offered, written day first, is what Excel reads as the date in the cell (4/3 written 3/4 is read as March 4).
// A column with a formula in it, or with a number or code that is no date, is left alone: the page can't say what such a column holds.
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'], DAY0 = Date.UTC(1899, 11, 30);
const isDay = (y, m, d) => { const t = new Date(Date.UTC(y, m - 1, d)); return y >= 1901 && y <= 9999 && m >= 1 && m <= 12 && d >= 1 && t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d };
const dayNo = (y, m, d) => Math.round((Date.UTC(y, m - 1, d) - DAY0) / 864e5);
const clock = part => { const s = Math.round(part * 86400) % 86400; if (!s) return ''; const h = Math.floor(s / 3600), mi = Math.floor(s % 3600 / 60), se = s % 60; return ` ${h % 12 || 12}:${String(mi).padStart(2, '0')}${se ? ':' + String(se).padStart(2, '0') : ''} ${h < 12 ? 'AM' : 'PM'}` };
export const dateWords = (y, m, d, part = 0) => `${MONTHS[m - 1]} ${d}, ${y}${clock(part)}`;
const DATED = /^(\d{1,2})([\/-])(\d{1,2})\2(\d{4}|\d{2})(?:[ T]+(\d{1,2}):(\d{2})(?::(\d{2}))?(?: ?([AP])\.?M\.?)?)?$/i;
const dateText = v => { const t = DATED.exec(v); if (!t) return null; const y = t[4].length === 4 ? +t[4] : +t[4] < 30 ? 2000 + +t[4] : 1900 + +t[4]; let part = 0; if (t[5] !== undefined) { let h = +t[5]; const mi = +t[6], se = +(t[7] || 0), half = (t[8] || '').toUpperCase(); if (mi > 59 || se > 59 || (half ? h < 1 || h > 12 : h > 23)) return null; if (half) h = h % 12 + (half === 'P' ? 12 : 0); part = (h * 3600 + mi * 60 + se) / 86400 } return { a: +t[1], b: +t[3], y, part, sep: t[2], long: t[4].length === 4, turn: `${t[3]}${t[2]}${t[1]}${v.slice(t[1].length + t[3].length + 1)}` } };
const inOrder = list => { let up = true, down = true, differ = false; for (let i = 1; i < list.length; i++) { if (list[i] < list[i - 1]) up = false; if (list[i] > list[i - 1]) down = false; if (list[i] !== list[i - 1]) differ = true } return differ && (up || down) };
function swaps(table) {
  const out = [];
  for (let c = 0; c < table.head.length; c++) {
    const real = [], text = []; let stop = false, n = 0;
    for (const { r, cells: row } of table.rows) {
      const x = row[c], v = x ? String(x.v ?? '').trim() : ''; if (v === '') continue; n++;
      if (x.formula) { stop = true; break }
      if (x.when) { const [d, m0, y] = x.when.at; real.push({ r, x, d, m: m0 + 1, y, part: x.when.part }); continue }
      const t = !x.skip && !x.number ? dateText(v) : null; if (t) { text.push({ r, x, v, ...t }); continue }
      if (/\p{Nd}/u.test(v)) { stop = true; break }
    }
    if (stop || real.length + text.length < 4) continue;
    const no = x => dayNo(x.y, x.m, x.d) + x.part, back = x => ({ ...x, d: x.m, m: x.d }), can = x => x.d <= 12 && x.d !== x.m;
    const cell = (q, v, to, date) => ({ ...q.x, r: q.r, v, by: { swap: to }, ...(date ? { date } : {}) }), say = x => dateWords(x.y, x.m, x.d, x.part);
    const push = (why, cells, more) => out.push({ kind: 'swap', why, ask: ['swap'], cells: cells.sort((a, b) => a.r - b.r), c, n, ...more });
    if (real.length && text.length) {
      // 'text': each text date says which of its parts is the day, and all of them have to say the same
      const first = text.every(x => x.a > 12 && x.b <= 12 && isDay(x.y, x.b, x.a)), second = text.every(x => x.b > 12 && x.a <= 12 && isDay(x.y, x.a, x.b));
      if (real.length < 2 || text.length < 2 || !(first || second) || real.some(x => x.d > 12) || !real.some(can)) continue;
      const read = text.map(x => ({ ...x, d: first ? x.a : x.b, m: first ? x.b : x.a })), all = [...real.map(x => ({ ...x, was: no(x), now: no(can(x) ? back(x) : x) })), ...read.map(x => ({ ...x, was: no(x), now: no(x) }))].sort((a, b) => a.r - b.r);
      // the column as it stands is in date order and turning the dates would break it: then the real dates are right, and the text entries are somebody's typing
      const before = inOrder(all.map(x => x.was)), after = inOrder(all.map(x => x.now)); if (before && !after) continue;
      const shift = real[0].x.when.shift, styles = new Map(); for (const x of real) styles.set(x.x.st, (styles.get(x.x.st) || 0) + 1); const st = [...styles].sort((a, b) => b[1] - a[1])[0][0];
      if (all.some(x => no({ ...x, part: 0 }) - shift < 0)) continue;
      const cells = [...real.filter(can).map(x => { const y = back(x); return cell(x, say(x), say(y), { num: no(y) - shift }) }), ...read.map(x => cell(x, x.v, say(x), { num: no(x) - shift, st }))];
      push('text', cells, { turn: real.filter(can).length, reals: real.length, texts: text.length, like: text[0].v, dayFirst: first, sorted: !before && after && all.length >= 6, only: all.length === n });
      continue;
    }
    // 'order': one kind of entry only, and the order of the list is the evidence
    const list = real.length ? real : (() => {
      if (!text.every(x => x.long && x.sep === text[0].sep)) return null; const big1 = text.some(x => x.a > 12), big2 = text.some(x => x.b > 12); if (big1 === big2) return null;
      const read = text.map(x => ({ ...x, d: big1 ? x.a : x.b, m: big1 ? x.b : x.a })); return read.every(x => isDay(x.y, x.m, x.d)) ? read : null })();
    if (!list || list.length < 6 || list.filter(x => x.d > 12).length < 2 || list.filter(can).length < 3) continue;
    if (inOrder(list.map(no)) || !inOrder(list.map(x => no(can(x) ? back(x) : x)))) continue;
    const shift = real.length ? real[0].x.when.shift : 0; if (real.length && list.some(x => no({ ...x, part: 0 }) - shift < 0)) continue;
    push('order', list.filter(can).map(x => { const y = back(x); return real.length ? cell(x, say(x), say(y), { num: no(y) - shift }) : cell(x, x.v, x.turn) }), { turn: list.filter(can).length, fixed: list.filter(x => x.d > 12).length, rising: list.map(x => no(can(x) ? back(x) : x)).some((v, i, a) => i && v > a[i - 1]), asText: !real.length, only: list.length === n, eg: (x => [say(x), say(back(x))])(list.filter(can).sort((a, b) => a.r - b.r)[0]) });
  }
  return out;
}
// ---- fifth release: dates that arrive as bare numbers
// Excel keeps a date as a count of days (45283 is December 23, 2023) and shows the count itself when the cell loses its date format. A program that reads the stored value passes the count on, so it turns up in exports too.
// Excel shows the number and says nothing. The evidence here is the heading and the numbers together: the heading names a date and nothing else (Order Date, Created, DOB; not Date Code, Days to Date, Sales to Date, Created By),
// and every number in the column is a five-digit count for a day from 1975 to 2049, or from 1927 under a heading about a birth. A two-digit year with the day of the year, as in 26358, is a number below 27395, so such a column is not asked about.
// Any other number or code in the column, or a formula, and the column is left alone. It is always a question. In a workbook the number stays and the cell takes Excel's own date format; in a CSV the person picks how the date is written.
const DAYHEAD = 'date|dated|datetime|dob|birthday|birthdate|birth|born|deadline|anniversary|created|updated|modified|expires|expiry|expiration|timestamp', BIRTH = 'dob|birthday|birthdate|birth|born';
const NOTDAY = '#|code|id|ids|key|no|nr|num|number|count|days|qty|quantity|amount|total|price|cost|balance|fee|ref|julian|ordinal|serial|age|diff|difference|since|until|between|lag|offset|delta|duration|elapsed|range|by|weight|rank|place|rate';
// The date word has to be what the heading is about. Ship Date ZIP is a ZIP code and Birth Year a year: the word that ends a heading says what the column holds.
// So the last date word ends the heading, or is followed only by words that still speak of the date (Date Shipped, Created At, Date of Sale, Date (UTC)), and the heading never ends in the name of something else:
// Date of Sale is a day, Date of Sale Tax is a tax.
// Birth and born alone say little: Country of Birth is a place. They count beside a word for the day, or as the whole heading.
const AFTER = 'at|on|in|out|time|utc|gmt|est|edt|cst|cdt|mst|mdt|pst|pdt|et|ct|mt|pt|cet|cest|bst|ist|jst|aest|z|tz|timezone|us|usa|uk|eu|local|and|or|last|first|next|actual|original|new|old|due|used|start|end|from|to|paid|sent|sold|made|given|taken|written|begun|built|held|done|bought|value|val|stamp|only|mm|dd|yyyy|yy|m|d|y|ymd|mdy|dmy|iso|format|\\d+|[a-z]{2,}[^e]ed';
const SOFT = 'tax|sale|revenue|discount|profit|loss|account|acct', ENDS = 'year|yr|month|week|quarter|qtr|zip|zipcode|postal|postcode|phone|tel|telephone|mobile|fax|isbn|sku|mpn|upc|ean|gtin|barcode|ssn|ein|fips|unit|percent|pct|score|size|hour|hr|minute|min|second|sec|name|city|state|country|status|type|flag|note|text|label|category|group|class|description|desc|comment|reason|source|user|owner|author|editor|agent|rep|person';
export const dayHead = head => {
  const h = words(head); if (!has(h, DAYHEAD) || has(h, NOTDAY) || / to date | birth order /.test(h)) return false;
  const w = h.trim().split(' '), is = (x, re) => new RegExp(`^(${re})s?$`).test(x), last = w.findLastIndex(x => is(x, DAYHEAD)), rest = w.slice(last + 1);
  const end = w[w.length - 1]; if (is(end, ENDS) || is(end, SOFT) && !(rest.length === 2 && /^(of|for|de)$/.test(rest[0]))) return false;
  if (!w.some(x => is(x, DAYHEAD) && !is(x, 'birth|born')) && w.length > 1 && !has(h, 'day|time')) return false;
  // Orders Created and Rows Updated are counts of things: a plural, or is, was and has, right before the word says so. Status Updated and Address Modified are days
  if (last > 0 && /^(created|updated|modified)$/.test(w[last]) && /[^su]s$/.test(w[last - 1])) return false;
  return !rest.length || /^(of|for|de)$/.test(rest[0]) && rest.length > 1 || rest.every(x => new RegExp(`^(${AFTER})$`).test(x));
};
const COUNTED = /^\d{5}(?:\.\d{1,15})?$/, two = n => String(n).padStart(2, '0');
export const FROM = { plain: [27395, 1975], birth: [10000, 1927] }, UNTIL = [54788, 2049];
function counts(table) {
  const out = [], book = 'path' in table, shift = table.shift || 0;
  for (let c = 0; c < table.head.length; c++) {
    const head = table.head[c] || ''; if (!dayHead(head)) continue;
    const from = has(words(head), BIRTH) ? FROM.birth : FROM.plain, list = []; let stop = false, n = 0, others = 0;
    for (const { r, cells: row } of table.rows) {
      const x = row[c], v = x ? String(x.v ?? '').trim() : ''; if (v === '') continue; n++;
      if (x.formula) { stop = true; break }
      if (x.when) { others++; continue }
      // a count within half a second of the next midnight is left alone with its column: the page can't say which day Excel would show for it
      if (COUNTED.test(v) && (book ? x.number && x.plain : !x.skip)) { const no = +v + shift; if (no < from[0] || no >= UNTIL[0] + 1 || Math.round((no - Math.floor(no)) * 86400) >= 86400) { stop = true; break } list.push({ r, x, v, no }); continue }
      if (!x.skip && !x.number && (dateText(v) || /^\d{4}-\d\d-\d\d(?:[ T]\d\d:\d\d(?::\d\d)?)?$/.test(v))) { others++; continue }
      if (/\p{Nd}/u.test(v)) { stop = true; break }
    }
    if (stop || !list.length) continue;
    const cells = list.map(({ r, x, v, no }) => {
      const whole = Math.floor(no), secs = Math.round((no - whole) * 86400);
      const t = new Date(DAY0 + whole * 864e5), y = t.getUTCFullYear(), m = t.getUTCMonth() + 1, d = t.getUTCDate(), say = dateWords(y, m, d, secs / 86400);
      const time = secs ? ` ${two(Math.floor(secs / 3600))}:${two(Math.floor(secs % 3600 / 60))}${secs % 60 ? ':' + two(secs % 60) : ''}` : '';
      return { ...x, r, v, say, timed: !!secs, at: [y, m, d], by: book ? { date: say } : { iso: `${y}-${two(m)}-${two(d)}${time}`, us: `${m}/${d}/${y}${time}`, eu: `${two(d)}/${two(m)}/${y}${time}` }, date: book ? { num: +v, fmt: secs ? 22 : 14 } : { count: +v } } }); // count: the Excel copy of a CSV holds the date as the number it is
    out.push({ kind: 'serial', ask: book ? ['date'] : ['iso', 'us', 'eu'], cells, c, n, book, others, since: from[1], till: UNTIL[1], times: cells.filter(x => x.timed).length, mac: shift > 0 });
  }
  return out;
}
export function look(table) {
  const { head, rows } = table, found = [];
  // The state or country of the same address. A bill to Boston says nothing about a parcel to Sydney.
  const whose = h => { const w = words(h || '').trim().split(' ').map(x => /^(bill(ing|ed)?|invoiced?|payer)$/.test(x) ? 'bill' : /^(ship(ping|ped)?|deliver(y|ed)?|recipient|receiver|consignee)$/.test(x) ? 'ship' : x).filter(x => x && !/^(zip|zipcode|code|postal|postcode|state|province|region|st|country|nation|name|abbreviation|abbr|address|addr|iso|us|usa|the|of|or|and|s)$/.test(x)); return new Set(w.length > 1 ? w.filter(x => x !== 'to') : w) };
  const within = (a, b) => [...a].every(x => b.has(x)), zips = head.map((h, i) => has(words(h || ''), 'zip|zipcode|postal|postcode') ? i : -1).filter(i => i >= 0);
  const others = c => (re, row, drop) => {
    const mine = drop ? new Set([...whose(head[c])].filter(x => !drop.test(x))) : whose(head[c]), all = head.map((h, i) => i).filter(i => i !== c && !zips.includes(i) && has(words(head[i] || ''), re) && !has(words(head[i]), 'origin|birth|citizenship|nationality|registration|incorporation|manufacture|issue|issued|issuing|license|licence|made'));
    const same = all.filter(i => { const w = whose(head[i]); return w.size === mine.size && within(w, mine) }), twins = zips.filter(i => { const w = whose(head[i]); return w.size === mine.size && within(w, mine) });
    // a column that measures the goods, as Package Length (in) or Width cm, says nothing about how long the barcode is
    if (row) { const said = all.filter(i => !has(words(head[i]), 'in|inch|inches|cm|mm|ft|feet|foot|meter|metre|lb|lbs|kg|oz') && !(has(words(head[i]), 'length') && has(words(head[i]), 'package|box|carton|case|pack|parcel|shipping|ship|item|product|unit|cable|cord|shelf'))); return said.length ? r => said.map(k => table.byRow.get(r)?.[k]?.v?.trim()).filter(Boolean).join(', ') : null }
    const k = twins.length < 2 ? same[0] : same.length === twins.length ? same[twins.indexOf(c)] : undefined; // another address proves nothing, so without its own state the ZIP code is a question
    return k === undefined ? null : r => table.byRow.get(r)?.[k]?.v;
  };
  // A column that differs on some rows, as BRAF beside KRAS, still counts where it agrees at least as often as it differs, but it is never sure: the date stays a question with both names.
  // other columns that hold the same value in every row, except where this one shows a date Excel made: Original symbol, Alias, a copy made before or after. Looked for only when a gene column needs it.
  // A column that matches on no other row still counts where it spells a name Excel turns into this date, as 1MAR beside 1-Mar: it is not sure enough to go back unasked, but it is enough to ask
  // A column that differs more often than it agrees is no copy of this one, and it can't veto anything. But where it holds a name Excel turns into this very date, as 1MAR beside 1-Mar, that name is evidence for that row alone: the date becomes a question with both spellings, never MARCH1 unasked
  // Every such column is gathered before anything is decided, so their order in the file changes nothing. Each one says, row by row, what it holds; a copy of the date itself says nothing
  const twin = c => () => { const all = []; for (let k = 0; k < head.length; k++) { if (k === c) continue; let same = 0, spells = 0, differ = 0; for (const { cells: row } of rows) { const a = row[c]?.v.trim(), b = row[k]?.v.trim(); if (!a || !b) continue; if (a === b) { if (!dayMon.test(a) && !monYear.test(a)) same++ } else if (!dayMon.test(a) && !monYear.test(a)) differ++; else if (saved(b) === a) spells++ } const agrees = differ ? same >= differ : same; if (agrees || spells) all.push({ k, h: (head[k] || '').trim(), sure: same >= 2 && !differ, lone: !agrees }) } return all.length ? r => { const a = table.byRow.get(r)?.[c]?.v?.trim(); return all.map(w => ({ ...w, v: table.byRow.get(r)?.[w.k]?.v?.trim() })).filter(w => w.v && (!w.lone || saved(w.v) === a)) } : null };
  for (let c = 0; c < head.length; c++) {
    const cells = []; for (const { r, cells: row } of rows) { const x = row[c]; if (x && x.v.trim() !== '' && !x.skip) cells.push({ ...x, r, v: x.v.trim(), ...(x.v !== x.v.trim() ? { spaced: true } : {}) }) }
    // a cell a formula reads keeps its value: it leaves every finding and is named once, as held by a formula (repair 21)
    if (cells.length) { const held = new Map(); for (const f of column(head[c] || '', cells, others(c), table.guess, twin(c), table.tied)) { const keep = ['off', 'held', 'mine'].includes(f.kind) ? f.cells : f.cells.filter(x => !x.held); for (const x of f.cells) if (!keep.includes(x)) held.set(x.r, x); if (keep.length) found.push({ ...f, cells: keep, c, head: head[c] || '', table, n: cells.length }) } if (held.size) found.push({ kind: 'reach', blind: !!table.blind, cells: [...held.values()].sort((a, b) => a.r - b.r).map(({ to, ...x }) => x), c, head: head[c] || '', table, n: cells.length }) }
  }
  // fourth release: dates whose day and month Excel swapped. A formula may read these cells: a date stays a date, and the copy asks Excel to work every formula out again
  // In a workbook a column whose dates are all text is left alone: Excel converted none of them, the copy would hold them as text again, and every sentence about swapped dates in a workbook speaks of real dates. A CSV or pasted list, where every date is text, is asked about by its order
  if (!table.blind) for (const f of swaps(table)) { const formulas = f.cells.filter(x => x.held).length; if (f.asText && 'path' in table) continue; found.push({ ...f, head: head[f.c] || '', table, formulas }) }
  // fifth release: dates that arrive as bare numbers. In a workbook the number stays as it is and only the way the cell shows it changes, so a formula that uses the cell is not a reason to leave it
  // a cell belongs to one finding: where another rule already holds a number of the column, the page asks nothing about dates there
  if (!table.blind) for (const f of counts(table)) { const rows = new Set(f.cells.map(x => x.r)); if (found.some(g => g.c === f.c && g.table === table && g.cells.some(x => rows.has(x.r)))) continue; found.push({ ...f, head: head[f.c] || '', table }) }
  // a repaired heading has to stay the only one of its name, and a pivot table, slicer or query would still ask for the old one
  const bad = table.guess ? [] : head.map((x, c) => [c, x && !table.headCells[c].skip && accents(table.headCells[c].v.trim())]).filter(x => x[1]), low = s => s.replace(/\s+/g, ' ').toLowerCase(), names = head.map((x, c) => low(bad.find(b => b[0] === c)?.[1] ?? x)), twice = ([c]) => names.indexOf(names[c]) !== names.lastIndexOf(names[c]), kept = ([c]) => !!table.headCells[c].held || !!table.tied?.(table.headCells[c].v, !!table.lists?.some(l => l.r === table.headRow && c >= l.c && c <= l.z));
  const heads = (kind, list, more = {}) => list.length && found.push({ kind, heads: true, ...more, c: list[0][0], head: '', table, n: head.length, cells: list.map(([c, to]) => ({ r: table.headRow, c, v: head[c], to })) });
  heads('accents', bad.filter(x => !twice(x) && !kept(x))); heads('held', bad.filter(twice).map(([c]) => [c]), { twice: true }); heads('held', bad.filter(x => !twice(x) && kept(x)).map(([c]) => [c]));
  // An answer is offered only when the forward model agrees: Excel, given that text, would store exactly what the cell holds now. 'whole' is not a recovery: it saves the same digits as text
  for (const f of found) if (f.ask && f.kind !== 'whole') f.ask = f.ask.filter(k => { const to = f.cells.map(x => [x, way(f, x, k)]).filter(y => y[1] != null); return to.length > 0 });
  return found.filter(f => !f.ask || f.ask.length);
}

// what one finding changes, given the person's answer
export function fixed(f, answer) {
  if (f.ask) return !answer || answer === 'keep' ? [] : f.cells.map(x => ({ ...x, to: way(f, x, answer) })).filter(x => x.to);
  if (f.kind === 'short') return answer === 'yes' ? f.cells.map(x => ({ ...x, to: x.v.padStart(f.width, '0') })) : [];
  return f.cells.filter(x => x.to !== undefined && x.to !== x.v);
}

// an older copy of the same table: what it held goes back wherever Excel explains the difference
export function refill(now, old) {
  const broken = now.guess ? () => null : accents, norm = s => { const t = broken(s || '') ?? (s || ''); return words(t).trim() || t.trim().toLowerCase() }, names = now.head.map(norm), were = old.head.map(norm);
  // the second Barcode belongs to the second Barcode, and to none if the lists don't have as many
  const map = names.map((k, c) => { const here = names.flatMap((x, i) => x === k ? i : []), there = were.flatMap((x, i) => x === k ? i : []); return k && here.length === there.length ? there[here.indexOf(c)] : -1 });
  const becomes = (o, v) => { if (o === v) return true; const a = saved(o); return (a === v || saved(a) === v) && !(now.guess && /[^\x00-\x7f]/.test(o)) || broken(v) !== null && (broken(v) === o || broken(broken(v) || '') === o) };
  // 1470.30 and 1470.3 are one amount. In a column of codes or versions they are two.
  const code = now.head.map(h => { const w = words(h); return codes(h) || has(w, 'model|section|chapter|clause') && !has(w, MONEY) }), plain = /^(-?\d*\.?\d*|-?[\d.]+E[+-]\d+|\([\d.]+\))$/i;
  const same = (w, v, c) => !code[c] && !/^-?0\d/.test(w) && plain.test(w) && Number(w.replace(/^\((.*)\)$/, '-$1')) === Number(v) && (!/E/i.test(v) || /E/i.test(w));
  const val = (row, c) => row[c]?.v.trim() ?? '';
  // a date in a workbook is a number that other cells may count with. It is only taken for text where the heading or the older values show that it never was a date
  const days = now.head.map((h, c) => { if (!now.path || map[c] < 0) return false; const w = words(h), o = old.rows.map(x => val(x.cells, map[c])); return has(w, `${DAYS}|${MAYBE}`) || !has(w, `${NODAY}|gene|gene symbol|gene name|protein`) && !o.some(v => /^\d{1,3} ?[-/] ?\d{1,3}$/.test(v) && saved(v) === v && v.split(/[-/]/).some(k => +k > 31)) && o.filter(v => GENES.test(v.toUpperCase()) && /\d/.test(v) && saved(v) === v).length < 2 });
  // Which row is which: the columns that name a thing vote. A price, a date or a size names nothing, and a running number (1, 2, 3 in both files) only says where a row stands.
  const runs = (rows, c) => { const v = rows.map(x => val(x.cells, c)).filter(Boolean), step = +v[0]; return v.length > 1 && /^\d+$/.test(v[0]) && step > 0 && v.every((x, i) => +x === step * (i + 1)) };
  const naming = [], spare = [], counter = [], digits = /^-?\$?[\d.,]+%?$/;
  now.head.forEach((h, c) => { if (map[c] < 0) return; counter[c] = COUNT.test(h.trim()) && runs(now.rows, c) && runs(old.rows, map[c]); if (counter[c]) return; const w = words(h), v = now.rows.map(x => val(x.cells, c)).filter(Boolean); if (!code[c] && has(w, `${MONEY}|${DAYS}|${MAYBE}|${SIZES}|year`)) return; (!code[c] && !bars(h) && v.filter(x => digits.test(x)).length * 2 > v.length ? spare : naming).push(c) });
  // The same row only when every column both files have says so. Price and stock may differ, and under the item's own code also a plain Qty, when most of them changed, and the day it was last counted. Nothing else: a list of what makes two items different would always miss one.
  const cutoff = v => !!lost(v) || /^\d{16,}$/.test(v) && !+v.slice(15), cutAt15 = (o, v) => /^\d{16,}$/.test(o) && o.length === v.length && o.slice(0, 15) === v.slice(0, 15) && !+v.slice(15);
  const people = now.head.some((h, c) => map[c] >= 0 && has(words(h), `customer|client|buyer|recipient|${EVENT}`)), loose = now.head.map(h => !people && !codes(h) && /^ ((unit|retail|sales?|list|our|new|current|regular|variant|net|gross|wholesale|usd|eur|gbp|compare at) )*(price|cost|msrp|rrp)( (usd|eur|gbp|each))? $|^ ((variant|current|qty|quantity|units) )*((in )?stock|on hand|inventory|available)( (qty|quantity|level|on hand))? $/.test(words(h)));
  const amount = now.head.map(h => !people && /^ (qty|quantity) $/.test(words(h))), recent = now.head.map(h => !people && /^ (last )?(updated|update|modified|changed|counted|count|checked|sold)( (at|on|date))? $/.test(words(h)) && /last|date|ed /.test(words(h)));
  const own = now.head.map((h, c) => map[c] >= 0 && code[c] && now.rows.filter(x => /\d/.test(val(x.cells, c))).length * 2 > now.rows.length && has(words(h), 'sku|item|article|product code|product id|part') && !has(words(h), 'parent|group|base|style|model')), itself = (x, old) => own.some((y, c) => y && !!val(x.cells, c) && agree(val(old.cells, map[c]), val(x.cells, c), c));
  const asDate = o => { const m = /^(\d{4})-(\d\d?)-(\d\d?)$/.exec(o) || (m => m && [0, m[3], m[1], m[2]])(/^(\d\d?)\/(\d\d?)\/(\d{4})$/.exec(o)); return m ? [String(Date.UTC(m[1], m[2] - 1, m[3]) / 864e5 + 25569), `${+m[3]}-${MON[m[2] - 1]}`] : [] }, plainly = s => s.replace(/\s+/g, ' ').toLowerCase();
  const agree = (o, v, c) => o === v || !!o && !!v && (becomes(o, v) || cutAt15(o, v) || same(o, v, c) || !code[c] && (plainly(o) === plainly(v) || !!now.path && asDate(o).includes(v)));
  // Columns that only one list has. Two that share most of their values are one column under another name: it has to agree too, but nothing is filled in from it.
  const set = (rows, c) => new Set(rows.map(x => val(x.cells, c)).filter(Boolean)), gone = were.flatMap((_, k) => map.includes(k) ? [] : [k]), left = gone.filter(k => set(old.rows, k).size > 1), lone = [];
  const within = (rows, c, s) => rows.filter(x => s.has(val(x.cells, c))).length / rows.length;
  names.forEach((_, c) => { if (map[c] >= 0) return; const mine = set(now.rows, c), best = gone.map(k => [k, Math.min(within(now.rows, c, set(old.rows, k)), within(old.rows, k, mine))]).sort((a, b) => b[1] - a[1])[0], k = mine.size && best?.[1] >= .5 ? best[0] : undefined; if (k !== undefined || mine.size > 1) lone.push([c, k]) });
  const still = [], holds = (x, old, known, all) => map.every((k, c) => k < 0 || counter[c] || agree(val(old.cells, k), val(x.cells, c), c) || !all && !!val(x.cells, c) && (loose[c] && (known || !still[c]) || (amount[c] && !still[c] || recent[c]) && itself(x, old))) && lone.every(([c, k]) => k === undefined || agree(val(old.cells, k), val(x.cells, c), c));
  const place = new Map(now.rows.map((x, i) => [x.r, i])), at = r => place.get(r);
  // Two rows may take the same older row only as one item twice, as in order lines: its own code is the same, and no size or color stands beside them.
  const shared = (pair, torn) => { const by = new Map(); for (const [r, o] of pair) by.has(o) ? by.get(o).push(r) : by.set(o, [r]); for (const [o, list] of by) { if (list.length < 2) continue; const rows = list.map(r => now.rows[at(r)]); twice.add(o); if (!rows.every(x => itself(x, o)) || lone.some(([c]) => has(words(now.head[c]), KINDS) && new Set(rows.map(x => val(x.cells, c))).size > 1)) for (const r of list) { pair.delete(r); torn.push(r) } } }, twice = new Set();
  // Digits that are gone come from the older row alone. A bin or a customer gets another item next month, so more than that has to agree; a parcel or an order needs its own number or date.
  const once = new Map(), alone = (c, o) => { if (!once.has(c)) { const n = new Map(); for (const x of old.rows) { const v = val(x.cells, map[c]); n.set(v, (n.get(v) || 0) + 1) } once.set(c, n) } return once.get(c).get(val(o.cells, map[c])) === 1 }, aDay = v => /\d/.test(v) && (/^\d{1,4}[-/.]\d\d?[-/.]\d{1,4}\b/.test(v) || /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b/i.test(v) || !!now.path && /^\d{5}(\.\d+)?$/.test(v));
  const proves = now.head.map((h, c) => { const event = has(words(h), EVENT); return (x, o) => !(event && twice.has(o)) && map.some((k, d) => {
    if (d === c || k < 0 || counter[d] || loose[d] || amount[d] || recent[d]) return false; const v = val(x.cells, d), u = words(now.head[d]), place = has(u, PLACE); if (!v || cutoff(v)) return false;
    if (event) return has(u, EVENT) && !place && codes(now.head[d]) && /\d/.test(v) && alone(d, o) || has(u, `${DAYS}|${MAYBE}`) && aDay(v);
    return !has(u, `${DAYS}|${MAYBE}|${EVENT}`) && (!place || has(u, 'product|item|article|title') || !bars(h) && codes(now.head[d])) || !bars(h) && has(u, 'name|customer|person|employee|email') }) });
  const index = c => { const at = new Map(); for (const x of old.rows) { const o = val(x.cells, map[c]); if (!o) continue; for (const k of new Set([o, saved(o)])) at.has(k) && at.get(k) !== x ? at.set(k, null) : at.set(k, x) } return { c, at, won: 0 } };
  const vote = cols => { // a row is sure when more columns lead to it than to all other rows together
    const maps = cols.map(index), pair = new Map(), torn = [];
    for (const x of now.rows) {
      const n = new Map(); for (const m of maps) { const v = val(x.cells, m.c), o = v && !cutoff(v) && (m.at.get(v) || m.at.get(broken(v) ?? '')); if (o) n.set(o, [...(n.get(o) || []), m]) }
      const [first, ...rest] = [...n].sort((a, b) => b[1].length - a[1].length); if (!first) continue;
      if (first[1].length > rest.reduce((a, r) => a + r[1].length, 0)) { pair.set(x.r, first[0]); for (const m of first[1]) m.won++ } else torn.push(x.r);
    }
    for (const c of map.keys()) if (map[c] >= 0 && (loose[c] || amount[c])) { let n = 0, off = 0; for (const [r, o] of pair) { n++; if (!agree(val(o.cells, map[c]), val(now.rows[at(r)].cells, c), c)) off++ } still[c] = off <= .5 * n || amount[c] && set(now.rows, c).size < 2 } // one new price among old ones may be another item
    for (const [r, o] of pair) if (!holds(now.rows[at(r)], o, maps.some(m => code[m.c] && m.at.get(val(now.rows[at(r)].cells, m.c)) === o))) { pair.delete(r); torn.push(r) }
    shared(pair, torn); maps.sort((a, b) => b.won - a.won); const key = maps.find(m => code[m.c] && m.won);
    return { pair, torn, by: (key || maps[0])?.c };
  };
  const enough = v => (v.pair.size + v.torn.length) * 2 >= now.rows.length; let got = vote(naming); if (!enough(got)) got = vote([...naming, ...spare]);
  let { pair, torn, by } = got;
  const sure = enough(got); if (!sure && now.rows.length !== old.rows.length) return null;
  if (!sure) {
    // By their order, when nearly everything that differs from row to row agrees. What most rows share proves nothing.
    const often = now.head.map((_, c) => { const n = new Map(); for (const x of now.rows) { const v = val(x.cells, c); n.set(v, (n.get(v) || 0) + 1) } return n }), says = (x, c) => map[c] >= 0 && !counter[c] && val(x.cells, c) && often[c].get(val(x.cells, c)) * 2 <= now.rows.length;
    let alike = 0, all = 0; pair = new Map(); torn = []; by = null;
    now.rows.forEach((x, i) => { map.forEach((k, c) => { if (!says(x, c) || cutoff(val(x.cells, c))) return; all++; if (becomes(val(old.rows[i].cells, k), val(x.cells, c))) alike++ }); holds(x, old.rows[i], false, true) ? pair.set(x.r, old.rows[i]) : torn.push(x.r) });
    if (!all || alike <= .9 * all) return null;
    if (torn.length || lone.some(l => l[1] === undefined) || left.some(k => !lone.some(l => l[1] === k))) { // the order may have changed, so it can't tell two rows apart that read the same
      const whole = map.map((k, c) => k >= 0 && !counter[c] && now.rows.every((x, i) => !pair.has(x.r) || val(x.cells, c) === val(old.rows[i].cells, k)) ? k : -1).filter(k => k >= 0).concat(lone.flatMap(l => l[1] ?? [])), reads = o => JSON.stringify(whole.map(k => saved(val(o.cells, k)))), n = new Map(); for (const o of old.rows) n.set(reads(o), (n.get(reads(o)) || 0) + 1);
      for (const [r, o] of pair) if (n.get(reads(o)) > 1) { pair.delete(r); torn.push(r) }
    }
  }
  const cells = [], other = []; let dates = 0;
  // A value is offered only when Excel, given the older value, would have written exactly what the cell holds now. A code that only shares its first 15 digits is a comparison to check, never an offer,
  // and a formula's stored result in the older file is no original at all (repair 21)
  for (const x of now.rows) { const o = pair.get(x.r); if (o) map.forEach((k, c) => { if (k < 0) return; const v = val(x.cells, c), w = val(o.cells, k); if (!v || !w || v === w || x.cells[c].skip || x.cells[c].held || same(w, v, c) || saved(w) === w && broken(v) !== w && saved(saved(w)) === w) return; if (o.cells[k]?.formula) { if (cutoff(v) || lost(v)) other.push({ r: x.r, c, v }); return } if (becomes(w, v)) if (cutoff(v) && !proves[c](x, o)) other.push({ r: x.r, c, v }); else if (days[c] && (dayMon.test(v) || monYear.test(v))) dates++; else cells.push({ r: x.r, c, v, to: w }); else if (cutAt15(w, v) || lost(v) || v === '#NAME?') other.push({ r: x.r, c, v }) }) }
  // Rows to show before anything is filled in. What only one file has can't be compared, so it is shown or at least named, sizes and colors first, and each size or color once if six rows can do it.
  const label = ([c, k]) => { const a = c >= 0 && now.head[c], b = k >= 0 && old.head[k]; return a && b && norm(a) !== norm(b) ? `${a} / ${b}` : a || b || '' }, mine = ([c], r) => c < 0 ? null : val(now.rows[at(r)].cells, c), theirs = ([, k], r) => k < 0 ? null : val(pair.get(r).cells, k);
  const back = new Set(cells.map(x => `${x.r},${x.c}`)), piece = c => has(words(now.head[c]), UNIT), apart = now.head.map((h, c) => piece(c) || !!h.trim() && words(h) !== ' code ' && !has(words(h), `${GOODS}|${EVENT}`)), unit = cells.filter(x => cutoff(x.v) && apart[x.c]), cut = unit.length ? unit : cells.filter(x => cutoff(x.v)), fills = (cut[0] || cells[0])?.c ?? 0, rows = [...new Set((cut.length ? cut : cells).filter(x => x.c === fills).map(x => x.r))];
  const kind = x => has(words(label(x)).replace(/^ variant (?!title|name|description)(?=.)/, ' '), KINDS), single = [...names.flatMap((_, c) => map[c] < 0 && !lone.some(l => l[0] === c && l[1] !== undefined) ? [[c, -1]] : []), ...gone.filter(k => !lone.some(l => l[1] === k)).map(k => [-1, k])].filter(x => rows.some(r => mine(x, r) || theirs(x, r))), sides = [...single.filter(kind), ...single.filter(x => !kind(x))];
  const pairs = map.flatMap((k, c) => k >= 0 && c !== fills && !counter[c] ? [[c, k]] : []), differ = ([c, k], r) => mine([c, k], r) !== theirs([c, k], r), pick = [], seen = new Set(), kinds = sides.filter(kind).length, news = r => sides.flatMap((x, i) => { const v = `${i},${mine(x, r) ?? theirs(x, r)}`; return seen.has(v) ? [] : [[v, i < kinds]] });
  const take = r => { for (const [v] of news(r)) seen.add(v); pick.push(r) }, twins = new Map(); for (const r of rows) { const o = pair.get(r); if (twice.has(o)) twins.has(o) ? twins.get(o).push(r) : twins.set(o, [r]) }
  const two = [...twins.values()].map(l => [l[0], l.find(r => sides.some(x => x[0] >= 0 && mine(x, r) !== mine(x, l[0])))]).find(l => l[1]); if (two) two.forEach(take);
  while (pick.length < (kinds > 3 ? 3 : 6) && pick.length < rows.length) { let best, most = 0; for (const r of rows) if (!pick.includes(r)) { const n = news(r).reduce((a, v) => a + (v[1] ? 100 : 1), pick.length < 3 && pairs.some(x => differ(x, r)) ? 1 : 0); if (n > most) { most = n; best = r } } if (most < 100 && pick.length > 2) break; take(best ?? rows.find(r => !pick.includes(r))) }
  const name = pairs.filter(x => x[0] !== by && has(words(now.head[x[0]]), 'product|item|article|title|name|description')).slice(0, 1), first = [...pairs.filter(x => x[0] === by), ...name], rest = pairs.filter(x => !first.includes(x)), off = rest.filter(x => pick.some(r => differ(x, r))), alike = [...lone.filter(l => l[1] !== undefined), ...rest.filter(x => !off.includes(x))].filter(x => pick.some(r => mine(x, r)));
  const cols = [...first, ...sides.slice(0, Math.max(4, kinds)), ...off, ...alike.slice(0, first.length > 1 ? 1 : 2), [fills, map[fills]]];
  const show = { at: cols.length - 1, heads: cols.map(label), rows: pick.map(r => ({ r, now: cols.map(x => mine(x, r)), old: cols.map(x => theirs(x, r)), back: cols.map(x => back.has(`${r},${x[0]}`)) })), sides: sides.map(x => [label(x), x[0] >= 0, x[0] >= 0 ? were.includes(names[x[0]]) : names.includes(were[x[1]])]), more: sides.filter(x => !cols.includes(x)).map(label), unit: unit.length ? { heads: [...new Set(unit.map(x => now.head[x.c]))], c: [...new Set(unit.map(x => x.c))], piece: unit.some(x => piece(x.c)) } : null };
  return { cells, other, dates, show, torn: torn.length, by: by === null || by === undefined ? null : now.head[by], rows: pair.size };
}

// ---- Sixth release: what Excel would do to a file it has not opened yet.
// Every cell under the headings goes through saved() in excel.js, the model checked line by line against Excel itself (test/truth.tsv): what comes back is what
// American Excel shows for that cell after it opens the file, and what it writes when the file is saved again. A cell the model leaves alone is never named.
// Two tiers. harm: characters are gone or the entry means something else (zeros, long, date, number, formula).
// form: the same value written another way (day: 2026-03-04 as 3/4/2026, ends: 19.50 as 19.5, word: true as TRUE).
// A file with semicolons between its cells comes from a computer set up for decimal commas, where Excel reads dates and decimals by other rules than the model's.
// There only an entry made of digits alone is judged: a zero in front is dropped and a number longer than 11 digits is cut short under every setting.
export const AHEAD = { harm: ['cut', 'zeros', 'long', 'date', 'time', 'seconds', 'number', 'formula', 'letters'], form: ['day', 'clock', 'ends', 'word'] };
const xMonth = w => { const k = w.toLowerCase(); return MONTHS.findIndex(M => { const m = M.toLowerCase(); return k === m || k === m.slice(0, 3) || k === 'sept' && m === 'september' }) }; // two and MONTHS are declared above
// a time of day as Excel reads it: [hours, minutes, seconds or null, 'AM', 'PM' or '']. Excel 16's own lines in test/truth.tsv: 3:15 and 10:30 stay, 1:2 becomes 1:02, 25:00 becomes 25:00:00, 2 PM becomes 2:00 PM
function xClock(t) {
  const m = /^(\d{1,2})(?::(\d{1,2}))?(?::(\d{1,2}))?(?: ([AP])M)?$/i.exec(t); if (!m || m[2] === undefined && !m[4]) return null;
  const h = +m[1], mi = +(m[2] ?? 0), se = m[3] === undefined ? null : +m[3], ap = m[4] ? `${m[4].toUpperCase()}M` : '';
  return mi > 59 || se > 59 || ap && (h < 1 || h > 12) ? null : [h, mi, se, ap];
}
const xShown = ([h, mi, se, ap]) => ap ? `${h}:${two(mi)}${se === null ? '' : `:${two(se)}`} ${ap}` : h > 23 ? `${h}:${two(mi)}:${two(se ?? 0)}` : `${h}:${two(mi)}${se === null ? '' : `:${two(se)}`}`;
const xReal = (y, m, d) => { const x = new Date(Date.UTC(y, m, d)); return y >= 1900 && y <= 9999 && x.getUTCMonth() === m && x.getUTCDate() === d };
// a date of three numbers as Excel shows it, 3/4/2026, or null when Excel would not read it as a date
function xWhole(d) {
  if (!/^\d{1,2}[-/]\d{1,2}[-/]\d{1,4}$/.test(d) && !/^\d{4}[-/]\d{1,2}[-/]\d{1,2}$/.test(d)) return null;
  let s; try { s = saved(d) } catch { return null } const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s || ''); return m && xReal(+m[3], +m[1] - 1, +m[2]) ? s : null;
}
// Times of day, dates with a time and dates with a month name, which the model in excel.js leaves alone. undefined: none of these. null: Excel shows it as written.
// Excel's standard forms: h:mm for a time, m/d/yyyy h:mm for a date with a time (the seconds stay in the cell and are not shown), d-mmm-yy for a date written with a month name.
function xTimed(t) {
  const c = xClock(t); if (c) { const to = xShown(c); return to === t ? null : [/:\d(?!\d)/.test(t) ? 'time' : 'clock', to] } // 1:2 is more likely a ratio or a score than a time
  const dt = /^(\S+) (\d{1,2}:\d{1,2}(?::\d{1,2})?(?: [AP]M)?)$/i.exec(t);
  if (dt) { const d = xWhole(dt[1]), k = xClock(dt[2]); if (!d || !k || !k[3] && k[0] > 23) return undefined; if (k[3]) return null; /* release check 33, note 2: a date with a time and AM or PM. Four checks doubted the 24-hour form, and truth.tsv has no line for it: nothing is said */ const to = `${d} ${k[3] ? k[0] % 12 + (k[3] === 'PM' ? 12 : 0) : k[0]}:${two(k[1])}`; return to === t ? null : [k[2] ? 'seconds' : 'day', to] }
  const a = /^(\d{1,2})([- ])([A-Za-z]{3,9})\2(\d{4}|\d{2})$/.exec(t), b = !a && /^([A-Za-z]{3,9}) (\d{1,2}), ?(\d{4})$/.exec(t); if (!a && !b) return undefined;
  const [d, w, y] = a ? [+a[1], a[3], a[4]] : [+b[2], b[1], b[3]], i = xMonth(w), yr = y.length === 2 ? (+y < 50 ? 2000 : 1900) + +y : +y; if (i < 0 || !xReal(yr, i, d)) return undefined;
  const to = `${d}-${MON[i]}-${two(yr % 100)}`; return to === t ? null : ['day', to];
}
// the same letters as Excel for Windows reads them in a file with no UTF-8 mark at its start: José comes out as JosÃ© (truth.tsv has eleven such lines)
export const west = v => new TextDecoder('windows-1252').decode(new TextEncoder().encode(v));
// true for the bytes of a text file in UTF-8 that doesn't start with the mark Excel looks for
export const noMark = b => !(b[0] === 0xef && b[1] === 0xbb && b[2] === 0xbf) && !(b[0] === 0xff && b[1] === 0xfe) && !(b[0] === 0xfe && b[1] === 0xff);
// true when t, which starts with =, is written as a formula Excel can read: names, numbers, cell addresses, brackets and the signs of a sum. Text in quotes counts as one value.
// An address of a web page, a mail address, a list with semicolons and two words side by side are not: Excel leaves those as text, and the page says nothing about them
export function formulaic(t) {
  // release check 27: read as Excel reads a formula, piece by piece. =192.168.1.1, =1.2.3, =10kg, =a==b, =(), =1,2 and =1)(2 are not formulas, and Excel leaves them as text
  const s = t.slice(1); if (t[0] !== '=' || s.length > 2000 || !/^[A-Za-z0-9("$.+-]/.test(s)) return false;
  let i = 0, zero = false; const sp = () => { while (s[i] === ' ') i++ }, take = re => { re.lastIndex = i; const m = re.exec(s); if (m) i += m[0].length; return m }, eat = re => !!take(re);
  // release check 28: a sheet has columns A to XFD and rows 1 to 1048576. =$A$0, =00:00 and =1:9999999 point outside it, and Excel leaves them as text
  const colOk = c => [...c.toUpperCase()].reduce((a, ch) => a * 26 + ch.charCodeAt(0) - 64, 0) <= 16384, rowOk = r => +r >= 1 && +r <= 1048576;
  const NUM = /(?:\d+\.?\d*|\.\d+)(?:[Ee][+-]?\d{1,3})?(?![A-Za-z0-9_.$])/y, STR = /"(?:[^"]|"")*"/y, CELL = /\$?([A-Za-z]{1,3})\$?(\d{1,7})(?![A-Za-z0-9_.(])/y, COLS = /\$?([A-Za-z]{1,3}):\$?([A-Za-z]{1,3})(?![A-Za-z0-9_.$(:])/y, ROWS = /\$?(\d{1,7}):\$?(\d{1,7})(?![A-Za-z0-9_.$:])/y, NAME = /[A-Za-z_][A-Za-z0-9_.]*/y, OP = /<=|>=|<>|[-+*\/^&=<>]/y;
  // release check 29: a number Excel can't hold (9E999, 1e309, 1E-400) is no number in a formula either, and Excel leaves the entry as text
  // release check 31: 0E999 has an exponent Excel can't hold, whatever stands in front of it
  const lit = m => { const a = Math.abs(+m), e = /e([+-]?\d+)$/i.exec(m); return !(e && Math.abs(+e[1]) > 307) && (!/[1-9]/.test(m.split(/e/i)[0]) || a >= 1e-307 && a < 1e308) };
  // release check 31: a row number with a zero in front ($A$01, A01, 01:02). The page has no record of what Excel does with it, so the entry is not counted as a formula
  const cell = () => { const m = take(CELL); if (m && /^0\d/.test(m[2])) zero = true; return !!m && colOk(m[1]) && rowOk(m[2]) };
  const ref = () => { const at = i; let m; if (m = take(COLS)) { if (colOk(m[1]) && colOk(m[2])) return true; i = at; return false } if (m = take(ROWS)) { if (/^0\d/.test(m[1]) || /^0\d/.test(m[2])) zero = true; if (rowOk(m[1]) && rowOk(m[2])) return true; i = at; return false } return cell() && (s[i] !== ':' || (i++, cell())) };
  const value = d => { sp();
    if (s[i] === '(') { i++; if (!sum(d + 1)) return false; sp(); if (s[i] !== ')') return false; i++; return true }
    if (eat(STR)) return true;
    const at = i; if (ref()) return true; i = at; { const m = take(NUM); if (m) return lit(m[0]) } i = at; const nm = take(NAME); if (!nm) return false;
    // release check 33: a sheet name in front of a reference (=Sheet1!A1, =TRUE!A1). A CSV has one sheet, named after the file, and the page has no record of what Excel does with another name: not counted as a formula
    if (s[i] === '!') return false;
    // release check 33: R, C, RC and R1C1 alone are Excel's own words for rows and columns; no record of what Excel does with them, so they are not counted
    if (s[i] !== '(') return !/^(r\d*c\d*|r\d*|c\d*)$/i.test(nm[0]);
    if (/^[a-z]{1,3}\d+$/i.test(nm[0]) && !/^log10$/i.test(nm[0])) return false; // release check 34, note 1: a cell address used as the name of a function (=A1()); LOG10 is the one function written that way
    i++; sp(); if (s[i] === ')') { i++; return true }
    for (;;) { sp(); if (s[i] !== ',' && s[i] !== ')') { if (!sum(d + 1)) return false; sp() } if (s[i] === ')') { i++; return true } if (s[i] !== ',') return false; i++ } };
  const signed = d => { sp(); while (s[i] === '+' || s[i] === '-') { i++; sp() } if (!value(d)) return false; sp(); while (s[i] === '%') { i++; sp() } return true };
  const sum = d => { if (d > 40 || !signed(d)) return false; for (;;) { sp(); if (!eat(OP)) return true; if (!signed(d)) return false } };
  return sum(0) && i === s.length && !zero;
}
export function fate(v, comma = false) { // [kind, what Excel would show] for one entry, null when Excel would leave it as it is. A formula that reads other cells has no known result: [kind, null]
  const t = v.replace(/^ +| +$/g, ''); if (!t || comma && !/^\d+$/.test(t)) return null;
  // release check 28: with a space in front, =1+2 is text to Excel. A number with a space in front is still read as a number (truth.tsv has two)
  if (v[0] === ' ' && /^[=+-]/.test(t) && !/^[+-]?(\d+\.?\d*|\.\d+)$/.test(t)) return null;
  if (!comma) { const x = xTimed(t); if (x !== undefined) return x }
  let s; try { s = saved(v) } catch { return null }
  if (s === null) return ['formula', null];
  // a formula the model can't work out (=2*3, =SUM(1,2), =NOW()) comes back as written. Excel would still show its result, which the page doesn't know
  if ((s === v || s === t) && t[0] === '=' && formulaic(t)) return ['formula', null];
  if (s === v || s === t) return null;
  const num = /^[+-]?(\d+\.?\d*|\.\d+)$/.test(t), sci = /^[+-]?\d+(\.\d*)?E[+-]?\d{1,3}$/i.test(t), par = /^\(\d+(\.\d+)?\)$/.test(t);
  if (sci) return ['number', s];
  if (/^[=+-]/.test(t) && !num) return ['formula', s];
  if (/E[+-]\d+$/.test(s)) return ['long', comma ? s.replace('.', ',') : s];
  if (num && /^[+-]?0\d/.test(t)) return ['zeros', s];
  if (par || /^\+/.test(t)) return ['number', s];
  // release check 35, blocker 1: the same number, digit by digit. As doubles 1.000000000000000000001 and 1 are equal, and the page said the number stays the same while Excel drops its last digits
  const dec = x => { const m = /^[+-]?(\d*)\.?(\d*)$/.exec(x), w = m[1].replace(/^0+/, ''), p = m[2].replace(/0+$/, ''); return (x[0] === '-' && (w || p) ? '-' : '') + (w || '0') + (p ? '.' + p : '') };
  if (num) return [dec(t) === dec(s) ? 'ends' : 'long', s];
  if (/^(true|false)$/i.test(t)) return ['word', s];
  if (/^\d{1,2}[-/]\d{1,2}[-/]\d{1,4}$/.test(t) || /^\d{4}[-/]\d{1,2}[-/]\d{1,2}$/.test(t)) return ['day', s];
  return ['date', s];
}
// the forecast for one table of a CSV or of pasted cells. taken: "row,column" of every cell a finding of look() already speaks about, which is left out here.
// Gives { harm, form, kinds: Map kind -> [{ r, c, v, to }] in reading order }, counted in entries. plain: the file is UTF-8 without the mark, so Excel for Windows reads every letter outside ASCII wrong.
export function ahead(table, taken = new Set(), comma = false, plain = false, one = false) {
  // release check 28: only plain spaces and tabs are cut from an entry here. A no-break space is a letter outside ASCII, and Excel shows Â in front of it
  // An entry made of nothing a person can see (a lone no-break space) is left out: the page has nothing of it to show, and the copy has an empty cell there
  // release check 33: an entry that starts with =, + or - and holds letters outside ASCII (="José", +José, -Müller) is read by Excel as a formula after the letters are garbled, and the page has no record of the result: no line for it (odd)
  const kinds = new Map(), bare = s => s.replace(/^[ \t]+|[ \t]+$/g, ''), odd = v => /[^\x00-\x7f]/.test(v) && !/^[ \t]*[=+-]/.test(v) && v.replace(/[\s\u00ad\u200b-\u200f\u2060\ufeff]+/g, '') !== ''; let harm = 0, form = 0;
  if (plain && table.headRow >= 0) (table.headCells || []).forEach((y, c) => { const v = String(y?.raw ?? y?.v ?? ''); if (!y || taken.has(`${table.headRow},${c}`) || !odd(v) || one && v.includes(',')) return; if (!kinds.has('letters')) kinds.set('letters', []); kinds.get('letters').push({ r: table.headRow, c, v: bare(v), to: west(bare(v)) }); harm++ });
  if (one && table.headRow >= 0) (table.headCells || []).forEach((y, c) => { const v = String(y?.raw ?? y?.v ?? ''); if (!y || !v.includes(',') || taken.has(`${table.headRow},${c}`)) return; kinds.set('cut', [...(kinds.get('cut') || []), { r: table.headRow, c, v: bare(v), to: v.split(',').length }]); harm++ });
  for (const x of table.rows) x.cells.forEach((y, c) => {
    if (!y || taken.has(`${x.r},${c}`)) return; const v = String(y.raw ?? y.v ?? ''), f = one && v.includes(',') ? ['cut', v.split(',').length] : plain && /[^\x00-\x7f]/.test(v) ? odd(v) ? ['letters', west(bare(v))] : null : fate(v, comma); if (!f) return;
    // three numbers with a short year, as 1-2-3 or 1/2/26, are a date only under a heading that names one. Under any other heading the entry is a code that Excel would turn into a date
    if (f[0] === 'day' && /^\d{1,2}[-/]\d{1,2}[-/]\d{1,2}$/.test(v.trim()) && !dated(table.head[c] || '')) f[0] = 'date';
    if (!kinds.has(f[0])) kinds.set(f[0], []); kinds.get(f[0]).push({ r: x.r, c, v: bare(v), to: f[1] }); if (AHEAD.harm.includes(f[0])) harm++; else form++;
  });
  return { harm, form, kinds };
}
