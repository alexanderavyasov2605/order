import {stockId,stockChange} from './public/stock-model.mjs';
const schema='CREATE TABLE IF NOT EXISTS takto_stock (owner TEXT NOT NULL, id TEXT NOT NULL, payload TEXT NOT NULL, PRIMARY KEY(owner,id))';
export async function stockRoute(req,env,owner,id,json){
 if(id&&!stockId.test(id))return json({error:'Материал не найден.'},404);
 if(req.method!=='GET'&&req.method!=='PUT')return json({error:'Операция недоступна.'},405);
 if(req.headers.get('Origin')&&req.headers.get('Origin')!==new URL(req.url).origin)return json({error:'Запрос отклонён.'},403);
 try{
  // Additive, isolated table. Existing order storage is never rewritten.
  await env.DB.prepare(schema).run();
  if(req.method==='GET'&&!id){
   const rows=await env.DB.prepare('SELECT payload FROM takto_stock WHERE owner=? ORDER BY id').bind(owner).all();
   return json({items:rows.results.map(r=>JSON.parse(r.payload))});
  }
  if(!id||req.method!=='PUT')return json({error:'Операция недоступна.'},405);
  if(!req.headers.get('Content-Type')?.includes('application/json'))return json({error:'Неверный формат.'},415);
  let command;try{const raw=await req.text();if(raw.length>4000)return json({error:'Запрос слишком длинный.'},413);command=JSON.parse(raw);if(command.id!==id)throw Error()}catch{return json({error:'Некорректная операция.'},400)}
  const row=await env.DB.prepare('SELECT payload FROM takto_stock WHERE owner=? AND id=?').bind(owner,id).first();
  const old=row?JSON.parse(row.payload):null;
  let next;try{next=stockChange(old,command)}catch(e){return json({error:e.message},e.conflict?409:400)}
  if(next===old)return json({item:old});
  if(!old){const result=await env.DB.prepare('SELECT count(*) AS n FROM takto_stock WHERE owner=?').bind(owner).first();if(result.n>=300)return json({error:'Максимум 300 материалов.'},400)}
  const saved=row?await env.DB.prepare('UPDATE takto_stock SET payload=? WHERE owner=? AND id=? AND payload=? RETURNING payload').bind(JSON.stringify(next),owner,id,row.payload).first():await env.DB.prepare('INSERT OR IGNORE INTO takto_stock(owner,id,payload) VALUES(?,?,?) RETURNING payload').bind(owner,id,JSON.stringify(next)).first();
  if(!saved)return json({error:'Материал изменился. Обнови склад.'},409);
  return json({item:next});
 }catch{return json({error:'Не удалось подтвердить операцию склада. Обнови склад перед повтором.'},503)}
}
