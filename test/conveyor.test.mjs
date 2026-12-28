import {test} from 'node:test';import assert from 'node:assert/strict';import {DatabaseSync} from 'node:sqlite';
import {stageOf,normalizeStage,moveStage,nextStage,stageLanes,printGroups} from '../public/conveyor-model.mjs';
import {order,quickChange} from '../public/model.mjs';import {createHandler} from '../worker.mjs';
const id=crypto.randomUUID(),base={id,title:'Kinder 8',client:'Тест',note:'',ordered:'2026-12-28',due:'2026-12-29',amount:45000,paid:0,status:'new'};
test('Production stages and print groups preserve legacy status and avoid fabricated history',()=>{
 assert.equal(stageOf({status:'progress'}),'unknown');assert.equal(normalizeStage('ready','printing'),null);assert.throws(()=>normalizeStage('progress','nonsense'));assert.equal(moveStage(base,'design').stage,'design');assert.equal(nextStage({status:'progress',stage:'packaging'}),'ready');assert.deepEqual(moveStage({status:'progress',stage:'printing',id:'a'},'ready'),{status:'ready',id:'a'});assert.throws(()=>moveStage({status:'done'},'design'));
 const rows=[{...base,id:'1',status:'progress',stage:'printing',items:[{name:'Kinder 8',qty:2}]},{...base,id:'2',status:'progress',stage:'printing',items:[{name:'kinder 8',qty:3},{name:'Kinder 4',qty:1}]},{...base,id:'3',status:'progress',stage:'printing',_archive:'batch'}];assert.equal(printGroups(rows).find(g=>g.key==='kinder 8').qty,5);assert.equal(stageLanes(rows).printing.length,2);
});
test('Stage persists, source preserved on old editor, canonical payment + print history does not block CAS',async()=>{
 const db=new DatabaseSync(':memory:');db.exec('CREATE TABLE orders(owner TEXT,id TEXT,due TEXT,payload TEXT,PRIMARY KEY(owner,id))');
 const DB={prepare(q){const stmt=(p=[])=>({run(){return db.prepare(q).run(...p)},all(){return {results:db.prepare(q).all(...p)}},first(){return db.prepare(q).get(...p)}});return {...stmt(),bind(...p){return stmt(p)}}}};
 const env={DB,TAKTO_ALLOWED_IDS:'101,202'},h=createHandler(async x=>x||null);
 const req=(method,owner,body)=>h.fetch(new Request('https://example.com/api/orders/'+id,{method,headers:{Authorization:'tma '+owner,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined}),env);
 let start=order({...base,source:'Instagram · органика'});assert.equal((await req('PUT','101',start)).status,200);
 let moved=await (await req('PATCH','101',{type:'stage',stage:'printing',expected:JSON.stringify(start)})).json();assert.equal(moved.order.stage,'printing');
 const old={...base,status:'progress'};let update=await (await req('PUT','101',old)).json();assert.equal(update.order.stage,'printing');assert.equal(update.order.source,'Instagram · органика');
 assert.equal((await req('PATCH','202',{type:'stage',stage:'ready',expected:JSON.stringify(update.order)})).status,404);
 const payment=await (await req('PATCH','101',{type:'pay',received:10000,date:'2026-12-28',expected:JSON.stringify(order(update.order))})).json();assert.equal(payment.order.stage,'printing');
 const share={batchId:crypto.randomUUID(),materialId:crypto.randomUUID(),name:'Бумага',unit:'лист',qty:.333,cost:300,at:new Date().toISOString()};
 const o=order({...payment.order,printShares:[share]});db.prepare('UPDATE orders SET payload=? WHERE owner=? AND id=?').run(JSON.stringify({...o,paymentEvents:o.paymentEvents}),'101',id);
 const next=await req('PATCH','101',{type:'stage',stage:'ready',expected:JSON.stringify(order(o))});assert.equal(next.status,200);const saved=(await next.json()).order;assert.equal(saved.status,'ready');assert.equal(saved.stage,undefined);assert.deepEqual(saved.printShares,[share]);assert.equal(saved.paid,10000);db.close();
});
