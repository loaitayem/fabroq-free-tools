import {readFile,ReadError,listen,selectCell} from './office.js';
import {inspect,inspectBook} from './check.js';
import {readLive,Changed} from './live.js';
import {freeView,omission} from './free.js';

const labels={totals:'Total',dates:'Date',lookups:'Lookup'};
export async function start(document,office,excel) {
  const get=id=>document.getElementById(id);
  const scan=get('scan'), status=get('status'), out=get('results'), notice=get('notice');
  const boxes=Object.keys(labels).map(kind=>[kind,get(kind)]);
  const make=(tag,text,cls='')=>{
    const node=document.createElement(tag);
    node.textContent=text;
    node.className=cls;
    return node;
  };
  const choices=()=>boxes.filter(([,box])=>box.checked).map(([kind])=>kind);
  let report=null, epoch=0, busy=false, ready=false, live=false;
  scan.disabled=true;
  function clear() {
    epoch++;
    report=null;
    out.replaceChildren();
    notice.textContent='';
  }
  function changed() {
    if (!busy && !report) return;
    clear();
    status.textContent='The workbook changed or recalculated. Check it again for fresh results.';
  }
  function card(f) {
    const atScan=epoch;
    const item=make('li','','finding '+f.kind);
    const go=make('button',f.sheet+'!'+f.cell,'cell');
    go.type='button';
    go.title='Select this cell in Excel';
    go.onclick=async()=>{
      if (epoch!==atScan || !report) return;
      notice.textContent='';
      try { await selectCell(excel,f.sheet,f.cell); }
      catch {
        if (epoch===atScan) notice.textContent='Excel could not select '+go.textContent+'. Check whether the sheet is hidden or has a new name.';
      }
    };
    const top=make('div','','top');
    top.append(make('span',labels[f.kind],'kind'),go);
    item.append(top,make('h2',f.title));
    for(const line of f.detail)item.append(make('p',live?line.replace(/^The file shows /,'Excel shows '):line));
    if(f.code)item.append(make('code',f.code));
    item.append(make('p',f.action,'action'));
    return item;
  }
  function show() {
    if (!report) return;
    out.replaceChildren();
    notice.textContent='';
    const enabled=choices();
    const items=freeView(report.findings).items;
    const visible=items.filter(x=>enabled.includes(x.kind));
    const n=report.findings.length;
    status.textContent=(report.partial?'Partial check. ':'')+(n?n+(n===1?' finding':' findings')+' · '+visible.length+' shown':
      report.partial?'Review the items below.':'0 findings in the checks that ran');
    out.append(make('p',report.coverage,'coverage'));
    for(const note of report.skipped) {
      const text=omission(note,live);
      out.append(make('p',text,'skip'));
    }
    if (enabled.some(k=>!report.enabled.includes(k))) out.append(make('p','Check again to include the newly selected checks.','hint'));
    if (n) {
      out.append(make('p',enabled.length?(visible.length?'Free view shows the first finding of each selected kind. Select an address to go there.':'Your selection hides all findings from this scan.'):'Select a kind above to see its first finding.','hint'));
      const list=make('ol','');
      for(const f of visible) list.append(card(f));
      out.append(list);
    }
  }
  for(const [,box] of boxes) {
    box.checked=true;
    box.onchange=()=>{
      scan.disabled=!ready||busy||!choices().length;
      show();
    };
  }
  try {
    const info=await office.onReady();
    if (info.host!==office.HostType.Excel) return;
    // Some hosts populate Excel only when Office is ready.
    excel ??= globalThis.Excel;
    live=await listen(office,excel,changed);
  } catch {
    status.textContent='Could not connect to Excel or track changes. Close the pane and open it again.';
    return;
  }
  ready=true;
  scan.disabled=!choices().length;
  status.textContent=live?'Ready to check the open workbook, including unsaved changes.':
    'This version of Excel gives the add-in a file copy. Recalculate and save your .xlsx file first (up to 16 MB).';
  scan.onclick=async()=>{
    const enabled=choices();
    if (busy || !enabled.length) return;
    clear();
    let id=epoch;
    busy=scan.disabled=true;
    status.textContent='Reading the workbook…';
    try {
      for(let attempt=0;attempt<2;attempt++){
        id=epoch;
        try {
          const data=live?await readLive(excel,()=>epoch!==id,office.context.requirements.isSetSupported('ExcelApi','1.12')):
            await readFile(office);
          if(epoch!==id)throw new Changed();
          const {findings,coverage,skipped,partial}=live?inspectBook(data,enabled):inspect(data,enabled);
          report={findings,when:Date.now(),coverage,skipped,partial,enabled};
          show();
          return;
        }catch(error){
          if(epoch===id && !(error instanceof Changed))throw error;
          clear();
          status.textContent=attempt?'The workbook changed again. Check it when editing stops.':
            'The workbook changed. Reading it again…';
        }
      }
    } catch (error) {
      if (epoch!==id) return;
      clear();
      status.textContent='Could not check this workbook. '+(error instanceof ReadError ? error.message : live ?
        'Excel could not read all the worksheets. Try again.' :
        'Excel returned an incomplete or unsupported file. Try a regular .xlsx copy without macros.');
    } finally {
      busy=false;
      scan.disabled=!choices().length;
    }
  };
}
