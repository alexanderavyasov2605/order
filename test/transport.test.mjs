import {test} from 'node:test';import assert from 'node:assert/strict';import {DatabaseSync} from 'node:sqlite';import {createHandler} from '../worker.mjs';import {requestApi,desktopPlatform,configureTransport,connectionMode} from '../public/transport.mjs';
test('Desktop uses simple same-origin POST; GET fallback only; writes not silently retried',async()=>{
 configureTransport('auto');const tg={platform:'tdesktop',initData:'test-signature'},calls=[];
 const send=async(path,opts)=>{calls.push({path,opts});return Response.json({ok:true})};
 assert.ok(desktopPlatform(tg));assert.equal(desktopPlatform({platform:'ios'},'iPhone'),false);
 await requestApi('/api/orders',{method:'PUT',body:{title:'test'}},tg,send);
 assert.equal(calls[0].path,'/api/bridge');assert.equal(calls[0].opts.method,'POST');assert.equal(calls[0].opts.headers.Authorization,undefined);assert.deepEqual(JSON.parse(calls[0].opts.body),{path:'/api/orders',method:'PUT',initData:'test-signature',body:{title:'test'}});
 let n=0;await requestApi('/api/orders',{},tg,async(path)=>{n++;if(path==='/api/bridge')throw Error('network');return Response.json({ok:true})});assert.equal(n,2);assert.equal(connectionMode(tg),'standard');
 n=0;await assert.rejects(()=>requestApi('/api/orders',{method:'PATCH',body:{}},tg,async()=>{n++;throw Error('lost response')}),/Нет связи/);assert.equal(n,1);assert.equal(connectionMode(tg),'compatible');configureTransport('auto');
});
test('Bridge authenticates identical session, preserves owner, validates route and origin',async()=>{
 const db=new DatabaseSync(':memory:');db.exec('CREATE TABLE orders(owner TEXT,id TEXT,due TEXT,payload TEXT,PRIMARY KEY(owner,id))');
 const DB={prepare(q){const stmt=(p=[])=>({run(){return db.prepare(q).run(...p)},all(){return {results:db.prepare(q).all(...p)}},first(){return db.prepare(q).get(...p)}});return {...stmt(),bind(...p){return stmt(p)}}}};
 const env={DB,TAKTO_ALLOWED_IDS:'101,202'},handler=createHandler(async x=>x==='signed-user-101'?'101':x==='signed-user-202'?'202':null);
 const id=crypto.randomUUID(),o={id,title:'Тест',client:'',note:'',ordered:'2026-12-28',due:'2026-12-29',amount:1000,paid:0,status:'new'};
 const req=(path,method,initData,body=null,extra={})=>handler.fetch(new Request('https://example.com/api/bridge',{method:'POST',headers:{'Content-Type':'text/plain;charset=UTF-8',...extra},body:JSON.stringify({path,method,initData,body})}),env);
 assert.equal((await req('/api/orders/'+id,'PUT','signed-user-101',{...o,expected:null})).status,200);
 assert.equal((await (await req('/api/orders','GET','signed-user-101')).json()).orders.length,1);assert.deepEqual((await (await req('/api/orders','GET','signed-user-202')).json()).orders,[]);
 assert.equal((await req('/api/orders','GET','bad')).status,401);assert.equal((await req('https://evil.com/api/orders','GET','signed-user-101')).status,404);assert.equal((await req('/api/bridge','POST','signed-user-101')).status,404);assert.equal((await req('/api/orders','GET','signed-user-101',null,{Origin:'https://evil.com'})).status,403);
 const saved=(await (await req('/api/orders','GET','signed-user-101')).json()).orders[0];assert.equal((await req('/api/orders/'+id,'PATCH','signed-user-101',{type:'stage',stage:'printing',expected:JSON.stringify(saved)})).status,200);assert.equal((await (await req('/api/orders','GET','signed-user-101')).json()).orders[0].stage,'printing');db.close();
});
