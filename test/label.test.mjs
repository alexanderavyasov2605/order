import {test} from 'node:test';import assert from 'node:assert/strict';
import {labelData,labelSpec,labelLayout,pngDensity,labelSizes} from '../public/label.mjs';
import {orderNumber} from '../public/model.mjs';
const sample={id:'00000000-0000-4000-8000-000000000001',client:'  Фарангиз  Бобоева ',phone:'+998900000000',address:'частный адрес',title:'Киндер',amount:45000,note:'секрет'};
test('packing label includes only order number and name, including empty name',()=>{
 assert.deepEqual(labelData(sample),{number:orderNumber(sample.id),name:'Фарангиз Бобоева'});assert.equal(labelData({...sample,client:''}).name,'');
});
test('thermal dimensions match 8 dots/mm at 203 dpi or 300 dpi',()=>{
 assert.deepEqual(labelSpec('40x30'),{width:40,height:30,dots:8,dpi:203,pixelsW:320,pixelsH:240});
 assert.equal(labelSpec('50x30',0,0,300).pixelsW,591);
 assert.throws(()=>labelSpec('custom',12,30));assert.throws(()=>labelSpec('custom',40,100));
});
test('long names fit, with no truncation, in supported labels',()=>{
 const data=labelData({...sample,client:'Александра Иванова Михайловна Анна Мария Фарангиз Алишеровна Надежда Лейла Анастасия'});
 const measure=(text,size)=>Array.from(text).length*size*.58;
 for(const preset of Object.keys(labelSizes)){
  if(preset==='30x20'){assert.throws(()=>labelLayout(data,labelSpec(preset),measure),/побольше/);assert.ok(labelLayout(labelData(sample),labelSpec(preset),measure).lines.length);continue}
  const spec=labelSpec(preset),layout=labelLayout(data,spec,measure);
  assert.ok(layout.lines.length>0);assert.equal(layout.lines.join('').replace(/\s/g,''),data.name.replace(/\s/g,''));
  for(const l of layout.lines)assert.ok(measure(l,layout.nameSize)<=spec.width-2*layout.pad+0.001);
  assert.ok(layout.nameY+(layout.lines.length-.5)*layout.nameSize*1.25<=spec.height);
 }
 assert.deepEqual(labelLayout({...data,name:''},labelSpec(),measure).lines,[]);
});
test('PNG pixel density is inserted, and replaced without duplication',()=>{
 const source=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLttAAAAABJRU5ErkJggg==','base64');
 const out=pngDensity(source,8000),updated=pngDensity(out,11811);
 const find=b=>{const v=new DataView(b.buffer,b.byteOffset,b.byteLength);let pos=8,values=[];while(pos+12<=b.length){const len=v.getUint32(pos),kind=String.fromCharCode(...b.subarray(pos+4,pos+8));if(kind==='pHYs')values.push([v.getUint32(pos+8),v.getUint32(pos+12),b[pos+16]]);pos+=len+12;}return values;};
 assert.deepEqual(find(out),[[8000,8000,1]]);assert.deepEqual(find(updated),[[11811,11811,1]]);assert.equal(out.length,source.length+21);assert.equal(updated.length,out.length);
});
