/* © 2026 FABROQ LLC */
(() => {
  'use strict';
  const stream = 'The reader could not decode part of the page.';
  const font = 'The reader could not make out the letters in a font.';
  const form = 'The reader cannot check the whole form.';
  const note = 'The reader cannot check a note or another layer on this page.';
  const plural = (n, word) => n + ' ' + word + (n === 1 ? '' : 's');
  const wordCount = text => (text || '').split(/\s+/u).filter(w => /[\p{L}\p{N}]/u.test(w)).length;

  // A locked PDF may still declare a simple, uncompressed page tree.
  // Only report a declared count if the leaf count and references agree.
  // Never try to open the locked content or infer a count from file size.
  function declaredCount(data) {
    if (data.length>16*1024*1024) return 0;
    const s=new TextDecoder('latin1').decode(data).replace(/\bstream[\r\n][\s\S]*?\bendstream\b/g,'');
    const trees=s.split(/\/Type\s*\/Pages\b/);
    if (trees.length!==2 || /\/Prev\b|\/ObjStm\b/.test(s)) return 0;
    const tree=s.slice(trees[0].lastIndexOf('<<'),s.indexOf('>>',trees[0].length));
    const count=Number(tree.match(/\/Count\s+(\d+)\b/)?.[1]);
    const kids=tree.match(/\/Kids\s*\[([^\]]*)\]/)?.[1]?.match(/\d+\s+\d+\s+R\b/g);
    return count>0 && count<=10000 && kids?.length===count && new Set(kids).size===count &&
      s.match(/\/Type\s*\/Page\b/g)?.length===count ? count : 0;
  }

  // An incomplete check may still have evidence. Never discard either fact.
  function classify(n, result, annotations) {
    const r = result;
    const count = [...r.finds, ...r.marks].reduce((k,f) => k + wordCount(f.text), 0);
    const reasons = new Set();
    if (r.badFont) reasons.add(font);
    if (r.lost || r.incomplete) reasons.add(stream);
    if (r.form || annotations.some(a => a.subtype === 'Widget')) reasons.add(form);
    if (r.missingNote || annotations.some(a => a.subtype !== 'Widget' &&
        !(a.subtype === 'Square' && a.hasAppearance && !a.contentsObj?.str && count))) reasons.add(note);
    if (!r.letters && r.images) reasons.add('Only a picture was found. The reader cannot read words in pictures.');
    if (r.pictures.length || r.marks.some(m => !m.text) || r.shapesOnly)
      reasons.add('The reader cannot tell whether the drawing or picture contains words.');
    if (r.marks.length) reasons.add('A redaction mark still needs review.');
    const reason = [...reasons].join(' ');
    return {n, state: reason ? 'unread' : count ? 'exposed' : 'clear', count, reason};
  }

  function headline(r) {
    if (r.error) return r.error;
    const unread = r.pages.filter(p=>p.state==='unread'), total = r.pages.length;
    const coverage = (total-unread.length)+' of '+plural(total,'page')+' checked';
    if (!unread.length) return coverage;
    const which = unread.length === 1 ? 'page '+unread[0].n : plural(unread.length,'page');
    return coverage+(unread.some(p=>p.count) ? '. We couldn’t check all of '+which : ', '+which+' could not be read');
  }

  function status(p) {
    if (!p) return 'No page';
    if (p.state === 'clear') return 'Checked and nothing found';
    const words = plural(p.count,'exposed word');
    if (p.state === 'exposed') return words;
    return 'Could not be read. '+p.reason+(p.count ? ' Also found '+words+'.' : '');
  }

  // One page of one file in a few words. Both facts stay when words were found and the check is incomplete.
  const brief = p => !p ? 'No page at this number' : p.state==='unread'
    ? (p.count ? plural(p.count,'exposed word')+'. Check incomplete' : 'Check incomplete')
    : p.count ? plural(p.count,'exposed word') : 'None found';
  const rank = p => ({unread:0,exposed:1,clear:2})[p?.state] ?? 3;
  const ordered = r => [...r.pages].sort((a,b)=>rank(a)-rank(b)||a.n-b.n);
  function compare(a,b) {
    const same = !!a.hash && a.hash === b.hash;
    const rows = Array.from({length:Math.max(a.pages.length,b.pages.length)},(_,i)=>{
      const left=a.pages[i],right=b.pages[i];
      // What each file showed at this number. No verdict: pages can move between two files.
      return {n:i+1,left,right,change:'Original: '+brief(left)+'. Second file: '+brief(right)+'.'};
    });
    return {same,rows};
  }

  const PAIRS = 'We compare page numbers. If pages moved, the two results may describe different pages.';

  // Both print and save use this projection. No page previews, free-text
  // exceptions, annotation contents or word lists are serialized.
  function record(r, original) {
    const section = f => [
      'File    '+f.name, 'Size    '+f.size+' bytes', 'SHA-256 '+f.hash, 'Date    '+f.date,
      headline(f), ...f.pages.map(p=>'Page '+p.n+'    '+status(p)),
      ...(f.history ? [f.history] : [])
    ];
    const lines = ['PDF redaction review','',
      'This checks for hidden text. Review visible details and pictures separately.',''];
    if (original) lines.push('Original',...section(original),'','Second file');
    lines.push(...section(r));
    if (original && r.error && !r.pages.length) lines.push('', 'We couldn’t compare the pages. The second file’s page count is unknown.');
    else if (original) {
      const {rows,same}=compare(original,r);
      lines.push('', 'Comparison by page number', same ? 'Both files have identical contents.' : PAIRS,
        ...rows.map(x=>'Page '+x.n+'    '+x.change));
    }
    return lines.join('\n')+'\n';
  }

  async function scan(file, {open,inspect,progress=()=>{},active=()=>true}) {
    const report = {pages:[],name:file.name.replace(/[\u0000-\u001f\u007f\u2028-\u2029\u202a-\u202e\u2066-\u2069]/g,' '),
      size:file.size,date:new Date().toISOString()};
    const stop = error => Object.assign(report,{error});
    let data;
    try { data = new Uint8Array(await file.arrayBuffer()); }
    catch { return stop('The file could not be opened. Choose it again.'); }
    if (!data.length) return stop('This file is empty. No pages were checked.');
    if (!String.fromCharCode(...data.subarray(0,1024)).includes('%PDF-'))
      return stop('This is not a PDF. No pages were checked.');
    try {
      const digest = new Uint8Array(await crypto.subtle.digest('SHA-256',data));
      report.hash = Array.from(digest,x=>x.toString(16).padStart(2,'0')).join('');
    } catch { report.hash = null; }
    let doc;
    if (!active()) return report;
    try { doc = report.doc = await open(data.slice()); }
    catch (e) {
      if (e?.name!=='PasswordException') return stop('The reader could not open this PDF. No pages were checked.');
      const total=declaredCount(data);
      if (!total) return stop('This PDF is locked. No pages were checked. The page count is unavailable.');
      report.pages=Array.from({length:total},(_,i)=>({
        n:i+1,state:'unread',reason:'This PDF is locked.',count:0
      }));
      return stop('This PDF is locked. 0 of '+plural(total,'listed page')+' checked.');
    }
    if (!doc.numPages) return stop('This PDF has no pages to check.');
    for (let n=1; n<=doc.numPages && active(); n++) {
      progress(n,doc.numPages);
      let page, row;
      try {
        page=await doc.getPage(n);
        let notes=[];
        let missingNote=false;
        try { notes=await page.getAnnotations(); }
        catch { missingNote=true; }
        const result=await inspect(page,n,notes);
        row=classify(n,{...result,missingNote:missingNote||result.missingNote},notes);
        row.detail=result.detail;
      } catch (e) {
        row={n,state:'unread',count:0,reason:/font|glyph/i.test(e?.message) ? font : stream};
      } finally { page?.cleanup(); }
      report.pages.push(row);
    }
    return report;
  }

  const api={scan,classify,headline,status,brief,ordered,compare,record,PAIRS};
  if (typeof module!=='undefined') module.exports=api;
  else globalThis.PageReport=api;
})();
