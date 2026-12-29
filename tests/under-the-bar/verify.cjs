// Run directly with node verify.cjs. Exercise the deployed handlers with a
// small in-memory DOM. No outside library, server, system print or file writes.
const fs=require('node:fs');
const vm=require('node:vm');
const assert=require('node:assert/strict');
const {canvas}=require('./tests/canvas.cjs');
const {pdf,text,bar}=require('./tests/fixture.cjs');
const PDFCheck=require('./tool/check.js');
const PageReport=require('./tool/report.js');
const {resolveObjectURL}=require('node:buffer');
const {createHash}=require('node:crypto');

function jpeg(){
  // A synthetic single gray block for the canvas encoder boundary.
  const code=[1,...Array(16).fill(0)];
  return Uint8Array.from([255,216,255,219,0,67,0,...Array(64).fill(1),
    255,192,0,11,8,0,8,0,8,1,1,17,0,
    255,196,0,38,0,...code,16,...code,255,218,0,8,1,1,0,0,63,0,63,255,217]);
}

async function verify(){
  const html=fs.readFileSync('tool/index.html','utf8');
  const listeners={},downloads=[];
  let printed;
  class Element {
    constructor(tag){this.tag=tag;this.children=[];this.classList={add(){},remove(){},toggle(){return false;}}}
    append(...nodes){this.children.push(...nodes)}
    replaceChildren(...nodes){this.children=nodes}
    get textContent(){return this.children.map(n=>n.textContent??n).join(' ')}
    set textContent(s){this.replaceChildren(s)}
    focus(){} scrollIntoView(){} setAttribute(k,v){this[k]=v}
    getContext(){return (this.c??=canvas(this.width,this.height)).getContext()}
    toDataURL(){return this.c.toDataURL()}
    toBlob(cb){cb(new Blob([jpeg()],{type:'image/jpeg'}))}
    click(){if(this.tag==='a')downloads.push(resolveObjectURL(this.href));else return this.onclick()}
    *descendants(){for(const child of this.children)if(child instanceof Element){yield child;yield*child.descendants()}}
  }
  const ids=Object.fromEntries([...html.matchAll(/<(\w+)[^>]*?\sid="([^"]+)"/g)].map(([,tag,id])=>[id,new Element(tag)]));
  const document={getElementById:id=>ids[id],body:new Element('body'),createElement:t=>new Element(t),createElementNS:(_,t)=>new Element(t)};
  vm.runInNewContext(fs.readFileSync('tool/app.js','utf8'),{document,PDFCheck,PageReport,BarReader,pdfjsLib,URL,Blob,
    addEventListener:(name,f)=>listeners[name]=f,window:{print(){printed=ids.paper.textContent}}});
  const choose=async(input,f)=>{input.files=[f];await input.onchange({target:input});assert.equal(input.value,'')};
  const drop=f=>listeners.drop({dataTransfer:{files:[f]},preventDefault(){}});
  const findButton=label=>[...ids.results.descendants()].find(e=>e.tag==='button'&&e.textContent===label);
  await ids.try.click();
  assert.match(ids.out.textContent,/7 exposed words/);
  assert.match(ids.results.textContent,/Nora Winslade/);
  assert.equal(ids.results.hidden,false);
  findButton('Put the bars back').click();
  assert.ok(findButton('Lift the bars'));
  ids.print.click();ids.save.click();
  assert.equal(await downloads.pop().text(),printed);
  assert.match(printed,/ad9921b4cfa8d08cfe1980401966fbc2abfb2635c264bb906df16b2359634a1b/);
  assert.doesNotMatch(printed,/Nora|Viktor|Harbour|Winslade/);
  await findButton('Make a picture copy').click();
  assert.match(ids.results.textContent,/no text layer/);
  const copy=downloads.pop();
  assert.doesNotMatch(await copy.text(),/Winslade|Harbour|Viktor|\/Font\b/);
  await choose(ids.next,new File([copy],'copy.pdf'));
  assert.match(ids.out.textContent,/0 of 1 page checked/);
  assert.match(ids.results.textContent,/Second file: Could not be read/);
  assert.doesNotMatch(ids.paper.textContent,/Fixed|\bNew\b/);
  ids.reset.click();
  assert.equal(ids.paper.textContent,'');
  assert.equal(ids.results.textContent,'');
  const a=pdf([{draw:text+' '+bar},{},{draw:text+' '+bar}]);
  await choose(ids.f,a);await choose(ids.next,a);
  assert.match(ids.out.textContent,/identical contents/);
  const b=pdf([{}, {draw:text+' '+bar}, {draw:text+' '+bar}, {draw:'bad',filter:'/Filter /BadDecode'}]);
  await drop(b);
  assert.match(ids.out.textContent,/3 of 4 pages checked, page 4 could not be read/);
  const items=[...ids.results.descendants()].filter(e=>e.tag==='li'&&e.children[0]?.children?.length>=3||e.tag==='li'&&e.children.length>=3), parts=li=>(li.children.length>=3?li:li.children[0]).children;
  assert.deepEqual(items.map(li=>[...parts(li)].slice(-2).map(x=>x.textContent)),[['None found','Original: 2 exposed words'],['2 exposed words','Original: none found'],['2 exposed words','Original: 2 exposed words'],['Check incomplete','Original: no page at this number']]);
  const looks=[...ids.results.descendants()].filter(e=>e.tag==='article');
  assert.deepEqual(looks.map(x=>x.children[0].textContent),['Page 4','Page 2','Page 3','Page 1']);
  ids.print.click();ids.save.click();
  assert.equal(printed,await downloads.pop().text());
  assert.doesNotMatch(printed,/Cedar|Finch/);
  for(const f of [a,b])assert.ok(printed.includes(createHash('sha256').update(new Uint8Array(await f.arrayBuffer())).digest('hex')));
  ids.reset.click();
  await choose(ids.f, pdf([{draw:text+' '+bar}, {}]));
  await choose(ids.next, new File(['%PDF-1.7\n%%EOF'], 'broken.pdf'));
  ids.print.click();
  ids.save.click();
  assert.equal(printed, await downloads.pop().text());
  assert.match(printed, /page count is unknown/);
  assert.doesNotMatch(printed, /No page at this number|Comparison by page number/);
  ids.reset.click();
  // A late completion must not overwrite a later choice.
  let resume;
  const pending=drop({name:'late.pdf',size:3,arrayBuffer:()=>new Promise(r=>{resume=r})});
  await drop(new File(['bad'],'bad.pdf'));resume(await a.arrayBuffer());await pending;
  assert.match(ids.out.textContent,/not a PDF/);
  assert.equal(ids.paper.textContent,'');
  ids.reset.click();
}
module.exports=verify;
if(require.main===module)verify().then(()=>console.log('PASS · sample, reveal, print/save, copy, recheck, compare, reset, late file')).catch(e=>{console.error(e);process.exitCode=1});
