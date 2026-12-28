import {activateMenu} from './bot-menu.mjs';
import {dailyReport,reportHour,reportSettings} from './public/report-model.mjs';
import {today} from './public/model.mjs';
const schemas=[
 'CREATE TABLE IF NOT EXISTS takto_report_settings (owner TEXT PRIMARY KEY, enabled INTEGER NOT NULL, hour INTEGER NOT NULL)',
 'CREATE TABLE IF NOT EXISTS takto_report_runs (owner TEXT NOT NULL,day TEXT NOT NULL,status TEXT NOT NULL,at TEXT NOT NULL,PRIMARY KEY(owner,day))',
 'CREATE TABLE IF NOT EXISTS takto_cash_expenses (owner TEXT NOT NULL,id TEXT NOT NULL,payload TEXT NOT NULL,PRIMARY KEY(owner,id))',
 'CREATE TABLE IF NOT EXISTS takto_stock (owner TEXT NOT NULL,id TEXT NOT NULL,payload TEXT NOT NULL,PRIMARY KEY(owner,id))'
];
const defaults={enabled:false,hour:21};
const numeric=/^[1-9]\d{0,15}$/;
const approved=env=>new Set(String(env.TAKTO_ALLOWED_IDS??'').split(',').map(s=>s.trim()).filter(s=>numeric.test(s)));
function validToken(env){const t=env.TAKTO_BOT_TOKEN;return typeof t==='string'&&/^[1-9]\d{0,15}:[A-Za-z0-9_-]{20,100}$/.test(t)&&t.split(':')[0]===String(env.TAKTO_BOT_ID??'')?t:null}
async function ensure(db){for(const sql of schemas)await db.prepare(sql).run()}
async function build(db,owner,now){
 const q=async table=>(await db.prepare('SELECT payload FROM '+table+' WHERE owner=?').bind(owner).all()).results.map(x=>JSON.parse(x.payload));
 const [orders,expenses,stock]=await Promise.all([q('orders'),q('takto_cash_expenses'),q('takto_stock')]);return dailyReport(orders,expenses,stock,now);
}
async function lastRun(db,owner){return await db.prepare('SELECT day,status,at FROM takto_report_runs WHERE owner=? ORDER BY day DESC LIMIT 1').bind(owner).first()??null}
function settings(row){return row?{enabled:row.enabled===1,hour:row.hour}:defaults}
export async function sendReport(env,owner,report,send=fetch){
 const t=validToken(env);if(!t)return {status:'not_configured',error:'Добавь секрет TAKTO_BOT_TOKEN для этого бота в Cloudflare.'};
 // Only authenticated, currently allowed Telegram IDs receive the report. No client-supplied chat destination.
 if(!approved(env).has(owner))return {status:'denied',error:'Нет разрешения на отправку.'};
 try{
  const res=await send('https://api.telegram.org/bot'+t+'/sendMessage',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({chat_id:owner,text:report.text,disable_notification:false}),signal:AbortSignal.timeout(12000)});
  let j;try{j=await res.json()}catch{return {status:'uncertain',error:'Не удалось подтвердить отправку. Проверь чат бота.'}}
  if(res.ok&&j.ok===true)return {status:'sent'};
  if(res.status===401||j.error_code===401)return {status:'failed',error:'Токен бота неверный. Обнови секрет в Cloudflare.'};
  if(res.status===403||j.error_code===403||res.status===400||j.error_code===400)return {status:'failed',error:'Открой личный чат с ботом, нажми «Старт» и попробуй снова.'};
  return {status:'failed',error:'Telegram не отправил отчёт. Проверь чат и повтори вручную.'};
 }catch{return {status:'uncertain',error:'Не удалось подтвердить отправку. Проверь чат бота, чтобы не отправить повторно.'}}
}
export async function reportRoute(req,env,owner,json,send=fetch,now=new Date()){
 if(req.headers.get('Origin')&&req.headers.get('Origin')!==new URL(req.url).origin)return json({error:'Запрос отклонён.'},403);
 if(!['GET','PUT','POST'].includes(req.method))return json({error:'Операция недоступна.'},405);
 try{
  const db=env.DB;await ensure(db);const row=await db.prepare('SELECT enabled,hour FROM takto_report_settings WHERE owner=?').bind(owner).first();
  const configured=!!validToken(env);
  if(req.method==='GET')return json({settings:settings(row),configured,report:await build(db,owner,now),last:await lastRun(db,owner)});
  if(req.method==='POST'){
   if(!configured)return json({error:'Добавь секрет TAKTO_BOT_TOKEN в Cloudflare.'},409);
   const body=await req.json().catch(()=>null);
   if(body?.action==='setup-menu'){const r=await activateMenu(env,owner,send);return r.ok?json({menu:true}):json({error:r.error},409);}
   // POST explicitly requested from the authenticated private Mini App.
   const r=await sendReport(env,owner,await build(db,owner,now),send);return r.status==='sent'?json({sent:true}):json({error:r.error},r.status==='uncertain'?503:409);
  }
  let next;try{if(!req.headers.get('Content-Type')?.includes('application/json'))return json({error:'Неверный формат.'},415);const raw=await req.text();if(raw.length>1000)throw Error('Запрос слишком длинный.');next=reportSettings(JSON.parse(raw))}catch(e){return json({error:e.message},400);}
  if(next.enabled&&!configured)return json({error:'Сначала добавь секрет TAKTO_BOT_TOKEN для этого бота.'},409);
  await db.prepare('INSERT INTO takto_report_settings(owner,enabled,hour) VALUES(?,?,?) ON CONFLICT(owner) DO UPDATE SET enabled=excluded.enabled,hour=excluded.hour').bind(owner,next.enabled?1:0,next.hour).run();
  return json({settings:next,configured});
 }catch{return json({error:'Не удалось открыть настройки отчёта.'},503)}
}
export async function runDailyReports(controller,env,send=fetch){
 if(!validToken(env))return {sent:0,configured:false};const db=env.DB,now=new Date(controller.scheduledTime),day=today(now),hour=reportHour(now),allow=approved(env);
 await ensure(db);const owners=(await db.prepare('SELECT owner FROM takto_report_settings WHERE enabled=1 AND hour=?').bind(hour).all()).results.filter(r=>allow.has(r.owner));
 let sent=0;
 for(const {owner} of owners){
  // Atomic per-owner/day claim. Never retry uncertain delivery automatically on the same day.
  const row=await db.prepare('INSERT OR IGNORE INTO takto_report_runs(owner,day,status,at) VALUES(?,?,?,?) RETURNING day').bind(owner,day,'sending',new Date().toISOString()).first();if(!row)continue;
  let status='failed';try{const current=await db.prepare('SELECT enabled,hour FROM takto_report_settings WHERE owner=?').bind(owner).first();
   if(current?.enabled===1&&current.hour===hour){const result=await sendReport(env,owner,await build(db,owner,now),send);status=result.status;if(status==='sent')sent++}else status='skipped';
  }catch{status='uncertain'}
  await db.prepare('UPDATE takto_report_runs SET status=?,at=? WHERE owner=? AND day=?').bind(status,new Date().toISOString(),owner,day).run();
 }
 return {sent,configured:true};
}
