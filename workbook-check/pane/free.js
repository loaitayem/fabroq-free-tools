export function freeView(findings) {
  const first = new Map();
  for (const item of findings) if (!first.has(item.kind)) first.set(item.kind,item);
  return {count:findings.length,items:[...first.values()]};
}
export function omission(note,live){
  return live?note.replace(/^Could not verify totals at (.*)\.$/,'Totals at $1 were not checked.')
    .replace(/^Filters are present\./,'Filters are present. The reason each row is hidden was not checked.'):note;
}
