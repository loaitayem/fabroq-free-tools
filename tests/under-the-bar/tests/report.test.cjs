const test = require('node:test');
const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
const fs = require('node:fs');
const {scan, compare, record, headline, classify, ordered} = require('../tool/report.js');

const clean = {letters: 7, images:0, lost:0, finds:[], marks:[], pictures:[], blocks:[]};
const exposed = {...clean,finds:[{why:'bar',text:'Cedar Finch'}]};
const picture = {...clean,letters:0,images:1};
const page = (v, notes=[]) => ({v, getAnnotations:async()=>notes, cleanup(){}});
const bytes = new TextEncoder().encode('%PDF-1.7\n');
const file = (data=bytes,name='request.pdf') => new File([data],name);
const mock = (pages, f=file()) => scan(f, {
  open:async()=>({numPages:pages.length,getPage:async n=>pages[n-1]}),
  inspect:async p=>{if (p.v instanceof Error) throw p.v;return p.v}
});
test('E01 two words under one bar count as two',async()=>{
  const r=await mock([page(exposed)]);
  assert.equal(r.pages[0].state,'exposed');
  assert.equal(r.pages[0].count,2);
});
test('E02 report page 7 first even if the other 11 pass',async()=>{
  const pages=Array.from({length:12},()=>page(clean));pages[6]=page(picture);
  const r=await mock(pages);
  assert.equal(headline(r),'11 of 12 pages checked, page 7 could not be read');
  assert.equal(ordered(r)[0].n,7);
  assert.match(r.pages[6].reason,/picture/i);
  assert.equal(r.pages[5].state,'clear');
});
test('E03 password required without a reliable page count',async()=>{
  const r=await scan(file(),{open:async()=>{throw Object.assign(Error(),{name:'PasswordException'})}});
  assert.match(headline(r),/locked/i);assert.equal(r.pages.length,0);
  assert.match(record(r),/locked/i);
});
test('E04 a failed stream never swallows the next page or leaks errors',async()=>{
  const r=await mock([page(Error('Cedar Finch')),page(clean)]);
  assert.deepEqual(r.pages.map(p=>p.state),['unread','clear']);
  assert.doesNotMatch(record(r),/Cedar/);
});
test('E05 an annotation can cover text. A note adds an unchecked layer',()=>{
  const notes=[{subtype:'Square',hasAppearance:true}];
  assert.equal(classify(1,exposed,notes).count,2);
  assert.equal(classify(1,clean,[{subtype:'Text'}]).state,'unread');
});
test('E06 preserve a hidden form answer and flag incomplete form coverage',()=>{
  const p=classify(1,{...clean,finds:[{why:'bar',text:'Grace',ink:'field'}]},[{subtype:'Widget'}]);
  assert.equal(p.count,1);assert.match(p.reason,/form/i);assert.equal(p.state,'unread');
});
test('E07 zero bytes',async()=>assert.match(headline(await mock([],file(''))),/empty/i));
test('E08 200 page numbers exactly once',async()=>{
  const r=await mock(Array.from({length:200},()=>page(clean)));
  assert.deepEqual(r.pages.map(p=>p.n),Array.from({length:200},(_,i)=>i+1));
  assert.match(record(r),/Page 200\b/);
});
test('E09 extension alone cannot make a PDF',async()=>assert.match(headline(await mock([],file('plain text'))),/not a PDF/i));
test('E10 same bytes, different names',async()=>{
  const a=await mock([page(exposed)]),b=await mock([page(exposed)],file(bytes,'copy.pdf'));
  const diff=compare(a,b);assert.equal(diff.same,true);
  assert.match(diff.rows[0].change,/^Original: (\d+ exposed words?)\. Second file: \1\.$/);assert.match(record(b,a),/Both files have identical contents/);
});
test('E11 missing, added, unread, fixed and new pages',async()=>{
  const a=await mock([exposed,exposed,clean,exposed,exposed].map(v=>page(v)));
  const b=await mock([clean,exposed,exposed,picture].map(v=>page(v)),file('%PDF-1.7\n%second'));
  const diff=compare(a,b);
  const W=/\d+ exposed words?/.exec(diff.rows[0].change)[0], N='None found';
  assert.deepEqual(diff.rows.map(x=>x.change),[[W,N],[W,W],[N,W],[W,'Check incomplete'],[W,'No page at this number']].map(([x,y])=>`Original: ${x}. Second file: ${y}.`));
  assert.equal(compare(b,a).rows[4].change,`Original: No page at this number. Second file: ${W}.`);
  assert.match(record(b,a),/We compare page numbers\. If pages moved/);
});
test('E12 save only metadata, fixed phrases, counts and page numbers',async()=>{
  const a=await mock([page(exposed),page(picture)]),s=record(a);
  assert.ok(s.includes(createHash('sha256').update(bytes).digest('hex')));
  assert.match(s,/request\.pdf/);assert.match(s,/9 bytes/);assert.match(s,/\d{4}-\d\d-\d\d/);
  assert.match(s,/2 exposed words/i);assert.match(s,/picture/i);assert.doesNotMatch(s,/Cedar|Finch|\bsafe\b/i);
});
test('E13 uncertainty takes priority over a positive match',()=>{
  const p=classify(2,{...exposed,lost:1},[]);
  assert.equal(p.state,'unread');assert.equal(p.count,2);
  assert.equal(classify(2,{...clean,badFont:true},[]).state,'unread');
});
test('E14 no network access or sensitive print surface',()=>{
  const html=fs.readFileSync('tool/index.html','utf8');
  assert.match(html,/connect-src 'none'/);
  // Only the preview card for links names the page's own address. A browser loads nothing from it.
  assert.doesNotMatch(html.replace(/<!-- share -->[^]*?<!-- \/share -->/,''),/every bar|https?:\/\//i);
  assert.doesNotMatch(fs.readFileSync('tool/app.js','utf8'),/fetch\(|XMLHttpRequest|innerHTML|localStorage/);
  assert.match(fs.readFileSync('tool/style.css','utf8'),/@media print/);
});
