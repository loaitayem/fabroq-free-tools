import {openBook} from './engine/book.js';
import {checkTotals} from './engine/totals.js';
import {checkBook, right, iso} from './engine/dates.js';
import {checkLookups} from './engine/lookup.js';

const number = new Intl.NumberFormat('en-US',{maximumFractionDigits:8});
const fractional = new Intl.NumberFormat('en-US',{minimumFractionDigits:2,maximumFractionDigits:8});
const num = value => (Number.isInteger(value)?number:fractional).format(value);
const count = (n,word) => n+' '+word+(n===1?'':'s');

function total(f) {
  const detail=[], steps=[];
  const amt = n => f.percent ? num(100*n)+'%' : num(n);
  const cells = items => items.map(x=>x.cell+' ('+amt(x.value)+')').join(', ');
  const text = [...f.asText,...f.beside.filter(x=>x.text!==null)];
  const now = f.shown ?? f.now;
  const hiddenOnly = !f.kinds.length && f.unseen.length;
  const visible = f.now===null ? null : f.fn==='AVERAGE'
    ? (f.count>f.unseen.length ? (f.now*f.count-f.unseenSum)/(f.count-f.unseen.length) : null)
    : f.now-f.unseenSum;
  const next = hiddenOnly ? visible : f.would;
  const diff = now===null || next===null ? 0 : next-now;
  let title = 'Check the values in '+f.range;
  if (diff) {
    title = f.part ? 'Check the '+f.fn+' part of this formula'
      : hiddenOnly ? 'Hidden rows change the result by '+amt(Math.abs(diff))
      : 'Could be '+amt(Math.abs(diff))+(diff>0?' too low':' too high');
    detail.push((f.part?'This part of the formula gives ':f.shown===null?'The range gives ':'The file shows ')+
      amt(now)+'. '+(hiddenOnly?'Visible rows alone give ':'The proposed changes give ')+amt(next)+'.');
    if (f.part) steps.push('Check the final amount in Excel. These figures cover only part of the formula.');
  }
  if (f.typed) {
    detail.push('This total may have been typed or pasted. The amounts in '+f.range+' add up to '+amt(f.would)+'.');
    steps.push('Check that the rows belong together before replacing the number with a formula.');
  } else {
    detail.push('Formula  '+(f.part||f.formula));
  }
  if (f.beside.length) {
    detail.push('Outside the range '+f.range+' — '+cells(f.beside)+'.');
    if (text.length && f.fn==='SUM' && f.now!==null) {
      detail.push('Extending the range alone gives '+amt(f.now+f.beside.reduce((n,x)=>n+(x.text===null?x.value:0),0))+'.');
    }
    steps.push('Extend the range if those amounts belong here.');
  }
  if (text.length) {
    detail.push(f.fn+' skips numbers stored as text — '+cells(text)+'.');
    steps.push('If the text amounts belong in this total, convert them to numbers.');
  }
  if (f.twice.length) {
    detail.push('These subtotals count the same amounts twice — '+cells(f.twice)+'.');
    steps.push('Sum just the item rows or just the subtotals.');
  }
  if (f.unseen.length) {
    detail.push('The formula includes hidden cells — '+cells(f.unseen)+'.');
    steps.push('Unhide the rows and decide whether to include them.');
  }
  if (f.kinds.includes('old')) {
    detail.push('The stored result differs from the calculation of '+amt(f.now)+'.');
    steps.push('Recalculate in Excel and check again.');
  }
  if (f.unclear.length) {
    detail.push(...f.unclear.map(x=>x.cell+' could mean '+x.either.map(amt).join(' or ')+'.'));
    steps.push('Check the decimal separator. The estimate leaves these cells out.');
  }
  if (f.errors.length || f.words.length) {
    detail.push(...[...f.errors,...f.words].map(x=>x.cell+' contains “'+x.text+'”.'));
    steps.push('Review these entries before relying on the result.');
  }
  return {kind:'totals',sheet:f.sheet,cell:f.cell,title,detail,action:steps.join(' '),code:f.fixed};
}

