// The PDFs are generated here, without using the product's PDF writer.
const test=require('node:test'), assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {canvas}=require('./canvas.cjs');
const {review, sample, open, close}=require('../tool/check.js');
const {headline,record}=require('../tool/report.js');

const {pdf,text,bar}=require('./fixture.cjs');
const run=async (f,t)=>{
  const r=await review(f,canvas);
  t.after(()=>close(r.doc));
  return r;
};
test('PDF page 7 has a filter the reader normally ignores',async t=>{
  const pages=Array.from({length:12},()=>({draw:''}));
  pages[6]={draw:'xx',filter:'/Filter /UnknownDecode'};
  const r=await run(pdf(pages),t);
  assert.equal(headline(r),'11 of 12 pages checked, page 7 could not be read');
});
test('PDF text, black rectangle, plain words and unreadable streams',async t=>{
  const r=await run(pdf([{draw:text+' '+bar},{},{draw:'abc',filter:'/Filter /FlateDecode'},{draw:'q 100 0 0 80 0 0 cm /I Do Q'},{draw:text.replace('/F','/Missing')}]),t);
  assert.deepEqual(r.pages.map(p=>p.state),['exposed','clear','unread','unread','unread']);
  assert.equal(r.pages[0].count,2);assert.match(r.pages[3].reason,/picture/i);
  assert.match(r.pages[4].reason,/font/i);
});
test('PDF annotation appearances, note and form value',async t=>{
  const square='/Subtype /Square /AP << /N 5 0 R >>';
  const r=await run(pdf([{notes:[square]},{notes:['/Subtype /Text /Contents (check)']},
    {draw:bar,notes:['/Subtype /Widget /FT /Tx /T (City) /V (Elm) /AP << /N 5 0 R >>']}]),t);
  assert.equal(r.pages[0].count,2);
  assert.match(r.pages[1].reason,/note/i);
  assert.equal(r.pages[2].state,'unread');assert.match(r.pages[2].reason,/form/i);
  assert.equal(r.pages[2].count,1);
  assert.doesNotMatch(record(r),/Elm|Cedar/);
});
test('PDF 200 small blank pages, no truncation',async t=>{
  const r=await run(pdf(Array(200).fill({draw:''})),t);
  assert.equal(r.pages.length,200);assert.equal(headline(r),'200 of 200 pages checked');
});
test('Original sample survives packing and reports four bars',async t=>{
  assert.deepEqual(Buffer.from(await sample().arrayBuffer()),readFileSync('tool/sample.pdf'));
  const r=await run(sample(),t);
  assert.equal(r.pages[0].state,'exposed');assert.equal(r.pages[0].detail.blocks,4);assert.equal(r.pages[0].detail.bars.length,3);assert.equal(r.pages[0].count,7);
  for(const b of r.pages[0].detail.bars) assert.ok(!record(r).includes(b.text));
});

test('Locked two-page envelope with a plain page tree',async t=>{
  // Empty placeholder fields only. No password or private document.
  const src=await pdf([{},{}]).text();
  const locked=src.replace('/Root 1 0 R','/Root 1 0 R /Encrypt << /Filter /Standard /V 1 /R 2 /P -4 /O () /U () >>');
  const r=await run(new File([locked],'locked.pdf'),t);
  assert.match(headline(r),/locked/i);
  assert.deepEqual(r.pages.map(p=>p.state),['unread','unread']);
  assert.match(record(r),/Page 2 +Could not be read.*locked/i);
});
test('Removed text with the rectangle left in place',async t=>{
  const r=await run(pdf([{draw:bar}]),t);
  assert.equal(r.pages[0].state,'clear');
});
test('An unreadable second stream cannot hide behind a readable first one',async t=>{
  const src=await pdf([{draw:text+' '+bar}]).text();
  const content=src.slice(0,src.indexOf('xref\n')).replace('/Contents 6 0 R','/Contents [6 0 R 8 0 R]');
  const body=content+'8 0 obj\n<< /Filter /FlateDecode /Length 3 >>\nstream\nabc\nendstream\nendobj\n';
  const s=body+'xref\n0 9\n0000000000 65535 f \n'+Array.from({length:8},(_,i)=>String(body.indexOf((i+1)+' 0 obj')).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Root 1 0 R /Size 9 >>\nstartxref\n'+body.length+'\n%%EOF\n';
  const r=await run(new File([s],'partial.pdf'),t);
  assert.equal(r.pages[0].state,'unread');
  assert.equal(r.pages[0].count,2);
});
test('A square with no appearance stream and a pending redaction',async t=>{
  const r=await run(pdf([{notes:['/Subtype /Square /IC [0 0 0] /C [0 0 0]']},
    {notes:['/Subtype /Redact']}, {draw:'0 1 m 3 5 l 90 8 l f'}]),t);
  assert.equal(r.pages[0].count,2);
  assert.equal(r.pages[1].count,2);
  assert.match(r.pages[1].reason,/redaction mark/);
  assert.equal(r.pages[2].state,'unread');
  assert.doesNotMatch(record(r),/Cedar|Finch/);
});
test('The handoff pair reproduces the three changes and unread page 7',async t=>{
  const load=name=>run(new File([readFileSync('tests/files/'+name+'.pdf')],name+'.pdf'),t);
  const a=await load('first'),b=await load('corrected');
  assert.equal(headline(a),'12 of 12 pages checked');
  assert.equal(headline(b),'11 of 12 pages checked, page 7 could not be read');
  const changes=require('../tool/report.js').compare(a,b).rows.map(row=>row.change);
  assert.deepEqual(changes.slice(0,3),['Original: 2 exposed words. Second file: None found.','Original: 2 exposed words. Second file: 2 exposed words.','Original: None found. Second file: 2 exposed words.']);
  assert.equal(changes[6],'Original: None found. Second file: Check incomplete.');
  assert.doesNotMatch(record(b,a),/Cedar|Finch/);
});
test('two pages that only changed places are not called repaired',async()=>{
  const x={draw:text+' '+bar}, y={draw:text.replace('Cedar Finch','Oak Road')};
  const a=await review(pdf([x,y]),canvas), b=await review(pdf([y,x]),canvas);
  const {compare,record}=require('../tool/report.js'), saved=record(b,a);
  assert.deepEqual(compare(a,b).rows.map(p=>[p.left.count,p.right.count]),[[2,0],[0,2]]);
  assert.doesNotMatch(saved,/\b(Fixed|New)\b|Cedar|Finch|Oak Road/);assert.match(saved,/If pages moved/);
  await close(a.doc);await close(b.doc);
});
