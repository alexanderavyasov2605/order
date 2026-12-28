import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {tgUser,createHandler} from '../worker.mjs';
import {dateOK,today,offset,order,summarize,csv,gridFor,readBackup,quickChange} from '../public/model.mjs';
const id='12345678-1234-1234-1234-123456789abc';
const v={id,title:'Фотобук A5',client:'Тест',ordered:'2026-12-16',due:'2026-12-19',amount:119000,paid:50000,status:'new',note:''};
test('Tashkent midnight, valid dates, deadlines',()=>{
 assert.equal(today(new Date('2026-12-16T19:05:00Z')),'2026-12-17');assert.equal(offset('2026-12-31',1),'2027-01-01');
 assert.equal(dateOK('2026-02-29'),false);assert.throws(()=>order({...v,due:'2026-12-13'}));assert.throws(()=>order({...v,paid:120000}));
});
test('financial totals: month, paid, canceled excluded, issued can be unpaid',()=>{
 assert.deepEqual(summarize([v,{...v,status:'canceled'},{...v,ordered:'2026-11-12'},{...v,status:'done',amount:10000,paid:0}],'2026-12'),{amount:129000,paid:50000,due:79000});
 assert.ok(csv([{...v,title:'=2+2'}]).includes('"\'=2+2"'));
});
test('Telegram signature binds bot and user; duplicate, tampered and expired requests fail',async()=>{
 const pair=await crypto.subtle.generateKey('Ed25519',true,['sign','verify']);
 const pub=await crypto.subtle.exportKey('raw',pair.publicKey),bot='9237695628',auth=1797408000,now=auth*1000;
 const user=JSON.stringify({id:123456789,first_name:'Тест'});
 const params=new URLSearchParams({user,auth_date:String(auth),query_id:'xyz'});
 const payload=new TextEncoder().encode(bot+':WebAppData\nauth_date='+auth+'\nquery_id=xyz\nuser='+user);
 params.set('signature',Buffer.from(await crypto.subtle.sign('Ed25519',pair.privateKey,payload)).toString('base64url'));
 params.set('hash','ignored');
 assert.equal(await tgUser(params.toString(),bot,pub,now),'123456789');
 assert.equal(await tgUser(params.toString(),'123456',pub,now),null);
 assert.equal(await tgUser(params.toString(),bot,pub,now+43201000),null);
 assert.equal(await tgUser(params.toString()+'&user=abc',bot,pub,now),null);
 params.set('user','{"id":34}');assert.equal(await tgUser(params.toString(),bot,pub,now),null);
});
test('CRUD persists in SQLite; users isolated; invalid requests blocked',async()=>{
 const db=new DatabaseSync(':memory:');db.exec(readFileSync(new URL('../migrations/0001_orders.sql',import.meta.url),'utf8'));
 const DB={prepare(sql){const q=db.prepare(sql);return {bind(...p){return {all(){return {results:q.all(...p)}},run(){return q.run(...p)},first(){return q.get(...p)}}}}}};
 const env={DB,TAKTO_ALLOWED_IDS:'101,202'}, a=createHandler(async s=>s||null);
 const req=(path,method='GET',user='',body,origin)=>a.fetch(new Request('https://example.test/api/orders'+path,{method,headers:{Authorization:user?'tma '+user:'','Content-Type':'application/json',...(origin?{Origin:origin}:{})},body:body?JSON.stringify(body):undefined}),env);
 assert.equal((await req('')).status,401);
 assert.equal((await req('','GET','303')).status,403);
 assert.equal((await req('/'+id,'PUT','101',v,'https://elsewhere.test')).status,403);
 assert.equal((await req('/'+id,'PUT','101',{...v,paid:999999})).status,400);
 assert.equal((await req('/'+id,'PUT','101',v)).status,200);
 assert.deepEqual((await (await req('','GET','101')).json()).orders,[v]);
 assert.deepEqual((await (await req('','GET','202')).json()).orders,[]);
 const pay={type:'pay',received:20000,expected:JSON.stringify(order(v))};
 assert.equal((await req('/'+id,'PATCH','202',pay)).status,404);
 assert.equal((await req('/'+id,'PATCH','101',pay)).status,200);
 assert.equal((await req('/'+id,'PATCH','101',pay)).status,409);
 assert.equal((await (await req('','GET','101')).json()).orders[0].paid,70000);
 const backup={app:'takto-orders',version:1,orders:[v]};
 assert.equal((await req('','POST','101',backup)).status,200);
 assert.equal((await (await req('','GET','101')).json()).orders[0].paid,70000);
 assert.equal((await req('','POST','202',backup)).status,200);
 assert.equal((await (await req('','GET','202')).json()).orders[0].paid,50000);
 assert.equal((await req('/'+id,'PUT','101',{...v,status:'ready',paid:119000})).status,200);
 assert.equal((await (await req('','GET','101')).json()).orders[0].status,'ready');
 assert.equal((await req('/'+id,'DELETE','202')).status,200);
 assert.equal((await (await req('','GET','101')).json()).orders.length,1);
 assert.equal((await req('/'+id,'DELETE','101')).status,200);
 assert.deepEqual((await (await req('','GET','101')).json()).orders,[]);
 db.close();
});

