// The media size in Windows must match the actual roll/label. Browser printing
// cannot change driver settings. Keep direct printing at paper top; exact PDF
// is independent of browser headers, scaling and application layout.
const mmToPt=72/25.4;
const fmt=n=>Number(n.toFixed(5)).toString();
export function receiptPaper(r){return {width:r.paperMm,height:Math.ceil(r.heightMm+4),imageWidth:r.printMm,imageHeight:r.heightMm,top:2}}
export function labelPaper(spec){return {width:spec.width,height:spec.height,imageWidth:spec.width,imageHeight:spec.height,top:0}}
function checkPaper(p){
 for(const k of ['width','height','imageWidth','imageHeight','top'])if(!Number.isFinite(p[k])||p[k]<0||p[k]>5000)throw Error('Неверный размер бумаги.');
 if(p.width<1||p.height<1||p.imageWidth<1||p.imageHeight<1||p.imageWidth>p.width||p.top+p.imageHeight>p.height+.0001)throw Error('Изображение не помещается на бумаге.');
 return p;
}
export function paperCaption(p){return p.width+' × '+p.height+' мм'}
export function printThermal(canvas,p){
 checkPaper(p);
 const image=document.querySelector('#receipt-print-img'),area=document.querySelector('#receipt-print-area'),style=document.querySelector('#receipt-page-style'),body=document.body;
 if(body.classList.contains('print-receipt'))return Promise.reject(Error('Печать уже открыта.'));
 // Never send a blank print job while the data URL is still decoding.
 image.src=canvas.toDataURL('image/png');
 image.style.width=p.imageWidth+'mm';image.style.height=p.imageHeight+'mm';
 area.style.width=p.width+'mm';area.style.paddingTop=p.top+'mm';
 // In Chromium an explicit CSS page shorter than selected media is centred
 // vertically. Use the driver's page, with the artwork pinned to its top.
 style.textContent='@page { size: auto; margin: 0; }';
 return (async()=>{
  if(typeof image.decode==='function')await image.decode();
  else if(!image.complete||!image.naturalWidth)await new Promise((resolve,reject)=>{image.addEventListener('load',resolve,{once:true});image.addEventListener('error',reject,{once:true})});
  if(!image.naturalWidth)throw Error('Изображение не загрузилось.');
  body.classList.add('print-receipt');
  try{window.print()}catch(e){body.classList.remove('print-receipt');throw e}
 })();
}
function pdfBytes(gray,w,h,p){
 checkPaper(p);
 if(!Number.isSafeInteger(w)||!Number.isSafeInteger(h)||w<1||h<1||gray.length!==w*h)throw Error('Неверное изображение.');
 const enc=new TextEncoder(),parts=[],offsets=[0];let offset=0;
 function add(v){const b=typeof v==='string'?enc.encode(v):v;parts.push(b);offset+=b.length}
 function obj(n,content){offsets[n]=offset;add(n+' 0 obj\n');add(content);add('\nendobj\n')}
 function stream(n,extra,data){offsets[n]=offset;add(n+' 0 obj\n<< '+extra+' /Length '+data.length+' >>\nstream\n');add(data);add('\nendstream\nendobj\n')}
 const pw=fmt(p.width*mmToPt),ph=fmt(p.height*mmToPt),iw=fmt(p.imageWidth*mmToPt),ih=fmt(p.imageHeight*mmToPt),x=fmt((p.width-p.imageWidth)*mmToPt/2),y=fmt((p.height-p.top-p.imageHeight)*mmToPt);
 add('%PDF-1.4\n');obj(1,'<< /Type /Catalog /Pages 2 0 R /ViewerPreferences << /PrintScaling /None >> >>');
 obj(2,'<< /Type /Pages /Count 1 /Kids [3 0 R] >>');
 obj(3,'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 '+pw+' '+ph+'] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>');
 stream(4,'/Type /XObject /Subtype /Image /Width '+w+' /Height '+h+' /ColorSpace /DeviceGray /BitsPerComponent 8 /Interpolate false',gray);
 stream(5,'',enc.encode('q\n'+iw+' 0 0 '+ih+' '+x+' '+y+' cm\n/Im0 Do\nQ\n'));
 const start=offset;add('xref\n0 6\n0000000000 65535 f \n');for(let n=1;n<=5;n++)add(String(offsets[n]).padStart(10,'0')+' 00000 n \n');
 add('trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n'+start+'\n%%EOF\n');
 const out=new Uint8Array(offset);let pos=0;for(const b of parts){out.set(b,pos);pos+=b.length}return out;
}
export function thermalPdf(canvas,p){
 const {width:w,height:h}=canvas;
 if(!Number.isSafeInteger(w)||!Number.isSafeInteger(h)||w<1||h<1||w*h>12000000)throw Error('Слишком большое изображение.');
 const rgba=canvas.getContext('2d').getImageData(0,0,w,h).data,gray=new Uint8Array(w*h);
 for(let i=0,k=0;i<rgba.length;i+=4,k++){const a=rgba[i+3]/255;gray[k]=Math.round((.299*rgba[i]+.587*rgba[i+1]+.114*rgba[i+2])*a+255*(1-a));}
 return pdfBytes(gray,w,h,p);
}
export function downloadThermalPdf(canvas,p,filename){
 const blob=new Blob([thermalPdf(canvas,p)],{type:'application/pdf'}),url=URL.createObjectURL(blob),a=document.createElement('a');
 a.href=url;a.download=filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
}
