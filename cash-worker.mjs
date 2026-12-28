import {cashEntry} from './public/cash-model.mjs';
const schema='CREATE TABLE IF NOT EXISTS takto_cash_expenses (owner TEXT NOT NULL,id TEXT NOT NULL,payload TEXT NOT NULL,PRIMARY KEY(owner,id))';
export async function cashRoute(req,env,owner,id,json){
 if(req.headers.get('Origin')&&req.headers.get('Origin')!==new URL(req.url).origin)return json({error:'Запрос отклонён.'},403);
 if(!['GET','PUT','PATCH'].includes(req.method))return json({error:'Операция недоступна.'},405);
 try{
  await env.DB.prepare(schema).run();
  if(req.method==='GET'&&!id){const rows=await env.DB.prepare('SELECT payload FROM takto_cash_expenses WHERE owner=? ORDER BY id').bind(owner).all();return json({expenses:rows.results.map(r=>JSON.parse(r.payload))});}
  if(req.method==='PATCH'&&id){
   const row=await env.DB.prepare('SELECT payload FROM takto_cash_expenses WHERE owner=? AND id=?').bind(owner,id).first();
   if(!row)return json({error:'Расход не найден.'},404);
   const entry=JSON.parse(row.payload);if(entry.voidedAt)return json({expense:entry});
   const v={...entry,voidedAt:new Date().toISOString()};const saved=await env.DB.prepare('UPDATE takto_cash_expenses SET payload=? WHERE owner=? AND id=? AND payload=? RETURNING payload').bind(JSON.stringify(v),owner,id,row.payload).first();
   if(!saved)return json({error:'Расход изменился.'},409);return json({expense:v});
  }
  if(req.method!=='PUT'||!id)return json({error:'Операция недоступна.'},405);
  let raw;try{if(!req.headers.get('Content-Type')?.includes('application/json'))return json({error:'Неверный формат.'},415);const s=await req.text();if(s.length>4000)return json({error:'Запрос слишком длинный.'},413);raw=JSON.parse(s);if(raw.id!==id)throw Error('Неверный номер расхода.');raw=cashEntry(raw);}catch(e){return json({error:e.message||'Неверный расход.'},400)}
  // Immutable posted expenses; retry with identical ID returns same entry.
  await env.DB.prepare('INSERT OR IGNORE INTO takto_cash_expenses(owner,id,payload) VALUES(?,?,?)').bind(owner,id,JSON.stringify(raw)).run();
  const row=await env.DB.prepare('SELECT payload FROM takto_cash_expenses WHERE owner=? AND id=?').bind(owner,id).first();
  if(!row||row.payload!==JSON.stringify(raw))return json({error:'Запись с таким номером уже существует.'},409);
  return json({expense:raw});
 }catch{return json({error:'Не удалось подтвердить расход. Обнови кассу перед повтором.'},503)}
}
