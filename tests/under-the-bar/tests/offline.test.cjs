const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const {resolveObjectURL}=require('node:buffer');

test('Classic scripts boot in HTML order without a module loader or fetch',async()=>{
  const html=fs.readFileSync('tool/index.html','utf8');
  const elements=Object.fromEntries([...html.matchAll(/\bid="([^"]+)"/g)].map(([,id])=>[id,{}]));
  const env=vm.createContext({
    DOMException,DOMMatrix:class{},navigator:{userAgent:'',language:'en-US',platform:'Linux'},
    URL,Blob,AbortController,atob,File,setTimeout,TextDecoder,TextEncoder,structuredClone,
    URLSearchParams,crypto,Response,Request,ReadableStream,Headers,AbortSignal,
    document:{getElementById:id=>elements[id]},addEventListener(){}
  });
  const scripts=[...html.matchAll(/<script defer src="([^"]+)"/g)].map(([,src])=>src);
  for(const file of scripts)vm.runInContext(fs.readFileSync('tool/'+file,'utf8'),env,{filename:file});
  assert.equal(typeof elements.try.onclick,'function');
  assert.equal(typeof elements.f.onchange,'function');
  assert.equal(typeof elements.next.onchange,'function');
  const url=env.pdfjsLib.GlobalWorkerOptions.workerSrc;
  assert.match(url,/^blob:/);
  const worker=await resolveObjectURL(url).text();
  assert.ok(worker.includes('WorkerMessageHandler'));
  assert.doesNotMatch(worker,/\bimport\(/);
  assert.deepEqual(Buffer.from(await env.PDFCheck.sample().arrayBuffer()),fs.readFileSync('tool/sample.pdf'));
  URL.revokeObjectURL(url);
});
