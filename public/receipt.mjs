import {receiptData,itemTotal} from './model.mjs?v=4';
const brandMark={"path": "M229 0V1422H20V1760H790V1422H581V0ZM820 0 990 1760H1587L1754 0H1421L1396 284H1184L1162 0ZM1209 565H1369L1292 1460H1276ZM1842 0V1760H2190V1055L2354 1760H2708L2511 954L2749 0H2384L2192 852V0ZM2940 0V1422H2731V1760H3501V1422H3292V0ZM3999 -16Q3788 -16 3676.5 111.5Q3565 239 3565 480V1316Q3565 1542 3675.5 1659.0Q3786 1776 3999 1776Q4212 1776 4322.5 1659.0Q4433 1542 4433 1316V480Q4433 239 4321.5 111.5Q4210 -16 3999 -16ZM4002 308Q4082 308 4082 463V1322Q4082 1452 4004 1452Q3916 1452 3916 1319V461Q3916 379 3936.0 343.5Q3956 308 4002 308ZM4532 1V299H4890V1Z", "xmin": 20, "ymin": -16, "xmax": 4890, "ymax": 1776};
const money=n=>new Intl.NumberFormat('ru-RU').format(n)+' сум';
const displayDate=d=>d.split('-').reverse().join('.');
export const receiptSizes=Object.freeze({'58':{pixels:384,printMm:48,paperMm:58},'80':{pixels:576,printMm:72,paperMm:80}});
// Pure content excludes private contacts, address, note and internal estimates.
export function receiptLines(order){
 const x=receiptData(order);
 return [
 {kind:'brand',text:'TAKTO.'},{kind:'studio',text:'СТУДИЯ ПЕЧАТИ · ТАШКЕНТ'},{kind:'subtitle',text:'ТАЛОН ЗАКАЗА'},
 {kind:'number',text:x.number},{kind:'rule'},
 {kind:'label',text:'КЛИЕНТ'},{kind:'value',text:x.client},
 {kind:'rule'},{kind:'label',text:'ПОЗИЦИИ'},
 ...x.items.flatMap(r=>[{kind:'value',text:r.name},{kind:'pair',label:r.qty+' × '+money(r.unitPrice),value:money(itemTotal(r))}]),
 {kind:'rule'},
 {kind:'pair',label:'Дата заказа',value:displayDate(x.ordered)},
 {kind:'pair',label:'Готов к',value:displayDate(x.due)},{kind:'rule'},
 {kind:'total',label:'ИТОГО',value:money(x.amount)},
 {kind:'pair',label:'Оплачено',value:money(x.paid)},
 {kind:'rule'},{kind:'gift'},{kind:'thanks',text:'СПАСИБО!'},
 {kind:'footer',text:'За твой выбор и тёплые моменты.'},
 {kind:'footer',text:'@takto_order  •  takto.uz'},
 {kind:'footnote',text:'НЕ ФИСКАЛЬНЫЙ ЧЕК'}
 ];
}
export function drawReceipt(order,width='58'){
 const size=receiptSizes[width]||receiptSizes['58'],canvas=document.createElement('canvas');
 canvas.width=size.pixels;const ctx=canvas.getContext('2d'),pad=18,w=size.pixels-pad*2,ops=[];let y=18;
 function f(n,bold=false){return (bold?'700 ':'500 ')+n+'px Arial, sans-serif'}
 function wrap(text,n,bold,max=w){
  ctx.font=f(n,bold);const out=[];for(const line of String(text).split(/\r?\n/)){
   let current='';for(const word of line.split(/\s+/).filter(Boolean)){
    let candidate=current?current+' '+word:word;
    if(ctx.measureText(candidate).width<=max){current=candidate;continue}
    if(current){out.push(current);current='';}
    let chunk='';for(const char of Array.from(word)){if(chunk&&ctx.measureText(chunk+char).width>max){out.push(chunk);chunk=char}else chunk+=char}
    current=chunk;
   }out.push(current);
  }return out;
 }
 function line(text,n,bold=false,align='left',gap=3){
  for(const l of wrap(text,n,bold)){ops.push({kind:'text',text:l,font:f(n,bold),align,x:align==='center'?size.pixels/2:pad,y});y+=Math.ceil(n*1.27)}
  y+=gap
 }
 for(const item of receiptLines(order)){
  if(item.kind==='brand'){ops.push({kind:'brandmark',y,h:48});y+=55}
  else if(item.kind==='studio'){line(item.text,14,true,'center',9)}
  else if(item.kind==='subtitle'){line(item.text,22,true,'center',3)}
  else if(item.kind==='number'){line(item.text,30,true,'center',6)}
  else if(item.kind==='rule'){y+=7;ops.push({kind:'rule',y});y+=12}
  else if(item.kind==='total'){y+=3;ops.push({kind:'totalBox',y,label:item.label,value:item.value});y+=60}
  else if(item.kind==='gift'){ops.push({kind:'gift',y});y+=35}
  else if(item.kind==='thanks'){line(item.text,28,true,'center',3)}
  else if(item.kind==='label'){line(item.text,19,true,'left',0)}
  else if(item.kind==='value'){line(item.text,25,true,'left',8)}
  else if(item.kind==='pair'){
   const n=item.bold?25:22;ctx.font=f(n,item.bold);const left=ctx.measureText(item.label).width,right=ctx.measureText(item.value).width;
   if(left+right+16<=w){ops.push({kind:'text',text:item.label,font:f(n,item.bold),align:'left',x:pad,y},{kind:'text',text:item.value,font:f(n,item.bold),align:'right',x:size.pixels-pad,y});y+=Math.ceil(n*1.32)}
   else{line(item.label,n,item.bold,'left',0);line(item.value,n,item.bold,'left',4)}
  }else if(item.kind==='footer'){line(item.text,21,true,'center',2)}
  else {line(item.text,16,false,'center',1)}
 }
 canvas.height=Math.ceil(y+18);const draw=canvas.getContext('2d');draw.fillStyle='#fff';draw.fillRect(0,0,canvas.width,canvas.height);draw.fillStyle='#000';draw.strokeStyle='#000';draw.textBaseline='top';
 for(const op of ops){
  if(op.kind==='brandmark'){
   const sc=Math.min((w*.67)/(brandMark.xmax-brandMark.xmin),op.h/(brandMark.ymax-brandMark.ymin));
   draw.save();draw.translate(size.pixels/2-(brandMark.xmin+brandMark.xmax)*sc/2,op.y+brandMark.ymax*sc);draw.scale(sc,-sc);draw.fill(new Path2D(brandMark.path));draw.restore();
  }else if(op.kind==='totalBox'){
   draw.save();draw.lineWidth=2;draw.strokeRect(pad,op.y,w,49);draw.font=f(18,true);draw.textAlign='left';draw.fillText(op.label,pad+10,op.y+15);let n=29;draw.font=f(n,true);while(n>18&&draw.measureText(op.value).width>w-100){n--;draw.font=f(n,true)}draw.textAlign='right';draw.fillText(op.value,size.pixels-pad-10,op.y+Math.floor((49-n)/2));draw.restore();
  }else if(op.kind==='gift'){
   const cx=size.pixels/2,cy=op.y+16;draw.save();draw.lineWidth=2.4;draw.lineCap='round';draw.lineJoin='round';
   draw.strokeRect(cx-12,cy-4,24,17);draw.strokeRect(cx-15,cy-9,30,7);draw.beginPath();draw.moveTo(cx,cy-9);draw.lineTo(cx,cy+13);draw.moveTo(cx,cy-9);draw.bezierCurveTo(cx-15,cy-9,cx-15,cy-21,cx-6,cy-17);draw.quadraticCurveTo(cx-2,cy-14,cx,cy-9);draw.moveTo(cx,cy-9);draw.bezierCurveTo(cx+15,cy-9,cx+15,cy-21,cx+6,cy-17);draw.quadraticCurveTo(cx+2,cy-14,cx,cy-9);draw.stroke();draw.restore();
  }else if(op.kind==='rule'){draw.setLineDash([7,5]);draw.lineWidth=2;draw.beginPath();draw.moveTo(pad,op.y);draw.lineTo(size.pixels-pad,op.y);draw.stroke();draw.setLineDash([])}else{draw.font=op.font;draw.textAlign=op.align;draw.fillText(op.text,op.x,op.y)}}
 return {canvas,printMm:size.printMm,paperMm:size.paperMm,heightMm:canvas.height*size.printMm/canvas.width};
}
