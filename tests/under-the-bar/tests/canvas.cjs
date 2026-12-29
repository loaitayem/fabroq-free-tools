// Narrow test double for PDF.js canvas operations on our axis-aligned fixtures.
// Glyphs use boxes. No claim about real font rasterization or browser layout.
class Matrix {
  constructor([a,b,c,d,e,f]=[1,0,0,1,0,0]) { Object.assign(this,{a,b,c,d,e,f}); }
  invertSelf(){return new Matrix([1/this.a,0,0,1/this.d,-this.e/this.a,-this.f/this.d])}
}
globalThis.DOMMatrix=Matrix;
globalThis.Path2D=class {
  xs=[];ys=[];
  moveTo(x,y){this.xs.push(x);this.ys.push(y)}
  lineTo(x,y){this.moveTo(x,y)}
  closePath(){}
  rect(x,y,w,h){this.moveTo(x,y);this.lineTo(x+w,y+h)}
};
function canvas(width,height){
  const data=new Uint8ClampedArray(width*height*4).fill(255);
  const c={width,height,getContext:()=>ctx,toDataURL:()=>'data:image/png;base64,'};
  const stack=[];
  const ctx={canvas:c,fillStyle:'#000',m:new Matrix(),
    getImageData(){return {width,height,data}},
    save(){stack.push([this.m,this.fillStyle,this.font])},
    restore(){if(stack.length)[this.m,this.fillStyle,this.font]=stack.pop()},
    getTransform(){return this.m},
    setTransform(...a){this.m=a.length===1?a[0]:new Matrix(a)},
    transform(a,b,c,d,e,f){
      const m=this.m;
      this.setTransform(m.a*a+m.c*b,m.b*a+m.d*b,m.a*c+m.c*d,m.b*c+m.d*d,m.a*e+m.c*f+m.e,m.b*e+m.d*f+m.f);
    },
    scale(x,y){this.transform(x,0,0,y,0,0)},
    translate(x,y){this.transform(1,0,0,1,x,y)},
    createImageData(w,h){return {data:new Uint8ClampedArray(w*h*4)}},putImageData(){},stroke(){},setLineDash(){},beginPath(){},clip(){},rect(){},drawImage(){},
    fill(path){
      const x=Math.min(...path.xs),y=Math.min(...path.ys);
      this.fillRect(x,y,Math.max(...path.xs)-x,Math.max(...path.ys)-y);
    },
    fillRect(x,y,w,h){
      const {a,d,e,f}=this.m;
      const [x1,x2]=[x*a+e,(x+w)*a+e].sort((u,v)=>u-v);
      const [y1,y2]=[y*d+f,(y+h)*d+f].sort((u,v)=>u-v);
      const v=/^#f/i.test(this.fillStyle)?255:0;
      for(let j=Math.max(0,Math.floor(y1));j<Math.min(height,y2);j++)
        data.fill(v,4*(j*width+Math.max(0,Math.floor(x1))),4*(j*width+Math.min(width,Math.ceil(x2))));
    },
    fillText(t,x,y){const size=Number(this.font.match(/([\d.]+)px/)[1]);if(t.trim())this.fillRect(x,y-.65*size,.33*size,.65*size)},
    measureText(){return {width:6}}
  };
  return c;
}
module.exports={canvas};
class TestCanvasFactory {
  create(w,h){const c=canvas(w,h);return {canvas:c,context:c.getContext()}}
  reset(target,w,h){Object.assign(target,this.create(w,h))}
  destroy(){}
}
require('../tool/pdf/local.js');
const getDocument=pdfjsLib.getDocument;
pdfjsLib.getDocument=opts=>getDocument({...opts,CanvasFactory:TestCanvasFactory});
