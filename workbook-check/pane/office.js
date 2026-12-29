const sliceSize = 64 * 1024;
const limit = 16 * 1024 * 1024;
export class ReadError extends Error {}
const call = (office, start, message) => new Promise((resolve, reject) => {
  const fail = () => reject(new ReadError(message));
  try {
    start(result => result?.status === office.AsyncResultStatus.Succeeded ? resolve(result.value) : fail());
  } catch { fail(); }
});

export async function readFile(office) {
  const {document, requirements} = office.context;
  if (!['File','CompressedFile'].every(name => requirements.isSetSupported(name,'1.1'))) {
    throw new ReadError('This version of Excel cannot share a workbook file. Try desktop Excel.');
  }
  const file = await call(office, done => document.getFileAsync(office.FileType.Compressed, {sliceSize}, done),
    'Excel could not share the workbook file. Try opening an .xlsx copy in desktop Excel.');
  let failure;
  try {
    const {size, sliceCount} = file;
    if (!Number.isSafeInteger(size) || size < 1 || size > limit ||
        !Number.isSafeInteger(sliceCount) || sliceCount < Math.ceil(size/sliceSize) ||
        sliceCount > Math.min(4096,size)) {
      throw new ReadError('Excel reported an invalid file size or too many parts. Try an .xlsx file up to 16 MB.');
    }
    const bytes = new Uint8Array(size);
    let offset = 0;
    for (let i=0; i<sliceCount; i++) {
      const message = 'Could not read part ' + (i+1) + ' of ' + sliceCount + '. Try again.';
      const piece = await call(office, done => file.getSliceAsync(i,done), message);
      const data = piece?.data;
      if (piece?.index !== i || !(Array.isArray(data) || data instanceof Uint8Array) ||
          piece.size !== data.length || !data.length || data.length > sliceSize || offset+data.length > size) {
        throw new ReadError(message);
      }
      for (const byte of data) {
        if (!Number.isInteger(byte) || byte < 0 || byte > 255) throw new ReadError(message);
        bytes[offset++] = byte;
      }
    }
    if (offset !== size) throw new ReadError('Excel returned an incomplete file. Try again.');
    return bytes;
  } catch (error) {
    failure = error;
    throw error;
  } finally {
    await call(office, done => file.closeAsync(done),
      (failure instanceof ReadError ? failure.message + ' ' : '') + 'Excel could not close the file copy. Reopen the pane.');
  }
}

export async function listen(office, excel, changed) {
  const supports = version => office.context.requirements.isSetSupported('ExcelApi',version);
  if (!supports('1.7')) throw Error();
  return excel.run(async context => {
    const sheets = context.workbook.worksheets;
    const modern=supports('1.9');
    const events = ['onDeleted'];
    if (modern) events.push('onAdded','onChanged','onFormatChanged');
    else {
      // Collection-wide edit events only exist from 1.9. Include sheets
      // added after the pane was opened on older file-only clients.
      sheets.onAdded.add(async event=>{
        changed();
        try {
          await excel.run(async ctx=>{
            ctx.workbook.worksheets.getItem(event.worksheetId).onChanged.add(changed);
            await ctx.sync();
          });
        } catch { changed(); }
      });
      sheets.load('name');
      await context.sync();
      for (const sheet of sheets.items) sheet.onChanged.add(changed);
    }
    if (supports('1.8')) events.push('onCalculated');
    if (supports('1.10')) events.push('onRowSorted','onColumnSorted');
    if (supports('1.11')) events.push('onRowHiddenChanged');
    if (supports('1.13')) events.push('onFormulaChanged');
    if (supports('1.17')) events.push('onNameChanged','onMoved','onVisibilityChanged');
    for (const event of events) sheets[event].add(changed);
    await context.sync();
    return modern && typeof sheets.load==='function';
  });
}

export function selectCell(excel, sheet, cell) {
  return excel.run(async context => {
    const target = context.workbook.worksheets.getItem(sheet);
    target.activate();
    target.getRange(cell).select();
    await context.sync();
  });
}
