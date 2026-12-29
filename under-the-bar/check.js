/* © 2026 FABROQ LLC */
(() => {
  'use strict';
  const node=typeof module!=='undefined';
  if (node) {
    require('./pdf/local.js');
    require('./bars.js');
  }
  const report=node?require('./report.js'):globalThis.PageReport;
  const {offlinePDF:assets,pdfjsLib:pdf,BarReader:reader}=globalThis;
  const decode=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
  const sample=()=>new File([decode(assets.sample)],'letter-to-the-housing-office.pdf',{type:'application/pdf'});
  const worker=node?import('data:text/javascript;base64,'+Buffer.from(assets.worker).toString('base64')):null;
  if (!node) pdf.GlobalWorkerOptions.workerSrc=URL.createObjectURL(new Blob([assets.worker],{type:'text/javascript'}));
  class LocalData {
    async fetch({kind,filename}) {
      if (kind!=='cMapUrl'||!Object.hasOwn(assets.maps,filename)) throw Error('Resource unavailable');
      return decode(assets.maps[filename]);
    }
  }
  async function open(data,strict=false) {
    await worker;
    const task=pdf.getDocument({data,stopAtErrors:strict,verbosity:0,
      useSystemFonts:true,disableFontFace:false,disableWorkerRendering:true,
      useWasm:false,useWorkerFetch:false,BinaryDataFactory:LocalData});
    try { return await task.promise; }
    catch(e) { await task.destroy().catch(()=>{}); throw e; }
  }
  async function close(doc) { await doc?.loadingTask.destroy().catch(()=>{}); }

  // A corrected page may consist of just a filled rectangle. A complex
  // outline without text could be an entire outlined document.
  function rectangle(args) {
    const [op,paths]=args, p=paths?.[0];
    return op===pdf.OPS.fill && paths.length===1 && p?.length===13 &&
      p[0]===0 && p[3]===1 && p[6]===1 && p[9]===1 && p[12]===4 &&
      ((p[1]===p[4] && p[5]===p[8] && p[7]===p[10] && p[11]===p[2]) ||
       (p[2]===p[5] && p[4]===p[7] && p[8]===p[11] && p[10]===p[1]));
  }

  function preview(r, canvas, show) {
    const crop=(from,b)=>{
      const w=Math.max(1,Math.min(r.W,Math.round(b[2]-b[0])));
      const h=Math.max(1,Math.min(r.H,Math.round(b[3]-b[1])));
      const c=canvas(w,h);
      c.getContext('2d').drawImage(from,b[0],b[1],w,h,0,0,w,h);
      return c.toDataURL('image/png');
    };
    const bars=r.finds.filter(f=>f.why==='bar'), panels=[];
    for (const p of r.pictures) {
      const b=p.box;
      if (!p.sure) panels.push(crop(p.from||r.alone.canvas,b));
      else if (!bars.some(f=>f.box[0]<b[2]&&f.box[2]>b[0]&&f.box[1]<b[3]&&f.box[3]>b[1]))
        bars.push({box:b,on:[p.on,p.on,p.on],crop:crop(p.from||r.alone.canvas,b)});
    }
    bars.sort((a,b)=>a.box[1]-b.box[1]||a.box[0]-b.box[0]);
    const small=canvas(200,Math.max(1,Math.round(200*r.H/r.W)));
    small.getContext('2d').drawImage(r.full.canvas,0,0,small.width,small.height);
    return {W:r.W,H:r.H,small:small.toDataURL('image/jpeg',0.72),bars,panels,blocks:r.blocks.length,
      quiet:r.finds.filter(f=>f.why!=='bar'),
      marks:r.marks.map(m=>m.text?m:{crop:crop(r.full.canvas,m.box)}),
      look:show&&bars.length?r.full.canvas.toDataURL('image/jpeg',0.85):null};
  }

  async function review(file,canvas,progress,active=()=>true) {
    let strict,bytes,doc,shown=0,xfa=false;
    const load=async data=>{
      bytes=data.slice();
      doc=await open(data);
      try {
        strict=await open(bytes.slice(),true);
        xfa=(await strict.getMetadata()).info.IsXFAPresent;
      } catch { /* A failed strict check is recorded for each page. */ }
      return doc;
    };
    async function inspect(page,n,notes) {
      let incomplete=!strict||strict.numPages!==doc.numPages, badFont=false, strictPage, ops, text='';
      try {
        strictPage=await strict.getPage(n);
        ops=await strictPage.getOperatorList();
        badFont=ops.argsArray.some(a=>a?.[0]==='g_font_error');
        text=(await strictPage.getTextContent()).items.map(i=>i.str||'').join('');
        badFont ||= /[\u0000-\u0008\ufffd\ue000-\uf8ff]/u.test(text);
      } catch(e) {
        if (/font|glyph/i.test(e?.message)) badFont=true;
        else incomplete=true;
      } finally { strictPage?.cleanup(); }
      const missingNote=page._pageInfo.annotationCount!==notes.length;
      const flags={incomplete,badFont,missingNote,form:xfa};
      const list=await page.getOperatorList();
      if (ops && (ops.fnArray.length!==list.fnArray.length ||
            ops.fnArray.some((op,i)=>op!==list.fnArray[i]))) flags.incomplete=true;
      if (!list.fnArray.length && !notes.length && !text.trim())
        return {...flags,letters:0,finds:[],marks:[],pictures:[]};
      let r;
      try { r=await reader.readPage(pdf,page,canvas); }
      catch(e) {
        if (/font|glyph/i.test(e?.message)) flags.badFont=true;
        return {...flags,incomplete:true,letters:0,finds:[],marks:[],pictures:[]};
      }
      const hasText=list.fnArray.includes(pdf.OPS.showText);
      if ((hasText||text.trim())&&!r.letters) flags.badFont=true;
      flags.shapesOnly=!r.letters&&!r.images&&list.fnArray.some((op,i)=>
        op===pdf.OPS.constructPath && !rectangle(list.argsArray[i]));
      const detail=preview(r,canvas,shown<12);
      if (detail.look) shown++;
      return {...r,...flags,detail};
    }
    try {
      const r=await report.scan(file,{open:load,inspect,progress,active});
      if (doc && active() && reader.olderEnds(bytes).length) {
        r.history='The file may contain earlier versions. Review them separately.';
        try {
          r.old=await reader.olderWords(open,bytes,doc);
          const past=await reader.olderPictures(pdf,open,bytes,doc,canvas,r.old.pairs);
          r.past=past.found.slice(0,12).map(f=>{
            const [x,y,X,Y]=f.box, c=canvas(X-x,Y-y);
            c.getContext('2d').drawImage(f.from,-x,-y);
            return {page:f.page,crop:c.toDataURL()};
          });
          if (r.old.length||past.found.length)
            r.history='An earlier version still contains text or pictures. Review it before sharing.';
        } catch { r.history='The reader could not check all earlier versions.'; }
      }
      return r;
    } catch(e) { await close(doc); throw e; }
    finally { await close(strict); }
  }
  const api={review,sample,open,close};
  if(node) module.exports=api;
  else globalThis.PDFCheck=api;
})();