test('Calendar starts Monday and keeps month edges; quick payments are cumulative',()=>{
 assert.deepEqual(gridFor('2027-02').slice(0,2),['2027-02-01','2027-02-02']);
 assert.equal(gridFor('2026-12')[0],null);
 assert.equal(gridFor('2026-12').at(-1),'2026-12-31');
 assert.equal(quickChange(v,{type:'advance'}).status,'progress');
 assert.equal(quickChange(v,{type:'pay',received:69000}).paid,119000);
 assert.throws(()=>quickChange(v,{type:'pay',received:69001}));
 assert.throws(()=>readBackup({app:'takto-orders',version:1,orders:[v,v]}));
});

test('Extended orders preserve contacts and material estimates; legacy clients cannot erase them',async()=>{
 const {estimateCost,estimateProfit,estimateSummary,orderNumber,receiptData,expenseRows}=await import('../public/model.mjs');
 const {receiptLines}=await import('../public/receipt.mjs');
 const enhanced=order({...v,phone:'+998 90 000 00 00',address:'Тестовый адрес',expenses:[
  {name:'Бумага',qty:12,unit:'лист',unitPrice:300},{name:'Плёнка',qty:0.25,unit:'м',unitPrice:16000},{name:'Упаковка',qty:1,unit:'шт',unitPrice:12000}
 ]});
 assert.match(orderNumber(id),/^№ [0-9]{8}$/);
 assert.equal(estimateCost(enhanced),19600);assert.equal(estimateProfit(enhanced),99400);
 assert.equal(estimateCost(v),null);assert.deepEqual(estimateSummary([enhanced,{...v,id:'22345678-1234-1234-1234-123456789abc'}],'2026-12'),{cost:19600,profit:99400,count:1,missing:1});
 assert.throws(()=>expenseRows([{name:'x',qty:-1,unit:'шт',unitPrice:0}]));
 assert.throws(()=>expenseRows([{name:'x',qty:1,unit:'шт',unitPrice:1.5}]));
 assert.throws(()=>expenseRows(Array(26).fill({name:'x',qty:1,unit:'шт',unitPrice:1})));
 const receipt=JSON.stringify(receiptLines(enhanced));for(const forbidden of [enhanced.phone,enhanced.address,'Плёнка','19600','99400'])assert.ok(!receipt.includes(forbidden));assert.ok(receipt.includes('НЕ ФИСКАЛЬНЫЙ ЧЕК'));assert.equal(receiptData(enhanced).balance,69000);
 assert.deepEqual(readBackup({app:'takto-orders',version:1,orders:[enhanced]}),[enhanced]);
 const db=new DatabaseSync(':memory:');db.exec(readFileSync(new URL('../migrations/0001_orders.sql',import.meta.url),'utf8'));
 const DB={prepare(sql){const q=db.prepare(sql);return {bind(...p){return {all(){return {results:q.all(...p)}},run(){return q.run(...p)},first(){return q.get(...p)}}}}}};
 const env={DB,TAKTO_ALLOWED_IDS:'101,202'},a=createHandler(async s=>s||null);
 const req=(method,path,user,body)=>a.fetch(new Request('https://example.test/api/orders'+path,{method,headers:{Authorization:'tma '+user,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined}),env);
 assert.equal((await req('PUT','/'+id,'101',v)).status,200);
 assert.equal((await req('PUT','/'+id,'101',{...enhanced,expected:JSON.stringify(order(v))})).status,200);
 let persisted=(await (await req('GET','','101')).json()).orders[0];assert.deepEqual(persisted,enhanced);
 assert.equal((await req('PUT','/'+id,'101',{...enhanced,expected:JSON.stringify(order(v))})).status,409);
 assert.equal((await req('PUT','/'+id,'101',{...v,status:'progress'})).status,200);
 persisted=(await (await req('GET','','101')).json()).orders[0];assert.deepEqual(persisted.expenses,enhanced.expenses);assert.equal(persisted.phone,enhanced.phone);assert.equal(persisted.address,enhanced.address);
 assert.equal((await req('PATCH','/'+id,'101',{type:'pay',received:1000,expected:JSON.stringify(persisted)})).status,200);
 persisted=(await (await req('GET','','101')).json()).orders[0];assert.equal(persisted.paid,51000);assert.equal(estimateCost(persisted),19600);
 assert.deepEqual((await (await req('GET','','202')).json()).orders,[]);
 const backup={app:'takto-orders',version:1,orders:[enhanced]};
 assert.equal((await req('POST','','202',backup)).status,200);
 assert.deepEqual((await (await req('GET','','202')).json()).orders,[enhanced]);db.close();
});

test('Itemised orders calculate totals, keep legacy orders and print each item without status',async()=>{
 const {orderItems,itemsAmount,orderTitle,itemsOf,orderNumber,legacyOrderNumber,receiptData}=await import('../public/model.mjs');
 const {receiptLines}=await import('../public/receipt.mjs');
 const items=orderItems([{name:'Kinder',qty:2,unitPrice:45000},{name:'Блокнот',qty:1,unitPrice:35000}]);
 assert.equal(itemsAmount(items),125000);assert.equal(orderTitle(items),'Kinder × 2, Блокнот');assert.match(orderNumber(id),/^№ [0-9]{8}$/);assert.equal(legacyOrderNumber(id),'TK-12345678-9ABC');
 const itemized=order({...v,title:orderTitle(items),amount:itemsAmount(items),paid:50000,items,phone:'test',address:'private',expenses:[{name:'Бумага',qty:2,unit:'лист',unitPrice:300}]});
 assert.deepEqual(itemized.items,items);assert.equal(receiptData(itemized).balance,75000);assert.deepEqual(itemsOf(v),[{name:v.title,qty:1,unitPrice:v.amount}]);
 assert.throws(()=>order({...itemized,amount:1000}));assert.throws(()=>orderItems([{name:'X',qty:0,unitPrice:10}]));assert.throws(()=>orderItems([]));
 const lines=receiptLines(itemized);const txt=JSON.stringify(lines);assert.ok(txt.includes('Kinder')&&txt.includes('Блокнот'));assert.ok(!txt.includes('Статус')&&!txt.includes('Осталось')&&!txt.includes('private')&&!txt.includes('Бумага'));assert.deepEqual(readBackup({app:'takto-orders',version:1,orders:[itemized]}),[itemized]);
 const db=new DatabaseSync(':memory:');db.exec(readFileSync(new URL('../migrations/0001_orders.sql',import.meta.url),'utf8'));
 const DB={prepare(sql){const q=db.prepare(sql);return {bind(...p){return {all(){return {results:q.all(...p)}},run(){return q.run(...p)},first(){return q.get(...p)}}}}}};
 const env={DB,TAKTO_ALLOWED_IDS:'101'},a=createHandler(async s=>s||null);
 const req=(method,path,body)=>a.fetch(new Request('https://example.test/api/orders'+path,{method,headers:{Authorization:'tma 101','Content-Type':'application/json'},body:body?JSON.stringify(body):undefined}),env);
 assert.equal((await req('PUT','/'+id,itemized)).status,200);
 let oldClient={...itemized};delete oldClient.items;delete oldClient.phone;delete oldClient.address;delete oldClient.expenses;
 assert.equal((await req('PUT','/'+id,{...oldClient,amount:120000})).status,400);
 assert.equal((await req('PUT','/'+id,{...oldClient,status:'ready'})).status,200);
 let saved=(await (await req('GET','')).json()).orders[0];assert.deepEqual(saved.items,items);assert.equal(saved.address,'private');
 assert.equal((await req('PATCH','/'+id,{type:'pay',received:5000,expected:JSON.stringify(saved)})).status,200);
 saved=(await (await req('GET','')).json()).orders[0];assert.deepEqual(saved.items,items);assert.equal(saved.paid,55000);db.close();
});

test('Reset archives only this owner selected records, keeps physical rows and safely restores them',async()=>{
 const db=new DatabaseSync(':memory:');db.exec(readFileSync(new URL('../migrations/0001_orders.sql',import.meta.url),'utf8'));
 const DB={prepare(sql){const q=db.prepare(sql);return {bind(...p){return {all(){return {results:q.all(...p)}},run(){return q.run(...p)},first(){return q.get(...p)}}}}}};
 const env={DB,TAKTO_ALLOWED_IDS:'101,202'},a=createHandler(async s=>s||null);
 const req=(method,path,user,body,origin)=>a.fetch(new Request('https://example.test/api/orders'+path,{method,headers:{Authorization:user?'tma '+user:'','Content-Type':'application/json',...(origin?{Origin:origin}:{})},body:body?JSON.stringify(body):undefined}),env);
 const otherId='22345678-1234-1234-1234-123456789abc',newId='32345678-1234-1234-1234-123456789abc';
 const v1=order({...v,phone:'test',address:'test',expenses:[{name:'Материал',qty:1,unit:'шт',unitPrice:10}],items:[{name:'Фотобук A5',qty:1,unitPrice:119000}]});
 await req('PUT','/'+id,'101',v1);await req('PUT','/'+otherId,'202',{...v,id:otherId});
 assert.equal((await req('POST','/archive','',{ids:[id]})).status,401);
 assert.equal((await req('POST','/archive','101',{ids:[id]},'https://other.test')).status,403);
 assert.equal((await req('POST','/archive','101',{ids:[]})).status,400);
 const archiveRes=await req('POST','/archive','101',{ids:[id,otherId]});assert.equal(archiveRes.status,200);
 const result=await archiveRes.json();assert.equal(result.archived,1);assert.deepEqual(result.orders,[]);
 assert.equal(db.prepare('select count(*) as n from orders').get().n,2);
 assert.deepEqual((await (await req('GET','','202')).json()).orders,[order({...v,id:otherId})]);
 assert.deepEqual((await (await req('GET','/archive','202')).json()).batches,[]);
 const batch=(await (await req('GET','/archive','101')).json()).batches[0];assert.deepEqual(batch.orders,[v1]);assert.equal(batch.batch,result.batch);
 assert.equal((await req('PUT','/'+id,'101',{...v1,paid:2000})).status,409);
 assert.equal((await req('PATCH','/'+id,'101',{type:'advance',expected:JSON.stringify(v1)})).status,409);
 await req('DELETE','/'+id,'101');assert.equal(db.prepare('select count(*) as n from orders').get().n,2);
 const skipped=await req('POST','','101',{app:'takto-orders',version:1,orders:[v1]});assert.deepEqual((await skipped.json()).orders,[]);
 await req('PUT','/'+newId,'101',{...v,id:newId});const restored=await (await req('PUT','/archive','101',{batch:batch.batch})).json();assert.equal(restored.restored,1);assert.equal(restored.orders.length,2);assert.deepEqual(restored.orders.find(o=>o.id===id),v1);
 assert.deepEqual((await (await req('GET','/archive','101')).json()).batches,[]);assert.equal(db.prepare('select count(*) as n from orders').get().n,3);db.close();
});

test('Quick products use editable public prices and last used items, choosing the right row',async()=>{
 const {catalogPresets,presetChoices,presetTarget,recentPresets}=await import('../public/presets.mjs');
 assert.equal(catalogPresets.find(p=>p.id==='sweets-1-2').unitPrice,45000);
 const list=presetChoices([],'киндер'); assert.ok(list.some(p=>p.unitPrice===45000));
 assert.ok(presetChoices([],'Kinder').some(p=>p.unitPrice===45000));
 const rec=recentPresets([{...v,items:[{name:'Свой блокнот',qty:3,unitPrice:50000}]}]);assert.equal(rec[0].unitPrice,50000);
 assert.ok(presetChoices([{...v,items:[{name:'Свой блокнот',qty:3,unitPrice:50000}]}],'свой блокнот').length===1);
 assert.deepEqual(presetTarget([{name:'',qty:1,unitPrice:0,priceEmpty:true}],rec[0]),{type:'fill',index:0});
 assert.deepEqual(presetTarget([{name:'Свой блокнот',qty:1,unitPrice:50000,priceEmpty:false}],rec[0]),{type:'increment',index:0});
 assert.deepEqual(presetTarget([{name:'Свой блокнот',qty:1,unitPrice:55000,priceEmpty:false}],rec[0]),{type:'add'});
});
