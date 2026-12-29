// Read-only Office.js adapter. See LIVE.md for the host contract and limits.
import {key,numberStyle,at} from './engine/book.js';
import {ReadError} from './office.js';

export class Changed extends Error {}
const sizeError=()=>new ReadError('This workbook is too large to check here. Try a smaller copy.');
const incomplete=()=>new ReadError('Excel did not return all the worksheet data. The workbook was not checked.');
const geometry='rowIndex,columnIndex,rowCount,columnCount';
const area=b=>b.n*b.m;
function bounds(x){
  const {rowIndex:r,columnIndex:c,rowCount:n,columnCount:m}=x;
  if(![r,c,n,m].every(Number.isInteger)||r<0||c<0||n<1||m<1||r+n>1048576||c+m>16384)throw incomplete();
  return {r,c,n,m};
}
const range=(ws,b)=>ws.getRangeByIndexes(b.r,b.c,b.n,b.m);
function split(b){
  if(b.n>=b.m){
    const n=b.n>>1;
    return [{...b,n},{...b,r:b.r+n,n:b.n-n}];
  }
  const m=b.m>>1;
  return [{...b,m},{...b,c:b.c+m,m:b.m-m}];
}
async function eachPage(collection,select,sync,visit,limit=16384){
  const count=collection.getCount();
  for(let skip=0;;skip+=64){
    collection.load({select,top:64,skip});
    await sync();
    const items=collection.items;
    if(skip+items.length>limit||items.length>64)throw sizeError();
    if(!Number.isSafeInteger(count.value)||count.value<0)throw incomplete();
    if(count.value>limit)throw sizeError();
    if(items.length!==Math.min(64,count.value-skip))throw incomplete();
    for(const x of items)await visit(x);
    if(skip+items.length===count.value)return;
  }
}
async function names(collection,scope,book,sync){
  await eachPage(collection,'name,formula',sync,x=>{
    if(typeof x.formula!=='string'||!x.name)throw incomplete();
    if((book.metadataSize+=x.formula.length+x.name.length)>4000000)throw sizeError();
    const name=scope===''?x.name:x.name.slice(x.name.lastIndexOf('!')+1);
    book.names.set(scope+'|'+name.toLowerCase(),x.formula.replace(/^\s*=/,'').trim());
    if(book.names.size>4096)throw sizeError();
  },4096);
}
async function catalog(ctx,sync){
  const wb=ctx.workbook;
  const book={sheets:[],byName:new Map(),tables:new Map(),names:new Map(),omitted:[],old:null,metadataSize:0};
  await eachPage(wb.worksheets,'name,visibility',sync,ws=>{
    if(!ws.name||book.byName.has(ws.name.toLowerCase()))throw new Changed();
    if(!['Visible','Hidden','VeryHidden'].includes(ws.visibility))throw incomplete();
    const s={name:ws.name,no:book.sheets.length,hiddenSheet:ws.visibility!=='Visible',
      hidden:new Set(),hiddenColumns:new Set(),cells:new Map(),maxR:-1,maxC:-1};
    book.sheets.push(s);
    book.byName.set(ws.name.toLowerCase(),s);
  },256);
  if(!book.sheets.length)throw incomplete();
  await names(wb.names,'',book,sync);
  for(const s of book.sheets){
    const ws=wb.worksheets.getItem(s.name);
    const used=ws.getUsedRangeOrNullObject(true);
    used.load(geometry);
    const filter=ws.autoFilter;
    filter.load('isDataFiltered');
    await sync();
    s.used=used.isNullObject?null:bounds(used);
    s.filtered=filter.isDataFiltered;
    if(typeof s.filtered!=='boolean')throw incomplete();
    await names(ws.names,s.no,book,sync);
    await eachPage(ws.tables,'name,showHeaders,showTotals',sync,async table=>{
      const all=table.getRange();
      all.load(geometry);
      const filter=table.autoFilter;
      filter.load('isDataFiltered');
      await sync();
      if(typeof filter.isDataFiltered!=='boolean')throw incomplete();
      s.filtered ||= filter.isDataFiltered;
      const b=bounds(all),head=+table.showHeaders,foot=+table.showTotals,cols=[];
      await eachPage(table.columns,'name',sync,col=>{
        if((book.metadataSize+=col.name.length)>4000000)throw sizeError();
        cols.push(col.name.toLowerCase());
      });
      if(cols.length!==b.m||!table.name||![0,1].includes(head)||![0,1].includes(foot))throw incomplete();
      book.tables.set(table.name.toLowerCase(),{s,head,foot,r1:b.r+head,r2:b.r+b.n-foot-1,c1:b.c,cols});
      if(book.tables.size>1024)throw sizeError();
    },1024);
  }
  return book;
}