function dateRun(j) {
  const detail=[];
  const ambiguous=j.kind==='ask' && j.about==='text';
  const swap=j.kind==='swapped' || (j.kind==='ask' && !ambiguous);
  const interpretation=right(j,ambiguous?'dm':swap?'swap':'keep');
  const rows=interpretation.map(x=>({
    cell:j.cell(x.r), before:x.was===null?x.raw:iso(x.was), possible:iso(x.v),
    swapped:x.was!==null && x.was!==x.v
  }));
  const changes=rows.filter(x=>x.swapped);
  const cell=changes[0]?.cell || j.cell(j.T[0]?.r ?? j.D[0].r);
  let title='Dates stored as text';
  let action='Confirm the date order in the original file before converting the text.';
  if (ambiguous) {
    title='The date order is ambiguous';
    detail.push('Both day first and month first fit. The examples below assume day first.');
  } else if (j.kind==='both') {
    title='Two date orders in one column';
    detail.push('“'+j.dm[0].raw+'” needs the day first. “'+j.md[0].raw+'” needs the month first.');
    action='Check each source separately before converting these dates.';
  } else if (changes.length) {
    title='Day and month may be reversed';
    detail.push(count(changes.length,'date')+' could change. '+(j.T.length?
      'Some dates became numbers and others stayed as text.':'Swapping day and month makes the dates fit the sequence better.'));
    action='Compare these possibilities with the source before changing anything.';
  } else if (j.kind==='mixed') title='A mix of dates and text';
  detail.unshift(j.range+' has '+count(j.T.length+j.D.length,'date')+', including '+j.T.length+' stored as text.');
  if (j.order && j.kind!=='both') {
    const clue=j.T.find(i=>i.text.dm===null||i.text.md===null);
    if (clue) detail.push('“'+clue.raw+'” puts the '+(j.order==='dm'?'day':'month')+' first.');
  }
  for (const row of rows) if (row.before!==row.possible) detail.push(row.cell+'   '+row.before+'  →  '+row.possible);
  return {kind:'dates',sheet:j.sheet,cell,title,detail,action,rows};
}

const advice = {
  type:['The entries use different types of data','Check whether both entries should be numbers or text. Keep any leading zeros in account codes.'],
  space:['The spacing differs','Replace unusual spaces with regular ones, then trim extra spaces.'],
  hidden:['An invisible character breaks the match','Remove the extra character from the affected entry.'],
  look:['Different characters look alike','Check the original code and retype the character that differs.'],
  zeros:['Leading zeros differ','Check whether the zeros belong in the code. Keep both codes as text if they do.'],
  outside:['The match is outside the range','Check whether the match belongs in the range. Use $ to keep the range fixed when copying.'],
  near:['A similar entry may be a typo','Verify the code against the source. Do not assume the two entries are the same.'],
  absent:['No matching entry','Check the source list for a missing item or a typing error.'],
  date:['The dates are stored differently','Check the date order and use the same date type on both sides.'],
  time:['The time of day differs','Check whether both entries should include the time.'],
  round:['The numbers differ by a small amount','Check the precision of both numbers.'],
  written:['The same number is written differently','Check the number format and data type on both sides.'],
  column:['The match is in another row or column','Check where the formula searches.'],
  tilde:['A tilde changes the search','Use two tildes to match a literal tilde.'],
  blank:['The search value is blank','Check the input cell.'],
  below:['The value is below the first entry','Check the lower limit in the table.'],
  unsorted:['The list may be out of order','Try an exact match if you need a specific entry.'],
  wild:['A wildcard picked another entry','Check whether * or ? should be literal.'],
  nearest:['An approximate match missed an exact one','Use an exact match if you need this entry.'],
  guess:['The formula used an approximate match','Check which entry the formula picked. Use an exact match for a specific code.'],
  duplicate:['Matching entries give different answers','Check which entry should supply the answer.']
};
function describe(v) {
  if (!v) return '';
  if (v.k!=='s') return v.text;
  const special = [...new Set([...v.text].filter(c=>/[^ -~]/.test(c)))];
  const codes = special.map(c=>'U+'+c.codePointAt(0).toString(16).toUpperCase().padStart(4,'0'));
  return '“'+v.text.replaceAll('\n','↵')+'” (text'+(codes.length?', '+codes.join(', '):'')+')';
}
function lookup(g,x,reason) {
  const [title,action]=advice[reason];
  const origin=x.from ? ' from '+x.from.sheet+'!'+x.from.cell : '';
  const detail=[g.fn+' searches '+x.listSheet+' for '+describe(x.key)+origin+'.'];
  const other=x.right||x.x;
  if (other) detail.push('Compare '+x.listSheet+'!'+other.cell+' — '+describe(other)+'.');
  if (x.now && x.should && x.now.k==='n' && x.should.k==='n' && x.now.v!==x.should.v) {
    detail.push('The two results differ by '+num(Math.abs(x.now.v-x.should.v))+'.');
  }
  if (x.now) detail.push('The formula returned '+describe(x.now)+'.'+(x.should?' The other entry gives '+describe(x.should)+'.':''));
  if (x.times) {
    const amount=v=>v.k==='n'?num(v.v):describe(v);
    detail.push(x.times+' matches, including '+x.cells.join(', ')+', give results such as '+amount(x.takes)+' and '+amount(x.other)+'.');
  }
  if (x.silent) detail.push('The formula hides the missing match.');
  if (reason==='outside' && g.slid) detail.push('The search range may have moved when the formula was copied.');
  if (reason==='space' && [x.key,other].some(v=>v?.text.includes('\u00a0'))) detail.push('U+00A0 is a nonbreaking space. TRIM alone leaves it in place.');
  const suggestion = ['near','absent','duplicate','blank','zeros','below','wild'].includes(reason)?null:g.fix||g.exact;
  if (suggestion) detail.push('Try this in '+suggestion.cell+' first. Check the result before filling down.');
  return {kind:'lookups',sheet:g.sheet,cell:x.formula,reason,title,detail,action,code:suggestion?.formula};
}

