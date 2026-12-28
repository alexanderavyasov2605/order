import {labelPaper,printThermal,downloadThermalPdf} from './thermal-print.mjs?v=22';
import {orderNumber,orderCode} from './model.mjs?v=10';
import {antonWidth,drawAntonNumber} from './label-number.mjs?v=14';
export const labelSizes=Object.freeze({'30x20':[30,20],'40x30':[40,30],'50x30':[50,30],'58x40':[58,40],'70x40':[70,40]});
export function labelData(o){return {number:orderNumber(o.id),name:String(o.client??'').trim().replace(/\s+/g,' ')}}
export function labelSpec(preset='40x30',width=40,height=30,dpi=203){
 const [w,h]=preset==='custom'?[Number(width),Number(height)]:labelSizes[preset]??labelSizes['40x30'];
 if(!Number.isFinite(w)||!Number.isFinite(h)||w<25||w>80||h<18||h>80)throw Error('Ширина 25–80 мм, высота 18–80 мм.');
 const dots=dpi===300?300/25.4:8;
 return {width:w,height:h,dots,dpi:dpi===300?300:203,pixelsW:Math.round(w*dots),pixelsH:Math.round(h*dots)};
}
const font=(size,weight=700)=>weight+' '+size+'px Arial, sans-serif';
function wrapMeasured(text,max,measure){
 const lines=[];let line='';
 for(const word of text.split(' ')){
  if(!word)continue;
  const next=line?line+' '+word:word;if(measure(next)<=max){line=next;continue}
  if(line){lines.push(line);line=''}
  for(const char of Array.from(word)){if(line&&measure(line+char)>max){lines.push(line);line=char}else line+=char;}
 }
 if(line)lines.push(line);return lines;
}
export function labelLayout(data,spec,measure){
 const w=spec.width,h=spec.height,pad=Math.max(1.6,Math.min(2.5,w*.06)),inner=w-2*pad,hasName=!!data.name;
 let numberSize=Math.min(8,h*(hasName?.23:.45),w*.18);
 while(measure(data.number,numberSize,800)>inner&&numberSize>1.5)numberSize-=.1;
 let nameSize=0,lines=[],nameHeight=0;
 if(hasName){const available=h-2*pad-numberSize*1.24-3;
  for(let size=Math.min(5.4,h*.18,w*.15);size>=1.5;size-=.1){
   const rows=wrapMeasured(data.name,inner,t=>measure(t,size,700)),height=rows.length*size*1.25;
   if(height<=available){nameSize=size;lines=rows;nameHeight=height;break;}
  }
  if(!lines.length)throw Error('Имя не помещается. Выбери этикетку побольше.');
 }
 const gap=hasName?3:0,total=numberSize*1.24+gap+nameHeight,top=(h-total)/2;
 return {pad,numberSize,numberY:top+numberSize*.62,nameSize,nameY:top+numberSize*1.24+gap+nameSize*.625,lines,ruleY:top+numberSize*1.24+gap/2};
}
export function drawLabel(o,spec){
 const data=labelData(o),canvas=document.createElement('canvas');canvas.width=spec.pixelsW;canvas.height=spec.pixelsH;const ctx=canvas.getContext('2d');
 ctx.setTransform(canvas.width/spec.width,0,0,canvas.height/spec.height,0,0);ctx.fillStyle='white';ctx.fillRect(0,0,spec.width,spec.height);
 const layout=labelLayout(data,spec,(t,n,weight)=>{if(weight===800)return antonWidth(t,n);ctx.font=font(n,weight);return ctx.measureText(t).width});
 ctx.fillStyle='black';ctx.textAlign='center';ctx.textBaseline='middle';
 // TAKTO's bold Anton numerals and two contrasting graphic corners, without extra wording.
 const edge=.8,arm=Math.min(8,spec.width*.19),stroke=.85;
 ctx.fillRect(edge,edge,arm,stroke);ctx.fillRect(edge,edge,stroke,arm*.7);
 ctx.fillRect(spec.width-edge-arm,spec.height-edge-stroke,arm,stroke);ctx.fillRect(spec.width-edge-stroke,spec.height-edge-arm*.7,stroke,arm*.7);
 drawAntonNumber(ctx,data.number,layout.numberSize,spec.width/2,layout.numberY);
 if(layout.lines.length){ctx.fillRect(layout.pad,layout.ruleY-.20,spec.width-layout.pad*2,.40);ctx.font=font(layout.nameSize,700);layout.lines.forEach((line,i)=>ctx.fillText(line,spec.width/2,layout.nameY+i*layout.nameSize*1.25))}
 canvas.setAttribute('role','img');canvas.setAttribute('aria-label',data.number+(data.name?' · '+data.name:''));
 return {canvas,data,spec,layout};
}
function crc32(bytes){let c=0xffffffff;for(const b of bytes){c^=b;for(let i=0;i<8;i++)c=(c>>>1)^((c&1)?0xedb88320:0)}return (c^0xffffffff)>>>0}
// Embed true pixel density so compatible label apps can infer physical size from PNG.
export function pngDensity(input,ppm){
 const bytes=new Uint8Array(input),view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 if(bytes.length<33||bytes[0]!==137||bytes[1]!==80||bytes[2]!==78||bytes[3]!==71)throw Error('Не PNG.');
 const chunk=new Uint8Array(21),v=new DataView(chunk.buffer);v.setUint32(0,9);chunk.set([112,72,89,115],4);v.setUint32(8,ppm);v.setUint32(12,ppm);chunk[16]=1;v.setUint32(17,crc32(chunk.subarray(4,17)));
 const parts=[bytes.subarray(0,8)];let pos=8,inserted=false;
 while(pos+12<=bytes.length){const len=view.getUint32(pos),end=pos+12+len;if(end>bytes.length)throw Error('Повреждён PNG.');
  const kind=String.fromCharCode(...bytes.subarray(pos+4,pos+8));
  if(kind!=='pHYs')parts.push(bytes.subarray(pos,end));if(kind==='IHDR'){parts.push(chunk);inserted=true}pos=end;
 }
 if(!inserted||pos!==bytes.length)throw Error('Повреждён PNG.');const result=new Uint8Array(parts.reduce((n,a)=>n+a.length,0));let offset=0;for(const a of parts){result.set(a,offset);offset+=a.length;}return result;
}
export function initLabel({toast}){
 const $=s=>document.querySelector(s),d=$('#label-dialog'),size=$('#label-size'),msg=$('#label-message');
 let current=null,result=null,blob=null,generation=0;
 const filename=()=>result?'TAKTO-'+orderCode(current.id)+'-'+result.spec.width+'x'+result.spec.height+'mm.png':'TAKTO-label.png';
 const controls=(enabled)=>{for(const id of ['#label-copy','#label-download','#label-print','#label-pdf'])$(id).disabled=!enabled;$('#label-share').hidden=true;if(enabled&&blob)try{$('#label-share').hidden=!navigator.canShare?.({files:[new File([blob],filename(),{type:'image/png'})]})}catch{}};
 function render(){
  const ticket=++generation;blob=null;result=null;controls(false);msg.textContent='';$('#label-custom').hidden=size.value!=='custom';
  try{
   const spec=labelSpec(size.value,$('#label-width').value,$('#label-height').value,Number($('#label-dpi').value));result=drawLabel(current,spec);
   const {canvas,data}=result;$('#label-preview').replaceChildren(canvas);$('#label-hint').textContent=spec.width+' × '+spec.height+' мм · '+spec.pixelsW+' × '+spec.pixelsH+' px · '+spec.dpi+' dpi';
   if(!data.name)msg.textContent='В заказе имя не указано: на этикетке только номер. Добавь имя в карточке заказа.';
   canvas.toBlob(async raw=>{if(!raw||ticket!==generation)return;try{const bytes=pngDensity(await raw.arrayBuffer(),Math.round(spec.dots*1000));if(ticket!==generation)return;blob=new Blob([bytes],{type:'image/png'});controls(true);}catch{if(ticket!==generation)return;blob=raw;controls(true);msg.textContent='PNG готов. Размер в приложении принтера выбери вручную.';}},'image/png');
   try{localStorage.setItem('takto-label-settings',JSON.stringify({size:size.value,w:$('#label-width').value,h:$('#label-height').value,dpi:$('#label-dpi').value}))}catch{}
  }catch(e){$('#label-preview').replaceChildren();$('#label-hint').textContent='';msg.textContent=e.message}
 }
 function open(o){current=o;try{const s=JSON.parse(localStorage.getItem('takto-label-settings')||'{}');if(s.size==='custom'||Object.hasOwn(labelSizes,s.size))size.value=s.size;if(s.w)$('#label-width').value=s.w;if(s.h)$('#label-height').value=s.h;if(s.dpi==='300'||s.dpi==='203')$('#label-dpi').value=s.dpi}catch{}render();if(!d.open)d.showModal();d.querySelector(".thermal-content").scrollTop=0;}
 for(const id of ['#label-size','#label-width','#label-height','#label-dpi'])$(id).onchange=()=>current&&render();
 $('#label-close').onclick=()=>d.close();
 $('#label-download').onclick=()=>{if(!blob)return;const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=filename();document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000)};
 $('#label-copy').onclick=async()=>{if(!blob)return;try{if(!navigator.clipboard?.write||typeof ClipboardItem==='undefined')throw Error();await navigator.clipboard.write([new ClipboardItem({'image/png':blob})]);msg.textContent='✓ Этикетка скопирована.';toast('Этикетка скопирована',true)}catch{msg.textContent='Копирование изображения недоступно. Скачай PNG или нажми «Поделиться».'}};
 $('#label-share').onclick=async()=>{if(!blob)return;try{await navigator.share({files:[new File([blob],filename(),{type:'image/png'})]})}catch(e){if(e.name!=='AbortError')msg.textContent='Не удалось поделиться. Скачай PNG.'}};
 $('#label-print').onclick=async()=>{if(!result)return;const b=$('#label-print');b.disabled=true;try{await printThermal(result.canvas,labelPaper(result.spec))}catch{msg.textContent='Печать недоступна. Скачай PDF точного размера.'}finally{b.disabled=!result}};
 $('#label-pdf').onclick=()=>{if(!result)return;try{downloadThermalPdf(result.canvas,labelPaper(result.spec),filename().replace(/\.png$/,'.pdf'));msg.textContent='PDF точного размера готов. Печатай 100% на таком же формате.'}catch{msg.textContent='Не удалось создать PDF. Используй PNG.'}};
 return {open};
}