// Split only a mixed group. A single-column or single-row strip is sufficient.
async function visibility(ws,s,sync){
  const {r,c,n,m}=s.used;
  const pending=[[r,n,true],[c,m,false]];
  while(pending.length){
    const batch=pending.splice(0,128).map(([i,len,row])=>{
      const x=row?ws.getRangeByIndexes(i,c,len,1):ws.getRangeByIndexes(r,i,1,len);
      const field=row?'rowHidden':'columnHidden';
      x.load(field);
      return {x,field,i,len,row};
    });
    await sync();
    for(const {x,field,i,len,row} of batch){
      const state=x[field];
      if(state===false)continue;
      if(state===true){
        const set=row?s.hidden:s.hiddenColumns;
        if(set.size+len>250000)throw sizeError();
        for(let j=i;j<i+len;j++)set.add(j);
      }else if(state===null&&len>1){
        const half=len>>1;
        pending.push([i,half,row],[i+half,len-half,row]);
      }else throw incomplete();
    }
  }
}

// Clip large rectangles before loading matrices. Discard holes between islands of data.
async function tiles(ws,b,sync,out){
  if(area(b)<=2048){out.push(b);return;}
  const pending=split(b);
  while(pending.length){
    const probes=[];
    while(pending.length&&probes.length<64){
      const box=pending.pop();
      if(area(box)>5000000){pending.push(...split(box));continue;}
      const used=range(ws,box).getUsedRangeOrNullObject(true);
      used.load(geometry);
      probes.push({box,used});
    }
    await sync();
    for(const {box,used} of probes){
      if(used.isNullObject)continue;
      const trim=bounds(used);
      if(trim.r<box.r||trim.c<box.c||trim.r+trim.n>box.r+box.n||trim.c+trim.m>box.c+box.m)throw incomplete();
      if(area(trim)<=2048)out.push(trim);
      else pending.push(...split(trim));
      if(out.length>4096)throw sizeError();
    }
  }
}
function matrix(x,b){
  if(!Array.isArray(x)||x.length!==b.n||x.some(row=>!Array.isArray(row)||row.length!==b.m))throw incomplete();
  return x;
}
function visit(b,fn){
  for(let r=b.r;r<b.r+b.n;r++)for(let c=b.c;c<b.c+b.m;c++)fn(r,c);
}
const kinds={Empty:'n',String:'s',Double:'n',Integer:'n',Boolean:'b',Error:'e'};
async function readTile(ws,b,s,state,sync,functions){
  const part=range(ws,b);
  part.load('valueTypes');
  // SpecialCells on one cell can search the whole sheet. Include one neighbour.
  const probe=area(b)>1?part:ws.getRangeByIndexes(b.r,Math.min(b.c,16382),1,2);
  const special=probe.getSpecialCellsOrNullObject('Formulas');
  special.load('areaCount');
  await sync();
  const types=matrix(part.valueTypes,b);
  const formulas=new Set();
  if(!special.isNullObject){
    const areas=special.areas;
    areas.load(geometry);
    await sync();
    if(areas.items.length!==special.areaCount)throw incomplete();
    for(const a of areas.items){
      const box=bounds(a);
      if(area(box)>2048)throw incomplete();
      visit(box,(r,c)=>formulas.add(key(r,c)));
    }
  }
  // Text constants appear twice. For many strings, ask for lengths first,
  // so short labels don't cost the same number of syncs as 32K strings.
  const strings=[],lengths=new Map();
  visit(b,(r,c)=>{if(types[r-b.r][c-b.c]==='String')strings.push({r,c});});
  if(strings.length>10&&typeof functions?.len==='function'){
    for(let i=0;i<strings.length;i+=128){
      const group=strings.slice(i,i+128).map(({r,c})=>{
        const len=functions.len(ws.getRangeByIndexes(r,c,1,1));
        len.load('value,error');
        return {id:key(r,c),len};
      });
      await sync();
      for(const {id,len} of group){
        if(!len.error&&Number.isInteger(len.value)&&len.value>=0)lengths.set(id,len.value);
      }
    }
  }
  const parts=[];
  function budget(box){
    let bytes=0;
    visit(box,(r,c)=>{
      const type=types[r-b.r][c-b.c],formula=formulas.has(key(r,c));
      if(!Object.hasOwn(kinds,type))throw new ReadError(s.name+'!'+at(r,c)+' has an unsupported data type. The workbook was not checked.');
      // Up to two UTF-16 units per LEN character and six bytes per
      // JSON-escaped unit. Leave room for formats, types and framing.
      const len=lengths.get(key(r,c));
      const text=len===undefined?197000:Math.min(197000,len*12);
      bytes+=2000+(type==='String'?text+(formula?50000:text):formula?50000:0);
    });
    if(bytes>4000000)split(box).forEach(budget);
    else parts.push(box);
  }
  budget(b);
  for(const box of parts){
    const data=range(ws,box);
    data.load('values,formulas,numberFormat,valueTypes');
    await sync();
    const [values,fx,formats,actual]=[data.values,data.formulas,data.numberFormat,data.valueTypes].map(x=>matrix(x,box));
    visit(box,(r,c)=>{
      const i=r-box.r,j=c-box.c,type=actual[i][j],id=key(r,c);
      if(type!==types[r-b.r][c-b.c])throw new Changed();
      const raw=fx[i][j],formula=formulas.has(id);
      if(formula && (typeof raw!=='string'||!raw.startsWith('=')||raw.length<2))throw incomplete();
      if(!formula&&raw!==values[i][j])throw new Changed();
      if(type==='Empty'&&values[i][j]!==''&&values[i][j]!==null)throw incomplete();
      if(type==='Empty'&&!formula)return;
      const f=formula?raw.slice(1).trim():null,format=formats[i][j],k=kinds[type];
      let v=values[i][j];
      if(type==='Empty')v=null;
      else if(k==='b'&&typeof v==='boolean')v=v?'1':'0';
      else if(k==='n'?!Number.isFinite(v):typeof v!=='string'||k==='b')throw incomplete();
      if(typeof format!=='string'||formula&&!f)throw incomplete();
      if(++state.cells>250000||(state.chars+=(f?.length||0)+format.length+(typeof v==='string'?v.length:0))>16000000)throw sizeError();
      const dateStyle=numberStyle(format);
      s.cells.set(id,{r,c,k,v,f,fmt:dateStyle.format,dateStyle,numberFormat:format,valueType:type});
      s.maxR=Math.max(s.maxR,r);
      s.maxC=Math.max(s.maxC,c);
    });
  }
}

