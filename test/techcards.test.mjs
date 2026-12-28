import {test} from 'node:test';import assert from 'node:assert/strict';
import {techCards,techSearch,techDraftRows,cardById,materialModes} from '../public/techcards.mjs';
import {catalogSnapshot} from '../public/tech-catalog.mjs';
import {catalogPresets} from '../public/presets.mjs';
test('Every price position has a tech card; no made-up stock quantities or purchase costs',()=>{
 assert.equal(techCards.length,119);assert.equal(new Set(techCards.map(c=>c.id)).size,119);assert.equal(new Set(techCards.map(c=>c.categoryId)).size,13);
 for(const p of catalogSnapshot){const c=cardById.get(p.id);assert.ok(c);assert.ok(c.materials.length);assert.ok(c.steps.length>=3);assert.equal(c.price,p.price);assert.ok(c.materials.every(m=>Object.hasOwn(materialModes,m.mode)&&m.name&&m.unit&&(m.qty===null||m.qty>0)));for(const m of c.materials){assert.ok(!Object.hasOwn(m,'unitPrice'));if(['measure','shared','optional'].includes(m.mode))assert.equal(m.qty,null);}}
 for(const p of catalogPresets)assert.equal(cardById.get(p.id).name,p.name);
 assert.equal(cardById.get('merch-1-1').comingSoon,true);
});
test('Owner-confirmed Kinder and photobook norms, shared sheets and uncertain lamination remain non-automatic',()=>{
 const k=cardById.get('sweets-1-2'),b=cardById.get('memories-1-1');
 assert.deepEqual(k.materials.filter(m=>m.mode==='confirmed').map(m=>[m.name,m.qty]),[['Kinder, 8 порций',1],['Пакет',1]]);
 assert.equal(k.materials.find(m=>m.mode==='shared').qty,null);
 assert.equal(b.materials.find(m=>m.name==='Фотобумага 10×15 см').qty,20);
 assert.equal(b.materials.find(m=>m.name==='Пружина А4').qty,.5);
 assert.equal(b.materials.find(m=>m.name==='Плёнка для ламинации').qty,null);
 assert.match(b.materials.find(m=>m.name==='Плёнка для ламинации').note,/11 лист/);
 const rows=techDraftRows(k,[{id:'a',name:'Kinder, 8 порций',unit:'шт',qty:5,unitPrice:10},{id:'b',name:'Пакет',unit:'шт',qty:5,unitPrice:20}]);
 assert.equal(rows[0].materialId,'a');assert.equal(rows[1].materialId,'b');assert.ok(rows.every(r=>!r.hint.includes('Общий лист')));assert.equal(rows.find(r=>r.hint.includes('Чернила')).qty,'');
 assert.ok(techSearch('Kinder').some(c=>c.id==='sweets-1-2'));assert.equal(techSearch('','candles').length,4);
 const gift=cardById.get('gift-love');assert.equal(gift.components.find(c=>c.productId==='cards-1-2'),undefined);assert.equal(gift.components.find(c=>c.productId==='memories-1-1').qty,1);
});
