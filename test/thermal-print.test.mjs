import {test} from 'node:test';import assert from 'node:assert/strict';
import {thermalPdf,receiptPaper,labelPaper,printThermal} from '../public/thermal-print.mjs';
const canvas=(width,height)=>({width,height,getContext(){return {getImageData(){const data=new Uint8Array(width*height*4).fill(255);data[0]=data[1]=data[2]=0;return {data}}}}});
test('Receipt exact PDF uses 58mm media and dynamic height, 48mm raster centred horizontally and placed 2mm from top',()=>{
 const p=receiptPaper({paperMm:58,printMm:48,heightMm:96.125});assert.deepEqual(p,{width:58,height:101,imageWidth:48,imageHeight:96.125,top:2});
 const pdf=thermalPdf(canvas(384,769),p),s=Buffer.from(pdf).toString('latin1');assert.match(s,/\/MediaBox \[0 0 164\.40945 286\.29921\]/);assert.match(s,/\/PrintScaling \/None/);assert.match(s,/\/Width 384 \/Height 769/);assert.match(s,/136\.06299 0 0 272\.48031 14\.17323 8\.14961 cm/);
 const start=Number(s.match(/startxref\n(\d+)/)[1]);assert.equal(s.slice(start,start+4),'xref');
});
test('Every physical label page has exact dimensions and zero margin',()=>{
 for(const [w,h] of [[30,20],[40,30],[50,30],[58,40],[70,40]]){const p=labelPaper({width:w,height:h}),s=Buffer.from(thermalPdf(canvas(w*8,h*8),p)).toString('latin1');const m=s.match(/MediaBox \[0 0 ([\d.]+) ([\d.]+)\]/);assert.ok(Math.abs(+m[1]*25.4/72-w)<.001);assert.ok(Math.abs(+m[2]*25.4/72-h)<.001);assert.match(s,/ 0 0 cm/);}
});
test('Direct print decodes image before print; actual driver paper used at top',async()=>{
 const added=new Set(),style={},image={style:{},naturalWidth:384,async decode(){assert.equal(added.size,0);}},area={style:{}},doc={querySelector(s){return s.includes('img')?image:s.includes('area')?area:style},body:{classList:{add:s=>added.add(s),contains:s=>added.has(s),remove:s=>added.delete(s)}}};
 globalThis.document=doc;let printed=false;globalThis.window={print(){assert.ok(added.has('print-receipt'));printed=true;}};
 try{await printThermal({toDataURL:()=> 'data:image/png;base64,test'},receiptPaper({paperMm:58,printMm:48,heightMm:90}));assert.equal(printed,true);assert.equal(area.style.paddingTop,'2mm');assert.equal(area.style.width,'58mm');assert.equal(style.textContent,'@page { size: auto; margin: 0; }');}finally{delete globalThis.document;delete globalThis.window;}
});