async function arrays(ws,s,book,sync,supported){
  const candidates=[...s.cells.values()].filter(x=>x.f&&/\b(?:[VHX]LOOKUP|X?MATCH)\s*\(/i.test(x.f));
  if(!candidates.length||book.unknownArray)return;
  if(!supported){
    book.unknownArray='unavailable';
    return;
  }
  for(let i=0;i<candidates.length;i+=128){
    const group=candidates.slice(i,i+128).map(({r,c})=>{
      const x=ws.getRangeByIndexes(r,c,1,1);
      x.load('savedAsArray,hasSpill');
      return x;
    });
    await sync();
    if(group.some(x=>x.savedAsArray!==false||x.hasSpill!==false)){book.unknownArray='range';return;}
  }
}

// Worksheet change events are asynchronous. Check a second observation against
// the candidate, and discard each verification tile as soon as it matches.
function catalogData(b){
  return JSON.stringify([b.old,[...b.names],b.sheets.map(s=>[s.name,s.hiddenSheet,s.filtered,s.used]),
    [...b.tables].map(([name,{s,...t}])=>[name,s.no,t])]);
}
function sameSet(a,b){
  return a.size===b.size && [...a].every(i=>b.has(i));
}
export async function readLive(excel,stale=()=>false,hasArrays=true){
  const book=await snapshot(excel,stale,hasArrays);
  await snapshot(excel,stale,hasArrays,book);
  return book;
}

async function snapshot(excel,stale,hasArrays,previous){
  let batches=0;
  const state={cells:0,chars:0};
  // Each bounded run releases its proxies on return, including failed reads.
  const run=fn=>excel.run(async ctx=>{
    const sync=async()=>{
      if(stale())throw new Changed();
      if(++batches>4096)throw sizeError();
      await ctx.sync();
      if(stale())throw new Changed();
    };
    return fn(ctx,sync);
  });
  try{
    const book=await run(catalog);
    // Ask Excel for its own serial. Do not infer the epoch from a cell's display.
    try{
      book.old=await run(async(ctx,sync)=>{
        const functions=ctx.workbook.functions;
        if(typeof functions?.date!=='function')return null;
        const result=functions.date(1970,1,1);
        result.load('value,error');
        await sync();
        return result.error?null:result.value===24107?true:result.value===25569?false:null;
      });
    }catch(e){
      if(!['NotImplemented','ApiNotFound','UnsupportedOperation'].includes(e.code))throw e;
    }
    if(previous&&catalogData(book)!==catalogData(previous))throw new Changed();
    for(const s of book.sheets){
      if(!s.used)continue;
      const prior=previous?.sheets[s.no],parts=[];
      let checked=0;
      await run(async(ctx,sync)=>{
        const ws=ctx.workbook.worksheets.getItem(s.name);
        await visibility(ws,s,sync);
        await tiles(ws,s.used,sync,parts);
      });
      if(prior&&(!sameSet(s.hidden,prior.hidden)||!sameSet(s.hiddenColumns,prior.hiddenColumns)))throw new Changed();
      for(const b of parts){
        const tile={cells:new Map(),name:s.name,maxR:-1,maxC:-1};
        await run(async(ctx,sync)=>{
          const ws=ctx.workbook.worksheets.getItem(s.name);
          await readTile(ws,b,tile,state,sync,ctx.workbook.functions);
          await arrays(ws,tile,book,sync,hasArrays);
        });
        for(const [id,x] of tile.cells){
          if(prior){
            const y=prior.cells.get(id);
            if(!y||x.v!==y.v||x.f!==y.f||x.valueType!==y.valueType||x.numberFormat!==y.numberFormat)throw new Changed();
            checked++;
          }else s.cells.set(id,x);
        }
        s.maxR=Math.max(s.maxR,tile.maxR);
        s.maxC=Math.max(s.maxC,tile.maxC);
      }
      if(prior&&checked!==prior.cells.size)throw new Changed();
      if(!prior)s.cells=new Map([...s.cells].sort(([a],[b])=>a-b));
    }
    if(previous&&book.unknownArray!==previous.unknownArray)throw new Changed();
    return book;
  }catch(e){
    if(stale()||e.code==='ItemNotFound')throw new Changed();
    if(/PayloadSizeLimitExceeded|MemoryLimitReached/.test(e.code))throw sizeError();
    if(e instanceof Changed||e instanceof ReadError)throw e;
    throw incomplete();
  }
}
