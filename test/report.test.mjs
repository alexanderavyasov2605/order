import {test} from 'node:test';import assert from 'node:assert/strict';import {DatabaseSync} from 'node:sqlite';import {dailyReport,reportHour,reportSettings} from '../public/report-model.mjs';import {reportRoute,runDailyReports} from '../report-worker.mjs';
const order=(id,extras={})=>({id,title:'Kinder',client:'Private Name',phone:'+998901234567',ordered:'2026-12-28',due:'2026-12-29',amount:45000,paid:20000,status:'new',paymentEvents:[{id:crypto.randomUUID(),date:'2026-12-28',amount:20000,kind:'payment'}],...extras});
const now=new Date('2026-12-28T16:00:00Z'),a=order(crypto.randomUUID());
test('Tashkent report day and hour, actual cash, due and low stock; no private contact details',()=>{
 assert.equal(reportHour(now),21);assert.deepEqual(reportSettings({enabled:true,hour:21}),{enabled:true,hour:21});assert.throws(()=>reportSettings({enabled:true,hour:24}));
 const r=dailyReport([a,order(crypto.randomUUID(),{paid:1000,paymentEvents:[],due:'2026-12-27'}),order(crypto.randomUUID(),{_archive:'batch'})],[{date:'2026-12-28',amount:3000},{date:'2026-12-28',amount:5000,voidedAt:'x'}],[{name:'Бумага',qty:2,minimum:5,unit:'лист'}],now);
 assert.equal(r.net,17000);assert.equal(r.tomorrow,1);assert.equal(r.late,1);assert.equal(r.low,1);assert.match(r.text,/Оплаты без даты/);assert.ok(!r.text.includes('Private Name')&&!r.text.includes('+998901234567'));
});
test('Bot report opt-in, verified owner only, one daily send, no secret or chat override',async()=>{
 const db=new DatabaseSync(':memory:');db.exec('CREATE TABLE orders(owner TEXT,id TEXT,due TEXT,payload TEXT,PRIMARY KEY(owner,id))');
 db.prepare('INSERT INTO orders VALUES(?,?,?,?)').run('101',a.id,a.due,JSON.stringify(a));
 const DB={prepare(q){const stmt=(p=[])=>({run(){return db.prepare(q).run(...p)},all(){return {results:db.prepare(q).all(...p)}},first(){return db.prepare(q).get(...p)}});return {...stmt(),bind(...p){return stmt(p)}}},async batch(stmts){db.exec('BEGIN');try{const v=stmts.map(s=>s.run());db.exec('COMMIT');return v}catch(e){db.exec('ROLLBACK');throw e}}};
 const env={DB,TAKTO_ALLOWED_IDS:'101,202',TAKTO_BOT_ID:'12345'},json=(x,status=200)=>Response.json(x,{status}),calls=[];
 const send=async(url,opts)=>{calls.push(JSON.parse(opts.body));return Response.json({ok:true})};
 const req=(method,owner,body)=>reportRoute(new Request('https://example.com/api/report',{method,headers:{'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined}),env,owner,json,send,now);
 assert.equal((await (await req('GET','101')).json()).configured,false);assert.equal((await req('PUT','101',{enabled:true,hour:21})).status,409);
 env.TAKTO_BOT_TOKEN='12345:'+'a'.repeat(30);
 assert.equal((await req('PUT','101',{enabled:true,hour:21,chat_id:'202'})).status,200);
 assert.equal((await req('PUT','202',{enabled:true,hour:20})).status,200);
 assert.equal((await runDailyReports({scheduledTime:+now},env,send)).sent,1);assert.equal(calls[0].chat_id,'101');assert.equal((await runDailyReports({scheduledTime:+now},env,send)).sent,0);
 assert.equal((await req('POST','101',{chat_id:'202'})).status,200);assert.equal(calls[1].chat_id,'101');
 assert.equal((await req('PUT','101',{enabled:false,hour:21})).status,200);
 assert.equal((await runDailyReports({scheduledTime:+new Date('2026-12-29T16:00:00Z')},env,send)).sent,0);
 const state=await (await req('GET','101')).json();assert.equal(state.last.status,'sent');assert.ok(!JSON.stringify(state).includes(env.TAKTO_BOT_TOKEN));db.close();
});
