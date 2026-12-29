// Independent PDF writer for small, synthetic test files.
const text='BT /F 12 Tf 10 50 Td (Cedar Finch) Tj ET';
const bar='0 g 5 45 100 20 re f';
const stream=(s,extra='')=>'<< '+extra+' /Length '+s.length+' >>\nstream\n'+s+'\nendstream';
function pdf(pages){
  const objs=['','<< /Type /Catalog /Pages 2 0 R >>','',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    stream('z','/Type /XObject /Subtype /Image /Width 1 /Height 1 /ColorSpace /DeviceGray /BitsPerComponent 8'),
    stream('0 g 0 0 100 20 re f','/Type /XObject /Subtype /Form /BBox [0 0 100 20]')];
  const ids=[];
  for(const {draw=text,filter='',notes=[]} of pages){
    const content=objs.push(stream(draw,filter))-1;
    const refs=notes.map(s=>(objs.push('<< /Type /Annot /Rect [5 45 105 65] '+s+' >>')-1)+' 0 R');
    ids.push(objs.length+' 0 R');
    objs.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 150 100] /Resources << /Font << /F 3 0 R >> /XObject << /I 4 0 R >> >> /Annots ['+refs.join(' ')+'] /Contents '+content+' 0 R >>');
  }
  objs[2]='<< /Type /Pages /Count '+ids.length+' /Kids ['+ids.join(' ')+'] >>';
  let s='%PDF-1.7\n',xref='xref\n0 '+objs.length+'\n0000000000 65535 f \n';
  for(let i=1;i<objs.length;i++){
    xref+=String(s.length).padStart(10,'0')+' 00000 n \n';
    s+=i+' 0 obj\n'+objs[i]+'\nendobj\n';
  }
  return new File([s+xref+'trailer\n<< /Root 1 0 R /Size '+objs.length+' >>\nstartxref\n'+s.length+'\n%%EOF\n'],'motion.pdf');
}
module.exports={pdf,text,bar};
