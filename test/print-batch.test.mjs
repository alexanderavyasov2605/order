import {test} from 'node:test';import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {splitPrint} from '../public/print-model.mjs';
import {stockChange} from '../public/stock-model.mjs';
import {printRoute} from '../print-worker.mjs';
import {recipeRoute} from '../recipe-worker.mjs';
import {estimateCost,order} from '../public/model.mjs';
const id=()=>crypto.randomUUID();
test('One physical sheet splits exact quantity and immutable cost into orders',()=>{
 const shares=[1,1,1].map(weight=>({orderId:id(),weight}));
 const a=splitPrint(1,900,shares);assert.deepEqual(a.map(s=>s.cost),[300,300,300]);assert.equal(a.reduce((n,s)=>n+Math.round(s.qty*1000),0),1000);
 const b=splitPrint(1,100,shares.map((s,i)=>({...s,weight:i+1})));assert.equal(b.reduce((n,s)=>n+s.cost,0),100);assert.deepEqual(b.map(s=>s.cost),[17,33,50]);
 assert.throws(()=>splitPrint(1,900,[shares[0],shares[0]]));
});
test('Shared printing is atomic, owner-only, does not double debit or duplicate estimated paper cost',async()=>{
 const sql=new DatabaseSync(':memory:');sql.exec('CREATE TABLE orders(owner TEXT,id TEXT,due TEXT,payload TEXT,PRIMARY KEY(owner,id))');
 let race=null;const DB={prepare(query){const st=(p=[])=>({query,run(){return sql.prepare(query).run(...p)},all(){return {results:sql.prepare(query).all(...p)}},first(){return sql.prepare(query).get(...p)}});return {...st(),bind(...p){return st(p)}}},async batch(stmts){if(race&&stmts[0].query.startsWith('INSERT INTO takto_print_batches')){const f=race;race=null;f()}sql.exec('BEGIN');try{const out=stmts.map(s=>s.run());sql.exec('COMMIT');return out}catch(e){sql.exec('ROLLBACK');throw e}}};
 const env={DB},json=(x,status=200)=>Response.json(x,{status});
 const req=(method,key,owner,body)=>printRoute(new Request('https://example.test/api/print-batch'+(key?'/'+key:''),{method,headers:{'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined}),env,owner,key,json);
 assert.equal((await req('GET',null,'101')).status,200);
 const m=stockChange(null,{id:id(),opId:id(),type:'create',expected:null,name:'Бумага',category:'Бумага и картон',unit:'лист',qty:10,minimum:2,unitPrice:900});
 sql.prepare('INSERT INTO takto_stock(owner,id,payload) VALUES(?,?,?)').run('101',m.id,JSON.stringify(m));
 const make=()=>order({id:id(),title:'Kinder',client:'Тест',note:'',ordered:'2026-12-28',due:'2026-12-29',status:'ready',amount:45000,paid:0,expenses:[{name:'Бумага',qty:1,unit:'лист',unitPrice:900},{name:'Шоколад',qty:1,unit:'шт',unitPrice:20000}]});
 const orders=[make(),make(),make()];orders.forEach(o=>sql.prepare('INSERT INTO orders VALUES(?,?,?,?)').run('101',o.id,o.due,JSON.stringify(o)));
 const readM=()=>JSON.parse(sql.prepare('SELECT payload FROM takto_stock WHERE owner=? AND id=?').get('101',m.id).payload);
 const readO=o=>JSON.parse(sql.prepare('SELECT payload FROM orders WHERE owner=? AND id=?').get('101',o.id).payload);
 const batchId=id(),body={id:batchId,materialId:m.id,qty:1,expectedRevision:m.revision,shares:orders.map(o=>({orderId:o.id,weight:1}))};
 assert.equal((await req('PUT',batchId,'202',body)).status,404);
 // Concurrent order edit races the commit. Nothing is deducted.
 race=()=>sql.prepare('UPDATE orders SET payload=? WHERE owner=? AND id=?').run(JSON.stringify({...orders[0],note:'updated'}),'101',orders[0].id);
 assert.equal((await req('PUT',batchId,'101',body)).status,409);assert.equal(readM().qty,10);assert.equal(readO(orders[1]).printShares,undefined);
 assert.equal((await req('PUT',batchId,'101',body)).status,200);assert.equal(readM().qty,9);
 for(const o of orders){const saved=readO(o);assert.equal(saved.printShares[0].cost,300);assert.equal(estimateCost(saved),20300);}
 assert.equal((await req('PUT',batchId,'101',body)).status,200);assert.equal(readM().qty,9);
 const rp=(method,area,key,body)=>recipeRoute(new Request('https://example.test/api/'+area+(key?'/'+key:''),{method,headers:{'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined}),env,'101',area,key,json);
 const rid=id();assert.equal((await rp('PUT','recipes',rid,{id:rid,expected:null,name:'Kinder',lines:[{materialId:m.id,qty:1}]})).status,200);
 const plan=(await (await rp('GET','production',orders[0].id)).json()).plan;assert.equal(plan.lines.length,0);assert.equal(plan.sharedCost,300);assert.equal(plan.canConsume,true);
 assert.equal((await rp('POST','production',orders[0].id,{fingerprint:plan.fingerprint})).status,200);assert.equal(readM().qty,9);
 const x=id();assert.equal((await req('PUT',x,'101',{...body,id:x,expectedRevision:readM().revision})).status,409);assert.equal(readM().qty,9);sql.close();
});
