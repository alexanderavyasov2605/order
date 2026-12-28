import {active,byDue,itemsOf,orderNumber,today} from './public/model.mjs';

export const BOT_WEBHOOK='https://order.alexander-avyasov.workers.dev/api/telegram-webhook';
const menu={keyboard:[[{text:'📦 Текущие заказы'},{text:'🛒 Закупка сладостей'}],[{text:'💵 Цены закупки'}]],resize_keyboard:true,is_persistent:true};
const numeric=/^[1-9]\d{0,15}$/;
const allow=env=>new Set(String(env.TAKTO_ALLOWED_IDS??'').split(',').map(s=>s.trim()).filter(s=>numeric.test(s)));
const token=env=>typeof env.TAKTO_BOT_TOKEN==='string'&&/^[1-9]\d{0,15}:[A-Za-z0-9_-]{20,100}$/.test(env.TAKTO_BOT_TOKEN)&&env.TAKTO_BOT_TOKEN.split(':')[0]===String(env.TAKTO_BOT_ID)?env.TAKTO_BOT_TOKEN:null;
const safe=(s,n=120)=>String(s??'').replace(/[\r\n\t]/g,' ').trim().slice(0,n);
const qty=r=>Number.isSafeInteger(r.qty)&&r.qty>0?r.qty:1;
const norm=s=>safe(s,200).toLowerCase().replace(/ё/g,'е').replace(/[–—−]/g,'-');
const rows=o=>itemsOf(o).filter(r=>safe(r.name));
const opened=orders=>orders.filter(o=>!o._archive&&active(o)).sort(byDue);
const date=s=>String(s??'').split('-').reverse().join('.');
const status={new:'Принят',progress:'В работе',ready:'Готов'};
export function currentOrders(orders,now=new Date()){
 const list=opened(orders),day=today(now),late=list.filter(o=>o.status!=='ready'&&o.due<day).length;
 const lines=['TAKTO. | Текущие заказы', 'Всего: '+list.length+' · на сегодня: '+list.filter(o=>o.due===day).length+' · просрочено: '+late,''];
 if(!list.length)lines.push('Активных заказов нет.');
 for(const o of list.slice(0,45)){
  const label=o.status==='ready'?'✅':o.due<day?'🔴':o.due===day?'🟡':'•';
  lines.push(label+' '+orderNumber(o.id)+' · '+date(o.due)+' · '+(status[o.status]??'В работе'));
  lines.push('  '+rows(o).map(r=>safe(r.name,85)+' × '+qty(r)).join('; ').slice(0,350));
 }
 if(list.length>45)lines.push('Ещё '+(list.length-45)+' заказов в кабинете.');
 return lines.join('\n');
}
const labels={k4:'Kinder маленький (4 порции)',k8:'Kinder большой (8 порций)',cola:'Coca-Cola',alenka:'Алёнка',barni:'Барни',juice:'Сок',mojito:'Мохито',choco:'Другой шоколад',other:'Другие сладости'};
function classify(name){
 const n=norm(name);
 if(n.startsWith('уточнить товар:'))return null;
 // Do not assume a printed label alone also includes a food product.
 if(/^(?:наклейк|этикетк|оберт|обложк|стикер|макет)/.test(n)||/только (?:этикетк|наклейк|оберт)/.test(n))return {};
 // Known catalog gift-set recipes (exact title or canonical description).
 if(/^сладкий сюрприз(?:[: ,—-]|$)/.test(n))return {k4:1,cola:1};
 if(/^для двоих(?:[: ,—-]|$)/.test(n))return {k8:1,cola:1};
 if(/^детский(?:[: ,—-]|$)/.test(n)&&(!/детский (?:альбом|блокнот|календарь|товар)/.test(n))&&(/^детский$/.test(n)||/раскраск|киндер|kinder|стикерпак/.test(n)))return {k4:1};
 const k=/kinder|киндер/.test(n),c=/coca[ -]?cola|кока[ -]?кола|\bcola\b|кола|колу/.test(n);
 const al=/аленк/.test(n),ba=/барни|barni/.test(n),j=/(?:^|[^а-я])сок(?:$|[^а-я])/.test(n),mo=/мохито|mojito/.test(n);
 const x={};
 if(k){
  const small=/(?:^|\D)4\s*(?:порц|$)|\bt4\b|50\s*г|маленьк|малый|мал\.?\s*(?:киндер|kinder)|(?:киндер|kinder)\s*мал\.?/.test(n);
  const big=/(?:^|\D)8\s*(?:порц|$)|\bt8\b|100\s*г|больш|бол\.?\s*(?:киндер|kinder)|(?:киндер|kinder)\s*бол\.?/.test(n);
  if(small===big||c||al||ba||j||mo)return null;
  x[small?'k4':'k8']=1;
 }else{
  const kinds=[['cola',c],['alenka',al],['barni',ba],['juice',j],['mojito',mo]].filter(x=>x[1]);
  if(kinds.length>1)return null;
  if(kinds.length)x[kinds[0][0]]=1;
  else if(/шоколад|конфет|сладост|сладкий|подарочн.{0,8}набор|бокс|напиток/.test(n))return null;
 }
 // If a free-text name already contains an explicit multiplier or atypical serving count,
 // don't duplicate that quantity; the structured quantity is authoritative only for clear items.
 if(/(?:\d+\s*[×xх]\s*\d+|\d+\s*(?:порц))/i.test(n)&&k&&!/\b[48]\s*порц/.test(n))return null;
 return x;
}
const priceKeys=['k4','k8','cola','alenka','barni','juice','mojito'];
const costFormat=n=>new Intl.NumberFormat('ru-RU').format(n)+' сум';
const validPrice=n=>Number.isSafeInteger(n)&&n>0&&n<=100000000;
export function sweetsShopping(orders,prices={}){
 const pending=opened(orders).filter(o=>o.status!=='ready');
 const list=pending.filter(o=>Number.isFinite(o.paid)&&o.paid>0),unpaid=pending.length-list.length;
 const count={k4:0,k8:0,cola:0,alenka:0,barni:0,juice:0,mojito:0},unknown=[];
 for(const o of list)for(const r of rows(o)){
  const x=classify(r.name);
  if(x===null){unknown.push({number:orderNumber(o.id),name:safe(r.name,110),qty:qty(r)});continue}
  for(const [key,n] of Object.entries(x))count[key]=(count[key]??0)+n*qty(r);
 }
 const lines=['TAKTO. | Закупка сладостей','С оплатой/предоплатой: '+list.length+' заказов','Без оплаты исключено: '+unpaid+'. Готовые, выданные, отменённые и архив исключены.',''];
 let budget=0n;const missingPrice=[];
 for(const k of Object.keys(count))if(k==='k4'||k==='k8'||k==='cola'||count[k]){
  let line='• '+labels[k]+': '+count[k]+' шт.';
  if(count[k]>0){if(validPrice(prices[k])){const cost=BigInt(count[k])*BigInt(prices[k]);budget+=cost;line+=' × '+costFormat(prices[k])+' = '+costFormat(cost)}else{missingPrice.push(k);line+=' · цена не указана'}}
  lines.push(line);
 }
 lines.push('','💵 '+(missingPrice.length||unknown.length?'Сумма по известным ценам: ':'Итого закупка: ')+costFormat(budget));
 if(missingPrice.length)lines.push('Без цены: '+missingPrice.map(k=>labels[k]).join(', ')+'. Открой «Цены закупки».');
 if(unknown.length){lines.push('','⚠️ Уточнить состав/размер:');for(const r of unknown.slice(0,25))lines.push('• '+r.number+' · '+r.name+' × '+r.qty);if(unknown.length>25)lines.push('Ещё '+(unknown.length-25)+' в кабинете.')}
 lines.push('','Это потребность по заказам. Из неё вычти то, что уже есть в наличии; остатки могут быть не внесены.');
 return {count,unknown,budget:budget.toString(),missingPrice,text:lines.join('\n')};
}
export function parsePriceCommand(command){
 const parts=command.trim().toLowerCase().split(/\s+/),kind=parts.shift()?.replace(/@\w+$/,'');
 if(kind==='/prices'){
  if(parts.length<2||parts.length>3||parts.some(x=>!/^\d{1,9}$/.test(x)||!validPrice(Number(x))))return null;
  return Object.fromEntries(parts.map((x,i)=>[['k4','k8','cola'][i],Number(x)]));
 }
 if(kind==='/price'){
  if(parts.length!==2||!priceKeys.includes(parts[0])||!/^\d{1,9}$/.test(parts[1])||!validPrice(Number(parts[1])))return null;
  return {[parts[0]]:Number(parts[1])};
 }
 return null;
}
async function ensurePrices(db){await db.prepare('CREATE TABLE IF NOT EXISTS takto_sweet_prices (owner TEXT NOT NULL,key TEXT NOT NULL,amount INTEGER NOT NULL,PRIMARY KEY(owner,key))').run()}
async function getPrices(db,owner){await ensurePrices(db);const r=await db.prepare('SELECT key,amount FROM takto_sweet_prices WHERE owner=?').bind(owner).all();return Object.fromEntries(r.results.filter(p=>priceKeys.includes(p.key)&&validPrice(p.amount)).map(p=>[p.key,p.amount]));}
async function savePrices(db,owner,prices){await ensurePrices(db);const rows=Object.entries(prices);if(!rows.length)return;await db.prepare('INSERT INTO takto_sweet_prices(owner,key,amount) VALUES '+rows.map(()=>'(?,?,?)').join(',')+' ON CONFLICT(owner,key) DO UPDATE SET amount=excluded.amount').bind(...rows.flatMap(([key,amount])=>[owner,key,amount])).run()}
function priceText(prices){
 const lines=['TAKTO. | Цены закупки',''];
 for(const k of priceKeys)lines.push('• '+labels[k]+': '+(validPrice(prices[k])?costFormat(prices[k]):'не указана'));
 lines.push('','Обновить Kinder и при желании колу:','/prices маленький большой кола','Указывай числа в сумах, без пробелов. Третий параметр необязателен.','Отдельную цену: /price cola 10000 (пример).','Коды: k4, k8, cola, alenka, barni, juice, mojito.','Цены используются только в твоём расчёте закупки.');
 return lines.join('\n');
}
export async function webhookSecret(env){
 const t=token(env);if(!t)return null;
 const enc=new TextEncoder(),key=await crypto.subtle.importKey('raw',enc.encode(t),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 return [...new Uint8Array(await crypto.subtle.sign('HMAC',key,enc.encode('TAKTO order webhook v1')))].map(x=>x.toString(16).padStart(2,'0')).join('');
}
function sameSecret(a,b){if(!a||!b||a.length!==b.length)return false;let v=0;for(let i=0;i<a.length;i++)v|=a.charCodeAt(i)^b.charCodeAt(i);return v===0}
async function tg(env,method,body,send=fetch){
 const t=token(env);if(!t)return {ok:false};
 try{const r=await send('https://api.telegram.org/bot'+t+'/'+method,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(9000)});const j=await r.json();return {ok:r.ok&&j.ok===true,result:j.result}}catch{return {ok:false}}
}
export async function configureWebhook(env,{refresh=false,send=fetch}={}){
 if(!token(env))return {ok:false,error:'Токен рабочего бота не настроен.'};
 const info=await tg(env,'getWebhookInfo',{},send);
 if(!info.ok||typeof info.result?.url!=='string')return {ok:false,error:'Не удалось проверить подключение Telegram.'};
 if(info.result.url&&info.result.url!==BOT_WEBHOOK)return {ok:false,conflict:true,error:'У бота уже есть другое подключение. Не меняю его автоматически.'};
 if(info.result.url===BOT_WEBHOOK&&!refresh)return {ok:true};
 const r=await tg(env,'setWebhook',{url:BOT_WEBHOOK,secret_token:await webhookSecret(env),allowed_updates:['message'],drop_pending_updates:false,max_connections:4},send);
 return r.ok&&r.result===true?{ok:true}:{ok:false,error:'Telegram не подтвердил подключение меню.'};
}
async function sendText(env,owner,text,send=fetch){
 if(!allow(env).has(owner))return false;
 // Bound output size, preserve line breaks and never send data to an arbitrary chat.
 const pieces=[];let chunk='';
 for(const line of text.split('\n')){if(chunk.length+line.length+1>3500){pieces.push(chunk);chunk='';}chunk+=(chunk?'\n':'')+line}
 if(chunk)pieces.push(chunk);
 for(const s of pieces){if(!(await tg(env,'sendMessage',{chat_id:owner,text:s,reply_markup:menu},send)).ok)return false;}return true;
}
export async function activateMenu(env,owner,send=fetch){
 if(!allow(env).has(owner))return {ok:false,error:'Нет доступа.'};
 const config=await configureWebhook(env,{refresh:true,send});if(!config.ok)return config;
 const sent=await sendText(env,owner,'TAKTO. | Рабочее меню\nВыбери текущие заказы, список или цены закупки.',send);
 return sent?{ok:true}:{ok:false,error:'Меню подключено. Открой личный чат с ботом и нажми /start.'};
}
export async function telegramWebhook(req,env,json,send=fetch,now=new Date()){
 if(req.method!=='POST')return json({error:'Недоступно.'},405);
 if(!sameSecret(req.headers.get('X-Telegram-Bot-Api-Secret-Token'),await webhookSecret(env)))return json({error:'Нет доступа.'},403);
 let update;try{const raw=await req.text();if(raw.length>100000)return json({ok:true});update=JSON.parse(raw)}catch{return json({ok:true})}
 const m=update?.message,owner=String(m?.from?.id??''),chat=String(m?.chat?.id??'');
 if(m?.chat?.type!=='private'||owner!==chat||!allow(env).has(owner)||m.from.is_bot||typeof m.text!=='string'||!Number.isSafeInteger(update?.update_id)||!Number.isInteger(m.date)||Math.abs(+now/1000-m.date)>3600)return json({ok:true});
 const command=m.text.trim().toLowerCase();
 const type=/^\/(start|menu)(?:@\w+)?(?:\s.*)?$/.test(command)?'menu':command==='📦 текущие заказы'||command==='/orders'||command==='текущие заказы'?'orders':command==='🛒 закупка сладостей'||command==='/sweets'||command==='закупка сладостей'?'sweets':command==='💵 цены закупки'||command==='цены закупки'||command==='/prices'?'prices':/^\/(?:prices|price)(?:@\w+)?\s/.test(command)?'setprices':null;
 if(!type)return json({ok:true});
 try{
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS takto_bot_updates (id INTEGER PRIMARY KEY,at INTEGER NOT NULL)').run();
  const claim=await env.DB.prepare('INSERT OR IGNORE INTO takto_bot_updates(id,at) VALUES(?,?) RETURNING id').bind(update.update_id,Math.floor(+now/1000)).first();
  if(!claim)return json({ok:true});
  let text='TAKTO. | Рабочее меню\nВыбери текущие заказы, список или цены закупки.';
  if(type==='prices'||type==='setprices'){
   if(type==='setprices'){const values=parsePriceCommand(command);if(!values){text='Не удалось прочитать цены. Формат: /prices маленький большой [кола]. Используй целые числа без пробелов.';}else{await savePrices(env.DB,owner,values);text='✓ Цены обновлены.\n\n'+priceText(await getPrices(env.DB,owner));}}
   else text=priceText(await getPrices(env.DB,owner));
  }else if(type!=='menu'){
   const r=await env.DB.prepare("SELECT payload FROM orders WHERE owner=? AND COALESCE(json_extract(payload,'$._archive'),'')=''").bind(owner).all();
   const orders=r.results.map(x=>JSON.parse(x.payload));text=type==='orders'?currentOrders(orders,now):sweetsShopping(orders,await getPrices(env.DB,owner)).text;
  }
  await sendText(env,owner,text,send);
  return json({ok:true});
 }catch{await sendText(env,owner,'Не удалось получить заказы. Попробуй ещё раз.',send);return json({ok:true})}
}
export async function maintainBotMenu(env,send=fetch){
 // Do not overwrite a webhook for another integration. Installation requires a
 // valid token and is explicitly requested for this dedicated business bot.
 if(!token(env)||!allow(env).size)return;
 try{await configureWebhook(env,{send});await env.DB.prepare('DELETE FROM takto_bot_updates WHERE at<?').bind(Math.floor(Date.now()/1000)-86400*2).run()}catch{}
}
