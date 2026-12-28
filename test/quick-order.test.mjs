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
