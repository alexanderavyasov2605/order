import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {sweetsShopping,currentOrders,configureWebhook,webhookSecret,telegramWebhook,activateMenu,BOT_WEBHOOK,parsePriceCommand} from '../bot-menu.mjs';
import {createHandler} from '../worker.mjs';
const now=new Date('2026-12-28T14:00:00Z'),order=(items,extra={})=>({id:crypto.randomUUID(),title:items.map(x=>x.name).join(', '),items,amount:45000,paid:15000,client:'Private Client',phone:'+998123456789',address:'Private Address',ordered:'2026-12-28',due:'2026-12-29',status:'new',...extra});
const item=(name,qty=1)=>({name,qty,unitPrice:45000});
test('counts actual active structured quantities, separates 4/8 and cola, excludes ready, archived and cancellations; flags ambiguous',()=>{
 const o=[order([item('Kinder 4 порции',3),item('Киндер большой',2),item('Coca-Cola с персональной этикеткой',4),item('Сладкий сюрприз',2),item('Алёнка',2),item('Kinder',3),item('Киндер 24 порции'),item('Этикетка для Kinder 8 порций'),item('Киндер 4 шт',1),item('Фотобук')]),order([item('Kinder 8 порций',4)],{status:'ready'}),order([item('Kinder 4 порции',8)],{status:'done'}),order([item('Кола',9)],{status:'canceled'}),order([item('Кола',12)],{_archive:'x'}),order([item('Kinder 8 порций',100)],{paid:0})];
 const r=sweetsShopping(o);assert.equal(r.count.k4,5);assert.equal(r.count.k8,2);assert.equal(r.count.cola,6);assert.equal(r.count.alenka,2);assert.equal(r.unknown.length,3);const priced=sweetsShopping(o,{k4:11000,k8:21000});assert.equal(priced.budget,"97000");assert.deepEqual(priced.missingPrice,["cola","alenka"]);assert.match(priced.text,/Сумма по известным ценам/);assert.deepEqual(parsePriceCommand("/prices 11000 21000"),{k4:11000,k8:21000});assert.equal(parsePriceCommand("/prices 11 0"),null);assert.match(r.text,/без|вычти/);assert.ok(!r.text.includes('Private Client'));const cur=currentOrders(o,now);assert.match(cur,/Всего: 3/);assert.match(r.text,/Без оплаты исключено: 1/);assert.match(cur,/Готов/);assert.ok(!cur.includes('Private Address')&&!cur.includes('+998'));
});
test('webhook never replaces another integration; only expected URL, secret not returned',async()=>{
 const env={TAKTO_BOT_ID:'12345',TAKTO_BOT_TOKEN:'12345:'+'a'.repeat(30),TAKTO_ALLOWED_IDS:'101'};let calls=[];
 const mock=(url,opts)=>{const method=url.split('/').at(-1);calls.push({method,body:JSON.parse(opts.body)});return Response.json({ok:true,result:method==='getWebhookInfo'?{url:'https://other.example/webhook'}:true})};
 assert.equal((await configureWebhook(env,{send:mock})).conflict,true);assert.equal(calls.length,1);
 calls=[];const send=(url,opts)=>{const method=url.split('/').at(-1);calls.push({method,body:JSON.parse(opts.body)});return Response.json({ok:true,result:method==='getWebhookInfo'?{url:''}:true})};
 assert.equal((await configureWebhook(env,{send})).ok,true);assert.equal(calls[1].body.url,BOT_WEBHOOK);assert.match(calls[1].body.secret_token,/^[a-f0-9]{64}$/);assert.notEqual(calls[1].body.secret_token,env.TAKTO_BOT_TOKEN);assert.equal(calls[1].body.drop_pending_updates,false);
 assert.equal((await activateMenu(env,'202',send)).ok,false);assert.equal(calls.length,2);
});
test('forged requests denied, only private allowed owner can read own orders, duplicate ignored',async()=>{
 const db=new DatabaseSync(':memory:');db.exec('CREATE TABLE orders(owner TEXT,id TEXT,due TEXT,payload TEXT,PRIMARY KEY(owner,id))');
 for(const [owner,o] of [['101',order([item('Kinder 4 порции',3)])],['202',order([item('Kinder 8 порций',99)])]])db.prepare('INSERT INTO orders VALUES(?,?,?,?)').run(owner,o.id,o.due,JSON.stringify(o));
 const DB={prepare(q){const stmt=(p=[])=>({run(){return db.prepare(q).run(...p)},all(){return {results:db.prepare(q).all(...p)}},first(){return db.prepare(q).get(...p)}});return {...stmt(),bind(...p){return stmt(p)}}}};
 const env={DB,TAKTO_BOT_ID:'12345',TAKTO_BOT_TOKEN:'12345:'+'a'.repeat(30),TAKTO_ALLOWED_IDS:'101,202'},secret=await webhookSecret(env),json=(x,status=200)=>Response.json(x,{status}),calls=[];
 const send=async(url,opts)=>{calls.push(JSON.parse(opts.body));return Response.json({ok:true})};
 const req=(from,chat,type,id,header=secret,command='/sweets')=>new Request(BOT_WEBHOOK,{method:'POST',headers:{'X-Telegram-Bot-Api-Secret-Token':header},body:JSON.stringify({update_id:id,message:{from:{id:from},chat:{id:chat,type},text:command,date:Math.floor(+now/1000)}})});
 assert.equal((await telegramWebhook(req(101,101,'private',1,'wrong'),env,json,send,now)).status,403);
 await telegramWebhook(req(101,-5,'group',2),env,json,send,now);
 await telegramWebhook(req(303,303,'private',3),env,json,send,now);
 await telegramWebhook(req(101,202,'private',4),env,json,send,now);
 assert.equal(calls.length,0);
 await telegramWebhook(req(101,101,'private',5),env,json,send,now);assert.equal(calls.length,1);assert.equal(calls[0].chat_id,'101');assert.match(calls[0].text,/4 порции\): 3 шт/);assert.ok(!calls[0].text.includes('99'));assert.ok(calls[0].reply_markup.keyboard.length);
 await telegramWebhook(req(101,101,'private',5),env,json,send,now);assert.equal(calls.length,1);
 await telegramWebhook(req(202,202,'private',6),env,json,send,now);assert.match(calls[1].text,/8 порций\): 99 шт/);
 await telegramWebhook(req(101,101,'private',7,secret,'/prices 11000 21000'),env,json,send,now);assert.match(calls[2].text,/Цены обновлены/);
 await telegramWebhook(req(101,101,'private',8,secret,'/sweets'),env,json,send,now);assert.match(calls[3].text,/33[\s\u00a0]000 сум/);
 await telegramWebhook(req(202,202,'private',9,secret,'/sweets'),env,json,send,now);assert.match(calls[4].text,/цена не указана/);assert.ok(!calls[4].text.includes('21 000'));
 assert.equal((await createHandler(async()=>null).fetch(new Request(BOT_WEBHOOK,{method:'POST'}),env)).status,403);db.close()
});