const kinds=['totals','dates','lookups'];
export function inspect(bytes, enabled=kinds) {
  const {book}=openBook(bytes);
  if (!book) throw Error('Workbook unavailable');
  return inspectBook(book,enabled);
}

export function inspectBook(book, enabled=kinds) {
  const missing=[];
  const run=enabled.filter(kind=>{
    if(book.old===null && (kind==='dates'||kind==='lookups')){
      missing.push((kind==='dates'?'Dates':'Lookups')+' were not checked because Excel did not report the date system.');
      return false;
    }
    if(kind==='lookups'&&book.unknownArray){
      missing.push(book.unknownArray==='unavailable'?
        'Lookups were not checked because this version of Excel cannot identify array formulas.':
        'Lookups were not checked because Excel did not identify the full range of an array formula.');
      return false;
    }
    return true;
  });
  const t=run.includes('totals')?checkTotals(book):{findings:[],notes:[],skipped:[],conditional:[],boundaries:[]};
  const d=run.includes('dates')?checkBook(book):{found:[]};
  const l=run.includes('lookups')?checkLookups(book):{groups:[],skip:{},total:0,noResult:0,idle:0};
  const findings=[...t.findings,...t.notes].map(total).concat(d.found.map(dateRun));
  for (const b of t.boundaries) findings.push({
    kind:'totals',sheet:b.sheet,cell:b.cell,
    title:b.repeated?'SUM counts '+(b.overlap||b.ref)+' twice':'SUM skips '+b.ref+' between two ranges',
    detail:[b.ref+' ('+num(b.value)+') '+b.label,'Formula  ='+b.formula],
    action:b.repeated?(b.overlap?'If these lines belong only once, remove the overlap.':'If this line belongs only once, remove the overlap.'):'Check whether this line belongs in the total.'
  });
  for (const g of l.groups.flatMap(group=>[group,...group.also])) {
    for (const x of g.wrong) findings.push(lookup(g,x,x.kind));
    for (const r of g.reasons) for (const x of r.items) findings.push(lookup(g,x,r.why[0]));
    for (const x of g.twice) findings.push(lookup(g,x,'duplicate'));
  }
  const skipped=missing;
  const off=kinds.filter(k=>!enabled.includes(k));
  if (book.omitted.length) skipped.push('Skipped non-worksheet tabs including '+book.omitted.join(', ')+'.');
  if (t.conditional.length) skipped.push('This check skips SUMIF and SUMIFS. Review the conditions and amounts at '+[...new Set(t.conditional)].join(', ')+'.');
  if (t.skipped.length) skipped.push('Could not verify totals at '+t.skipped.join(', ')+'.');
  if (t.noResult) skipped.push(count(t.noResult,'total')+' without a stored result. Compare the calculation in Excel.');
  if (l.noResult) skipped.push('Skipped '+count(l.noResult,'lookup')+' without a stored answer.');
  const reasons={key:'search value',range:'range',mode:'match mode',index:'return column or row',other:'external or unsupported reference',old:'unknown function',deep:'complex formula',many:'array formula',unsure:'result differs from Excel'};
  let checked=l.total-l.noResult-l.idle;
  for (const [why,cells] of Object.entries(l.skip)) if(cells.length) {
    checked-=cells.length;
    skipped.push('Skipped '+count(cells.length,'lookup')+' at '+[...new Set(cells)].join(', ')+' ('+reasons[why]+').');
  }
  const partial=skipped.length>0;
  if(off.length) skipped.unshift('Skipped '+off.join(' and ')+ ' for this scan.');
  if(l.idle) skipped.push('The checker did not use '+count(l.idle,'lookup')+' to calculate the result.');
  if(enabled.includes('totals') && book.sheets.some(s=>s.filtered)) skipped.push('Filters are present. For SUBTOTAL with 1 or 9, check which rows you hid by hand. Excel includes those rows.');
  const counts={totals:t.totals,dates:d.dates,lookups:checked};
  const coverage=[count(book.sheets.length-book.omitted.length,'worksheet'),...run.map(k=>count(counts[k],k.slice(0,-1)))].join(' · ');
  return {findings,coverage,skipped,partial};
}
