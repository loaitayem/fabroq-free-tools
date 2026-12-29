/* © 2026 FABROQ LLC */
(() => {
'use strict';
const {review,open,close,sample}=PDFCheck;
const {compare,headline,status,record}=PageReport;
const {readPage,flatten,picturePdf}=BarReader;
const $=id=>document.getElementById(id);
const out=$('out'), results=$('results'), paper=$('paper'), progress=$('progress');
const el=(tag,text,cls,...kids)=>{
  const e=document.createElement(tag);
  if (text) e.textContent=text;
  if (cls) e.className=cls;
  e.append(...kids);
  return e;
};
const svg=(tag,attrs,text)=>{
  const e=document.createElementNS('http://www.w3.org/2000/svg',tag);
  for (const [k,v] of Object.entries(attrs)) e.setAttribute(k,v);
  if (text) e.textContent=text;
  return e;
};
const canvas=(w,h)=>{const c=el('canvas'); c.width=w; c.height=h; return c;};
let original=null, current=null, turn=0, links=[];
const release=()=>{for(const link of links) URL.revokeObjectURL(link);links=[];};
const download=(blob,name)=>{
  const link=URL.createObjectURL(blob);
  links.push(link);
  const a=el('a','Save '+name);
  a.href=link;
  a.download=name;
  a.click();
  return a;
};

function lift(p) {
  const s = svg('svg', { viewBox: `0 0 ${p.W} ${p.H}`, role: 'img', 'aria-label': `Page ${p.n} with detected areas marked` }); s.append(svg('image', { href: p.look, width: p.W, height: p.H }));
  for (const f of p.bars) {
    const [x, y, X, Y] = f.box, w = X - x, h = Y - y, c = `rgb(${f.on.map(Math.round)})`; s.append(svg('rect', { x, y, width: w, height: h, fill: '#fff' }));
    if (f.crop) s.append(svg('image', { href: f.crop, x, y, width: w, height: h }));
    else { const [a, b] = f.line, n = Math.hypot(b[0] - a[0], b[1] - a[1]), turnBy = Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI; s.append(svg('text', { transform: `translate(${a[0]} ${a[1]}) rotate(${turnBy})`, 'font-size': f.size, textLength: Math.max(1, n - 2), lengthAdjust: 'spacingAndGlyphs' }, f.text)); }
    s.append(svg('rect', { x, y, width: w, height: h, fill: c, class: w < h ? 'ink side' : 'ink' }));
  }
  return s;
}
function findings(list) {
  const ul=el('ul');
  for (const item of list) {
    const li=el('li');
    if (item.page) li.append(el('span','Page '+item.page+' · '));
    if (item.crop) {
      const image=el('img');
      image.src=item.crop;
      image.alt='Detail from the PDF. Check for visible information.';
      li.append(image);
    } else li.append(el('bdi',item.text));
    ul.append(li);
  }
  return ul;
}

function showDetail(cell,p,label) {
  const d=p?.detail;
  if (!d || !(d.bars.length||d.quiet.length||d.panels.length||d.marks.length)) return;
  const box=el('details',null,'review');
  box.append(el('summary','See the words'+(label==='PDF'?'':' · '+label)));
  if (d.bars.length) {
    const row=el('div',null,'page'), side=el('div',null,null,el('h3','Under the bars'),findings(d.bars));
    if (d.look) {
      const view=el('div',null,'view up',lift({...d,n:p.n}));
      const toggle=el('button','Put the bars back','plain');
      toggle.onclick=()=>{toggle.textContent=view.classList.toggle('up')?'Put the bars back':'Lift the bars';};
      row.append(view);
      side.append(toggle);
    }
    row.append(side);
    box.append(row);
  }
  if (d.quiet.length) box.append(el('h3','Hidden or off the page'),findings(d.quiet));
  if (d.panels.length) box.append(el('h3','Parts of pictures behind shapes'),findings(d.panels.map(crop=>({crop}))));
  if (d.marks.length) box.append(el('h3','Marked for redaction'),el('p','Check whether the marks were applied in the PDF editor.'),findings(d.marks));
  cell.append(box);
}

// Every page as a small sheet, in the order of the file. What needs a look stands below, unread pages first.
const label=(p,change)=>!p?'No page':change&&change!=='No change'?change:p.state==='unread'?'Not read':p.count?p.count+(p.count===1?' word':' words'):'Nothing found';
const tone=(p,change)=>!p||p.state==='unread'?'unread':p.count?'exposed':change==='Fixed'?'fixed':'clear';
function sheets(r,a) {
  const rows=(a?compare(a,r).rows:r.pages.map(p=>({n:p.n,right:p}))), list=el('ol',null,'sheets'), looks=[];
  for(const {n,left,right,change} of rows) {
    const p=right||left, needs=tone(right,change)!=='clear'||!!left?.count||left?.state==='unread';
    const face=el('span',null,'face');
    if(p?.detail?.small&&right) { const i=el('img'); i.src=p.detail.small; i.alt=''; face.append(i); }
    const inside=[face,el('b',String(n)),el('span',label(right,change),'say')], item=el('li',null,tone(right,change));
    if(needs) { const link=el('a',null,null,...inside); link.href='#p'+n; link.setAttribute('aria-label','Page '+n+': '+label(right,change)); item.append(link); looks.push({n,left,right,change}); }
    else item.append(...inside);
    list.append(item);
  }
  return {list,looks:looks.sort((x,y)=>order(x)-order(y)||x.n-y.n)};
}
const order=x=>x.right?.state==='unread'?0:x.right?.count?1:x.left?.state==='unread'||!x.right?2:3;
function look({n,left,right,change},a,first) {
  const box=el('article',null,'look '+tone(right,change)); box.id='p'+n; box.tabIndex=-1;
  box.append(el('h3','Page '+n), el('p',(change&&change!=='No change'?change+'. ':'')+status(right)+(/[.]$/.test(status(right))?'':'.'),'verdict'));
  if(a&&left) box.append(el('p','In the original: '+status(left).replace(/^C/,'c')+(/[.]$/.test(status(left))?'':'.'),'hint'));
  if(a) showDetail(box,right,'Second file'); else showDetail(box,right,'PDF');
  if(a&&left?.count&&!right?.count) showDetail(box,left,'Original');
  const d=box.querySelector?.('details'); if(d&&first) d.open=true;
  return box;
}

function copyBox(r) {
  const button=el('button','Make a picture copy');
  const message=el('p');
  message.setAttribute('role','status');
  const box=el('section',null,'copy',el('h2','Save a copy without selectable text'),
    el('p','Each page becomes a picture with the bars in place. Search and text selection will no longer work. Anything visible can still be read, including words showing through a bar.'));
  if (r.pages.some(p=>p.state==='unread'))
    box.append(el('p','Parts the reader missed may be missing from the copy. Check it against the original page by page.','alert'));
  box.append(button,message);
  button.onclick=async()=>{
    const id=turn, pages=[];
    button.disabled=true;
    let made;
    try {
      for(let n=1;n<=r.doc.numPages;n++) {
        message.textContent='Making page '+n+' of '+r.doc.numPages;
        if (id!==turn) return;
        const page=await r.doc.getPage(n);
        try {
          const v=page.getViewport({scale:1});
          const data=await readPage(pdfjsLib,page,canvas,Math.max(1400,v.width*200/72));
          if(data.lost) throw Error('Missing picture');
          const blob=await new Promise(resolve=>flatten(data).toBlob(resolve,'image/jpeg',.88));
          const jpeg=new Uint8Array(await blob.arrayBuffer());
          pages.push({w:v.width,h:v.height,W:data.W,H:data.H,jpeg});
        } finally { page.cleanup(); }
      }
      if (id!==turn) return;
      message.textContent='Checking the picture copy…';
      const blob=picturePdf(pages);
      made=await open(new Uint8Array(await blob.arrayBuffer()),true);
      if (made.numPages!==pages.length) throw Error('Missing pages');
      for(let n=1;n<=made.numPages;n++){
        if (id!==turn) return;
        const page=await made.getPage(n);
        const data=await readPage(pdfjsLib,page,canvas,900);
        if (data.lost||data.images!==1||data.letters||data.pictures.length||
            (await page.getTextContent()).items.length) throw Error('Copy check failed');
        page.cleanup();
      }
      if(id!==turn) return;
      const a=download(blob,r.name.replace(/\.pdf$/i,'')+'-pictures.pdf');
      message.replaceChildren('The copy reopened with one picture per page and no text layer. Review the pictures before sending. ',a);
    } catch {
      message.textContent='The copy could not be verified. No copy was saved.';
    } finally {button.disabled=false;await close(made);}
  };
  return box;
}

function finding(r) {
  if(r.error) return r.error;
  const words=r.pages.reduce((s,p)=>s+p.count,0), unread=r.pages.filter(p=>p.state==='unread');
  const left=unread.length?(unread.length===1?'Page '+unread[0].n:unread.length+' pages')+' could not be read.':'';
  if(words) return words+(words===1?' exposed word is':' exposed words are')+' still in this file.'+(left?' '+left:'');
  return left||'No exposed words found.';
}

function show(r,a) {
  $('intro').hidden=true;
  out.hidden=results.hidden=$('actions').hidden=false;
  out.replaceChildren(el('p',(a?'Second file · ':'')+r.name+' · '+r.size.toLocaleString('en-US')+' bytes','file'),
    el('h1',finding(r)));
  results.replaceChildren();
  const unread=r.pages.filter(p=>p.state==='unread');
  const count=r.pages.reduce((s,p)=>s+p.count,0);
  if(!r.error) out.append(el('p',headline(r)+'.'+(count?' Anybody who gets the file can copy the exposed '+(count===1?'word':'words')+'.':''),'finding'));
  if(unread.length) {
    const p=unread[0];
    out.append(el('p','Page '+p.n+' · '+p.reason+(unread.length>1?' The report lists unread pages first.':'')+
      ' Check unread pages separately before sharing.','alert'));
  }
  if (r.error && !unread.length) out.append(el('p','Try another PDF. If the file is locked, use a copy you can open without a password.','alert'));
  if (!count && !r.error && !unread.length) out.append(el('p','Review pictures and visible details before sharing.','finding'));
  if(a) {
    out.append(el('p','Original · '+a.name+' · '+headline(a),'file'));
    if(a.history) out.append(el('p','Original · '+a.history,'alert'));
    if(a.hash && r.hash===a.hash) out.append(el('p','Both files have identical contents.','finding'));
  }
  if (r.history) out.append(el('p',r.history,'alert'));
  const canSave=!!r.hash && (!a||!!a.hash);
  $('save').hidden=$('print').hidden=!canSave;
  paper.textContent=canSave?record(r,a):'';
  if(!canSave && !r.error) out.append(el('p','This browser could not calculate the file’s SHA-256. A complete record is unavailable.','alert'));
  $('next-label').textContent=original?'Compare a corrected PDF':'Choose another PDF';
  if(r.pages.length) {
    const {list,looks}=sheets(r,a);
    results.append(list);
    if(a) results.append(el('p','Pages are compared by number. Fixed means that no hidden words were found on that page of the second file. Check that the right content is still there.','hint'));
    let shown=0;
    for(const x of looks) results.append(look(x,a,x.right?.count&&!shown++));
  }
  for (const f of [a,r]) if(f?.old?.length||f?.past?.length) {
    const d=el('details',null,'more',el('summary','Earlier versions · '+f.name));
    if(f.old?.length) d.append(findings(f.old.flatMap(o=>o.lost.map(text=>({page:o.page,text}))).slice(0,40)));
    if(f.past?.length) d.append(findings(f.past));
    d.append(el('p','Up to 40 passages and 12 pictures are shown. Earlier page numbers can differ.','hint'));
    results.append(d);
  }
  if(canSave) results.append(el('p','The record includes file names, sizes, dates, SHA-256 fingerprints and page results. It omits recovered words and pictures. Check file names for private details.','hint'));
  if(!r.error) results.append(copyBox(r));
  out.focus({preventScroll:true});
  out.scrollIntoView({block:'start'});
}

async function read(file) {
  const id=++turn;
  release();
  const active=()=>turn===id;
  if (current && current!==original) await close(current.doc);
  if(!active()) return;
  current=null;
  paper.textContent='';
  results.replaceChildren();
  out.replaceChildren();
  out.hidden=results.hidden=true;
  $('actions').hidden=false;
  $('save').hidden=$('print').hidden=true;
  $('next-label').textContent='Choose another PDF';
  progress.textContent='Opening '+file.name+'…';
  try {
    const r=await review(file,canvas,(n,total)=>{if(active())progress.textContent='Checking page '+n+' of '+total+'…';},active);
    if (!active()) {await close(r.doc);return;}
    const before=original;
    if (!original && !r.error && r.pages.length) original=r;
    current=r;
    progress.textContent='';
    show(r,before);
  } catch {
    if(active()) progress.textContent='The check could not finish. Choose another file or start over.';
  }
}
for (const input of [$('f'),$('next')]) input.onchange=e=>{
  const f=e.target.files[0];
  e.target.value='';
  if(f) return read(f);
};
$('try').onclick=()=>read(sample());
$('print').onclick=()=>window.print();
$('save').onclick=()=>download(new Blob([paper.textContent],{type:'text/plain;charset=utf-8'}),'redaction-review.txt');
$('reset').onclick=()=>{
  turn++;
  release();
  if(current!==original) close(current?.doc);
  close(original?.doc);
  original=current=null;
  progress.textContent=paper.textContent='';
  results.replaceChildren();out.replaceChildren();
  out.hidden=results.hidden=$('actions').hidden=true;
  $('intro').hidden=false;
  $('f').focus();
};
addEventListener('dragover',e=>{e.preventDefault();document.body.classList.add('over');});
addEventListener('dragleave',e=>{if(!e.relatedTarget)document.body.classList.remove('over');});
addEventListener('drop',e=>{
  e.preventDefault();
  document.body.classList.remove('over');
  const f=e.dataTransfer?.files[0];
  if(f) return read(f);
});
})();
