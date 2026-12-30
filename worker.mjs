import {telegramWebhook,maintainBotMenu} from './bot-menu.mjs';
import {reportRoute,runDailyReports} from './report-worker.mjs';
import {printRoute} from './print-worker.mjs';
import {recipeRoute} from './recipe-worker.mjs';
import {cashRoute} from './cash-worker.mjs';
import {withPayment,undatedPaid} from './public/cash-model.mjs';
import {suppliersRoute} from './suppliers-worker.mjs';
import {stockRoute} from './stock-worker.mjs';
import {order,idPattern,quickChange,readBackup,isArchived,archiveBatch,archivePattern,archiveIds,groupArchives} from './public/model.mjs';
const keyHex='e7bf03a2fa4602af4580703d88dda5bb59f32ed8b02a56c187fe7d34caed242d';
const prodKey=Uint8Array.from(keyHex.match(/../g),x=>parseInt(x,16));
const enc=new TextEncoder();
const numeric=/^[1-9]\d{0,15}$/;
export async function tgUser(data,botId,pub=prodKey,now=Date.now()){
 if(!numeric.test(botId??'')||!data||data.length>12288)return null;
 try{
  const fields=new URLSearchParams(data);
  if(new Set(fields.keys()).size!==[...fields].length)return null;
  const signature=fields.get('signature')??'';
  const auth=fields.get('auth_date')??'';
  if(!/^[A-Za-z0-9_-]{86}(==)?$/.test(signature)||!/^\d{10}$/.test(auth))return null;
  const age=Math.floor(now/1000)-Number(auth);if(age< -60||age>43200)return null;
  const body=[...fields].filter(([k])=>k!=='hash'&&k!=='signature').sort(([a],[b])=>a<b?-1:a>b?1:0).map(([k,v])=>k+'='+v).join('\n');
  const bytes=Uint8Array.from(atob(signature.replace(/=+$/,'').replace(/-/g,'+').replace(/_/g,'/')+'=='),x=>x.charCodeAt(0));
  const key=await crypto.subtle.importKey('raw',pub,'Ed25519',false,['verify']);
  if(!await crypto.subtle.verify('Ed25519',key,bytes,enc.encode(botId+':WebAppData\n'+body)))return null;
  const user=JSON.parse(fields.get('user')||'null');
  return Number.isSafeInteger(user?.id)&&user.id>0?String(user.id):null;
 } catch{return null;}
}
const json=(obj,status=200)=>Response.json(obj,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
export function createHandler(verify=tgUser){
 const dispatch=async(req,env,bridgeInit=null)=>{
  const u=new URL(req.url);
  if(u.pathname==='/api/telegram-webhook')return bridgeInit===null?telegramWebhook(req,env,json):json({error:'Недоступно.'},404);
  if(u.pathname==='/api/bridge'){
   if(req.method!=='POST')return json({error:'Операция недоступна.'},405);
   if(req.headers.get('Origin')&&req.headers.get('Origin')!==u.origin)return json({error:'Запрос отклонён.'},403);
   if(!req.headers.get('Content-Type')?.toLowerCase().startsWith('text/plain'))return json({error:'Неверный формат.'},415);
   let payload;try{
    const raw=await req.text();if(raw.length>4200000)return json({error:'Запрос слишком большой.'},413);
    payload=JSON.parse(raw);if(!payload||typeof payload.initData!=='string'||payload.initData.length>12288||typeof payload.path!=='string'||!['GET','PUT','POST','PATCH','DELETE'].includes(payload.method))throw Error();
   }catch{return json({error:'Некорректный запрос.'},400)}
   // Only our internal API paths, never arbitrary URLs, user-supplied host, or another bridge.
   const match=payload.path.match(/^\/api\/(orders|stock|cash|recipes|production|print-batch|report|daily-summary|suppliers)(?:\/([a-f0-9-]{36}|archive))?$/);
   if(!match||(match[2]&&match[2]!=='archive'&&!idPattern.test(match[2]))||(match[2]==='archive'&&match[1]!=='orders'))return json({error:'Не найдено.'},404);
   try{
    const h=new Headers({'Content-Type':'application/json'});const origin=req.headers.get('Origin');if(origin)h.set('Origin',origin);
    const input=new Request(new URL(payload.path,u.origin),{method:payload.method,headers:h,body:payload.method==='GET'||payload.method==='DELETE'||payload.body==null?undefined:JSON.stringify(payload.body)});
    return await dispatch(input,env,payload.initData);
   }catch{return json({error:'Не удалось обработать запрос.'},503)}
  }
  if(!u.pathname.startsWith('/api/')){
   const a=await env.ASSETS.fetch(req);const h=new Headers(a.headers);
   h.set('X-Content-Type-Options','nosniff');h.set('Referrer-Policy','no-referrer');
   h.set('Content-Security-Policy',"default-src 'self'; script-src 'self' https://telegram.org; style-src 'self' 'unsafe-inline'; img-src 'self' data:; base-uri 'none'; form-action 'none'; object-src 'none'");
   return new Response(a.body,{status:a.status,headers:h});
  }
  const path=u.pathname.split('/');if(!['orders','stock','cash','recipes','production','print-batch','report','daily-summary','suppliers'].includes(path[2])||path.length>4||(path.length===4&&!(path[2]==='orders'&&path[3]==='archive')&&!idPattern.test(path[3])))return json({error:'Не найдено.'},404);
  const a=req.headers.get('Authorization')??'', owner=await verify(bridgeInit!==null?bridgeInit:(a.startsWith('tma ')?a.slice(4):''),env.TAKTO_BOT_ID);
  if(!owner)return json({error:'Сессия Telegram недействительна. Закрой и заново открой кабинет кнопкой бота.'},401);
  const allow=(env.TAKTO_ALLOWED_IDS??'').split(',').map(x=>x.trim()).filter(x=>numeric.test(x));
  if(!allow.includes(owner))return json({error:'Нет доступа. Твой Telegram ID: '+owner+'. Добавь его в TAKTO_ALLOWED_IDS.'},403);
  const id=path[3];
  if(['report','daily-summary'].includes(path[2]))return id?json({error:'Не найдено.'},404):reportRoute(req,env,owner,json);
  if(path[2]==='suppliers')return suppliersRoute(req,env,owner,id,json);
  if(path[2]==='stock')return stockRoute(req,env,owner,id,json);
  if(path[2]==='cash')return cashRoute(req,env,owner,id,json);
  if(path[2]==='print-batch')return printRoute(req,env,owner,id,json);
  if(['recipes','production'].includes(path[2]))return recipeRoute(req,env,owner,path[2],id,json);
  const visibleSql="SELECT payload FROM orders WHERE owner = ? AND COALESCE(json_extract(payload,'$._archive'),'')='' ORDER BY due,id";
  const visible=async()=>{const rows=await env.DB.prepare(visibleSql).bind(owner).all();return rows.results.map(x=>JSON.parse(x.payload));};
  if(id==='archive'){
   if(req.method==='GET'){
    try{const rows=await env.DB.prepare("SELECT payload FROM orders WHERE owner=? AND COALESCE(json_extract(payload,'$._archive'),'')<>'' ORDER BY due,id").bind(owner).all();return json({batches:groupArchives(rows.results.map(x=>JSON.parse(x.payload)))});}
    catch{return json({error:'Не удалось открыть архив.'},503);}
   }
   if(req.method!=='POST'&&req.method!=='PUT')return json({error:'Операция недоступна.'},405);
   if(req.headers.get('Origin')&&req.headers.get('Origin')!==u.origin)return json({error:'Запрос отклонён.'},403);
   let data;try{if(!req.headers.get('Content-Type')?.includes('application/json'))return json({error:'Неверный формат.'},415);const raw=await req.text();if(raw.length>100000)return json({error:'Запрос слишком большой.'},413);data=JSON.parse(raw);if(!data||typeof data!=='object')throw Error('Неверная команда.');}
   catch{return json({error:'Неверная команда.'},400);}
   if(req.method==='POST'){
    let ids;try{ids=archiveIds(data.ids);}catch(e){return json({error:e.message},400);}
    try{
     const batch=archiveBatch();
     // Only this authenticated owner's exact selected active records. No row is removed.
     const r=await env.DB.prepare("UPDATE orders SET payload=json_set(payload,'$._archive',?) WHERE owner=? AND COALESCE(json_extract(payload,'$._archive'),'')='' AND id IN (SELECT value FROM json_each(?))").bind(batch,owner,JSON.stringify(ids)).run();
     return json({batch,archived:r.meta?.changes??r.changes??0,orders:await visible()});
    }catch{return json({error:'Не удалось подтвердить архивирование. Обнови экран и проверь архив.'},503);}
   }
   if(typeof data.batch!=='string'||!archivePattern.test(data.batch))return json({error:'Неверный номер архива.'},400);
   try{const r=await env.DB.prepare("UPDATE orders SET payload=json_remove(payload,'$._archive') WHERE owner=? AND json_extract(payload,'$._archive')=?").bind(owner,data.batch).run();
    return json({restored:r.meta?.changes??r.changes??0,orders:await visible()});
   }catch{return json({error:'Не удалось восстановить архив. Обнови список.'},503);}
  }
  if(req.method==='GET'&&!id){
   try{return json({orders:await visible()});}
   catch{return json({error:'Не удалось открыть базу заказов. Проверь подключение и миграцию D1.'},503);}
  }
  if(req.method==='POST'&&!id){
   if(req.headers.get('Origin')&&req.headers.get('Origin')!==u.origin)return json({error:'Запрос отклонён.'},403);
   let v;try{const raw=await req.text();if(raw.length>4000000)return json({error:'Файл копии слишком большой.'},413);v=readBackup(JSON.parse(raw));}
   catch(e){return json({error:e instanceof SyntaxError?'Неверный формат копии.':e.message},400);}
   try{await env.DB.prepare("INSERT OR IGNORE INTO orders (owner,id,due,payload) SELECT ?,json_extract(value,'$.id'),json_extract(value,'$.due'),value FROM json_each(?)").bind(owner,JSON.stringify(v)).run();
    return json({orders:await visible()});}
   catch{return json({error:'Не удалось подтвердить импорт. Обнови список перед повтором.'},503);}
  }
  if(req.method==='PATCH'&&id){
   if(req.headers.get('Origin')&&req.headers.get('Origin')!==u.origin)return json({error:'Запрос отклонён.'},403);
   let patch;try{const raw=await req.text();if(raw.length>50000)return json({error:'Запрос слишком длинный.'},413);patch=JSON.parse(raw);}
   catch{return json({error:'Некорректная операция.'},400);}
   if(!patch||typeof patch.expected!=='string')return json({error:'Некорректная операция.'},400);
   try{
    const row=await env.DB.prepare('SELECT payload FROM orders WHERE owner=? AND id=?').bind(owner,id).first();
    if(!row)return json({error:'Заказ не найден.'},404);
    const stored=JSON.parse(row.payload);if(isArchived(stored))return json({error:'Заказ в архиве. Сначала восстанови его.'},409);
    const previous=order(stored);
    if(JSON.stringify(previous)!==patch.expected)return json({error:'Заказ изменился. Обнови страницу.'},409);
    let next;try{if(patch.type==='allocate'){next=order(withPayment(previous,previous,{date:patch.date,allocate:patch.received}));}else{next=quickChange(previous,patch);next=order(withPayment(previous,next,{date:patch.type==='pay'?patch.date:''}));}}catch(e){return json({error:e.message},400);}
    const saved=await env.DB.prepare('UPDATE orders SET payload=? WHERE owner=? AND id=? AND payload=? RETURNING payload').bind(JSON.stringify(next),owner,id,row.payload).first();
    if(!saved)return json({error:'Заказ изменился. Обнови страницу.'},409);
    return json({order:next});
   } catch{return json({error:'Не удалось подтвердить изменение. Проверь заказ перед повтором.'},503);}
  }
  if(req.method==='PUT'&&id){
   if(req.headers.get('Origin')&&req.headers.get('Origin')!==u.origin)return json({error:'Запрос отклонён.'},403);
   let raw;try{if(!req.headers.get('Content-Type')?.includes('application/json'))return json({error:'Неверный формат.'},415);const str=await req.text();if(str.length>50000)return json({error:'Заказ слишком длинный.'},413);raw=JSON.parse(str);if(!raw||typeof raw!=='object'||raw.id!==id)throw Error('Некорректный номер заказа.');}
   catch(e){return json({error:e instanceof SyntaxError?'Некорректный заказ.':e.message},400);}
   try{
    const row=await env.DB.prepare('SELECT payload FROM orders WHERE owner=? AND id=?').bind(owner,id).first();
    let previous=row?JSON.parse(row.payload):null;
    if(isArchived(previous))return json({error:'Заказ в архиве. Сначала восстанови его.'},409);
    if(Object.hasOwn(raw,'expected')&&raw.expected!==null&&(!previous||raw.expected!==JSON.stringify(order(previous))))return json({error:'Заказ изменился. Обнови список и открой заново.'},409);
    if(Object.hasOwn(raw,'expected')&&raw.expected===null&&previous)return json({error:'Такой заказ уже существует. Обнови список.'},409);
    // An older installed client does not know these fields; never erase them implicitly.
    if(previous)for(const key of ['phone','address','expenses','items','stage','source'])if(!Object.hasOwn(raw,key)&&Object.hasOwn(previous,key))raw[key]=previous[key];
    let v;try{delete raw.paymentEvents;delete raw.printShares;if(previous?.printShares)raw.printShares=previous.printShares;v=order(raw);v=order(withPayment(previous,v,{date:raw.paymentDate}));}catch(e){return json({error:e.message},400);}
    let saved;
    if(row)saved=await env.DB.prepare('UPDATE orders SET due=?,payload=? WHERE owner=? AND id=? AND payload=? RETURNING payload').bind(v.due,JSON.stringify(v),owner,id,row.payload).first();
    else saved=await env.DB.prepare('INSERT OR IGNORE INTO orders (owner,id,due,payload) VALUES (?,?,?,?) RETURNING payload').bind(owner,id,v.due,JSON.stringify(v)).first();
    if(!saved)return json({error:'Заказ изменился. Обнови список и открой заново.'},409);
    return json({order:v});
   }catch{return json({error:'Не удалось сохранить заказ в D1.'},503);}
  }
  if(req.method==='DELETE'&&id){
   if(req.headers.get('Origin')&&req.headers.get('Origin')!==u.origin)return json({error:'Запрос отклонён.'},403);
   try{const existing=await env.DB.prepare('SELECT payload FROM orders WHERE owner=? AND id=?').bind(owner,id).first();
    if(existing){const v=JSON.parse(existing.payload);if(!isArchived(v)&&(v.paymentEvents?.length||v.printShares?.length))return json({error:'Заказ связан с кассой или складом. Сохрани историю: перенеси в архив вместо удаления.'},409);}
    await env.DB.prepare("DELETE FROM orders WHERE owner = ? AND id = ? AND COALESCE(json_extract(payload,'$._archive'),'')='' AND COALESCE(json_array_length(json_extract(payload,'$.paymentEvents')),0)=0 AND COALESCE(json_array_length(json_extract(payload,'$.printShares')),0)=0").bind(owner,id).run();return json({ok:true});}
   catch{return json({error:'Не удалось удалить заказ из D1.'},503);}
  }
  return json({error:'Операция недоступна.'},405);
 };
 return {fetch(req,env){return dispatch(req,env)}};
}
export default {...createHandler(),async scheduled(controller,env){await Promise.allSettled([runDailyReports(controller,env),maintainBotMenu(env)])}};
