import {test} from 'node:test';import assert from 'node:assert/strict';
import {parseQuickOrder} from '../public/quick-order.mjs';
import {catalogPresets} from '../public/presets.mjs';
const args={catalog:catalogPresets,today:'2026-12-28'};
test('Paste customer message: explicit phone, name, quantity, deadline and marked catalog price',()=>{
 const x=parseQuickOrder('Имя: Анна\nТелефон: +998 90 123-45-67\n2 киндер на 8 порций\nсрок: завтра\nоплачено 50 тыс',args);
 assert.equal(x.client,'Анна');assert.equal(x.phone,'+998901234567');assert.equal(x.due,'2026-12-29');assert.equal(x.items[0].qty,2);assert.equal(x.items[0].unitPrice,45000);assert.equal(x.items[0].priceSource,'catalog');assert.equal(x.paid,50000);
 const a=parseQuickOrder('Заказ: 2 Kinder на 8 порций - 90 000 сум\nДата: 29.12\nитого 90000',args);assert.equal(a.items[0].unitPrice,null);assert.equal(a.quotedTotal,90000);assert.equal(a.due,'2026-12-29');
 assert.equal(parseQuickOrder('привет, хочу киндер на 8 порций к завтра',args).due,'2026-12-29');assert.equal(parseQuickOrder('Фото 7,5×10 см',args).due,'');assert.equal(parseQuickOrder('2 кола по 25 тыс\nбез предоплаты',args).paid,0);
});

import {catalogCopyRows} from '../public/catalog-copy.mjs';
import {sweetsShopping} from '../bot-menu.mjs';
import {orderItems} from '../public/model.mjs';
const fmt=n=>new Intl.NumberFormat('ru-RU').format(n);
const bullet=(p,q,lang,total=p.price===null?null:p.price*q)=>{
 const uz=lang==='uz';
 return '• '+(uz?p.groupUz:p.group)+' / '+(uz?p.nameUz:p.name)+' × '+q+' — '+(total===null?(uz?'narxi kelishiladi':'цена по запросу'):fmt(total)+(uz?' so‘m':' сум'))+(p.preliminary?(uz?' (narxini aniqlashtiring)':' (уточнить цену)'):'');
};
const byId=id=>catalogCopyRows.find(p=>p.id===id);
test('Every current orderable catalog line is atomic and bilingual; quantity is never confused with product size',()=>{
 for(const p of catalogCopyRows)for(const lang of ['ru','uz']){
  const result=parseQuickOrder(bullet(p,2,lang),args);
  assert.equal(result.items.length,1,p.id+' '+lang);const [item]=result.items;
  assert.equal(item.qty,2,p.id+' '+lang);assert.equal(item.unitPrice,p.price,p.id+' '+lang);assert.ok(!item.name.startsWith('Уточнить товар:'),p.id);assert.equal(result.paid,null);
 }
});
test('Catalog paste → validated draft → paid-only procurement, including unknown Coke price',()=>{
 for(const lang of ['ru','uz']){
  const uz=lang==='uz',bundle=byId('gift-sweet'),kinder=byId('sweets-1-1');
  const text=[uz?'Assalomu alaykum! TAKTOdan buyurtma bermoqchiman:':'Здравствуйте! Хочу заказать в TAKTO:',bullet(bundle,2,lang),bullet(kinder,2,lang),uz?'Taxminiy summa: 70 000 so‘m + kelishiladi':'Ориентировочно: 70 000 сум + по запросу',uz?'Iltimos, tayyorlash muddati va yakuniy narxini ayting.':'Подскажите, пожалуйста, срок и итоговую цену.'].join('\n');
  const result=parseQuickOrder(text,args);
  assert.equal(result.items.length,2);assert.deepEqual(result.items.map(x=>x.qty),[2,2]);assert.equal(result.items[0].unitPrice,null);assert.equal(result.items[1].unitPrice,35000);assert.equal(result.quotedTotal,70000);assert.equal(result.paid,null);
  const o={id:crypto.randomUUID(),status:'new',ordered:'2026-12-28',due:'2026-12-29',items:orderItems(result.items.map(x=>({...x,unitPrice:x.unitPrice??50000}))),paid:0};
  const prices={k4:12345,k8:23456};
  assert.equal(sweetsShopping([o],prices).count.k4,0);
  const r=sweetsShopping([{...o,paid:1}],prices);assert.equal(r.count.k4,4);assert.equal(r.count.cola,2);assert.equal(r.budget,'49380');assert.deepEqual(r.missingPrice,['cola']);assert.deepEqual(r.unknown,[]);
  const only=sweetsShopping([{...o,items:[o.items[0]],paid:1}],prices);assert.equal(only.count.k4,2);assert.equal(only.count.cola,2);assert.equal(only.budget,'24690');
  assert.equal(parseQuickOrder(bullet(kinder,2,lang,70001),args).items[0].unitPrice,null);
 }
});
test('Unrecognized structured rows remain one review item, generic bullets remain supported',()=>{
 const x=parseQuickOrder('• Yangi tovarlar / Kinder boshqa variant × 3 — 90 000 so‘m',args);
 assert.equal(x.items.length,1);assert.equal(x.items[0].qty,3);assert.match(x.items[0].name,/^Уточнить товар:/);
 const r=sweetsShopping([{id:crypto.randomUUID(),status:'new',due:'2026-12-29',items:x.items,paid:1}],{});assert.equal(r.unknown.length,1);assert.equal(r.count.k4,0);
 assert.equal(parseQuickOrder('• 2 киндер на 8 порций',args).items[0].qty,2);
 const malformed=parseQuickOrder('• Сладости и напитки / Kinder, 4 порции — 70 000 сум',args);assert.equal(malformed.items[0].qty,null);assert.equal(malformed.items[0].unitPrice,null);assert.throws(()=>orderItems(malformed.items));
});
