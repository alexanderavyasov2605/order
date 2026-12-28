import {receiptData} from './model.mjs?v=3';
const money=n=>new Intl.NumberFormat('ru-RU').format(n)+' сум';
const displayDate=d=>d.split('-').reverse().join('.');
export const receiptSizes=Object.freeze({'58':{pixels:384,printMm:48,paperMm:58},'80':{pixels:576,printMm:72,paperMm:80}});
// Pure content excludes private contacts, address, note and internal estimates.
export function receiptLines(order){
 const x=receiptData(order);
 return [
 {kind:'brand',text:'TAKTO.'},{kind:'subtitle',text:'ТАЛОН ЗАКАЗА'},
 {kind:'number',text:x.number},{kind:'rule'},
 {kind:'label',text:'КЛИЕНТ'},{kind:'value',text:x.client},
 {kind:'label',text:'ЗАКАЗ'},{kind:'value',text:x.title},
 {kind:'pair',label:'Принят',value:displayDate(x.ordered)},
 {kind:'pair',label:'Готов к',value:displayDate(x.due)},
 {kind:'pair',label:'Статус',value:x.status},{kind:'rule'},
 {kind:'pair',label:'Сумма',value:money(x.amount),bold:true},
 {kind:'pair',label:'Оплачено',value:money(x.paid)},
 {kind:'pair',label:'Осталось',value:money(x.balance),bold:true},
 {kind:'rule'},{kind:'footer',text:'Спасибо, что выбрали TAKTO!'},
 {kind:'footer',text:'@takto_order  •  takto.uz'},
 {kind:'footnote',text:'НЕ ФИСКАЛЬНЫЙ ЧЕК'}
 ];
}
export function drawReceipt(order,width='58'){
 const size=receiptSizes[width]||receiptSizes['58'],canvas=document.createElement('canvas');
 canvas.width=size.pixels;const ctx=canvas.getContext('2d'),pad=18,w=size.pixels-pad*2,ops=[];let y=18;
 function f(n,bold=false){return (bold?'bold ':'')+n+'px Arial, sans-serif'}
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
  if(item.kind==='brand'){line(item.text,44,true,'center',2)}
  else if(item.kind==='subtitle'){line(item.text,22,true,'center',3)}
  else if(item.kind==='number'){line(item.text,30,true,'center',6)}
  else if(item.kind==='rule'){y+=8;ops.push({kind:'rule',y});y+=12}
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
 for(const op of ops){if(op.kind==='rule'){draw.setLineDash([7,5]);draw.lineWidth=2;draw.beginPath();draw.moveTo(pad,op.y);draw.lineTo(size.pixels-pad,op.y);draw.stroke();draw.setLineDash([])}else{draw.font=op.font;draw.textAlign=op.align;draw.fillText(op.text,op.x,op.y)}}
 return {canvas,printMm:size.printMm,paperMm:size.paperMm,heightMm:canvas.height*size.printMm/canvas.width};
}
