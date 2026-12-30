import {supplier,readSupplierBackup,supplierLimit} from './public/suppliers-model.mjs';
const schema='CREATE TABLE IF NOT EXISTS takto_suppliers (owner TEXT NOT NULL,id TEXT NOT NULL,payload TEXT NOT NULL,revision INTEGER NOT NULL,PRIMARY KEY(owner,id))';
export async function suppliersRoute(req,env,owner,id,json){
 if(req.headers.get('Origin')&&req.headers.get('Origin')!==new URL(req.url).origin)return json({error:'Запрос отклонён.'},403);
 const list=async()=>{const rows=await env.DB.prepare('SELECT payload,revision FROM takto_suppliers WHERE owner=? ORDER BY id').bind(owner).all();return rows.results.map(r=>({...JSON.parse(r.payload),revision:r.revision}));};
 try{
  await env.DB.prepare(schema).run();
  if(req.method==='GET'&&!id)return json({items:await list()});
  if(!['PUT','POST'].includes(req.method)||req.method==='PUT'&&!id||req.method==='POST'&&id)return json({error:'Операция недоступна.'},405);
  if(!req.headers.get('Content-Type')?.includes('application/json'))return json({error:'Неверный формат.'},415);
  let data;try{const raw=await req.text();if(raw.length>4000000)return json({error:'Файл слишком большой.'},413);data=JSON.parse(raw);}catch{return json({error:'Неверный формат.'},400)}
  if(req.method==='POST'){
   let items;try{items=readSupplierBackup(data)}catch(e){return json({error:e.message},400)}
   // One SQL statement: existing identities are never overwritten; max 30 per owner, even concurrently.
   const result=await env.DB.prepare("INSERT OR IGNORE INTO takto_suppliers(owner,id,payload,revision) SELECT ?, json_extract(value,'$.id'),value,1 FROM json_each(?) WHERE json_extract(value,'$.id') NOT IN (SELECT id FROM takto_suppliers WHERE owner=?) LIMIT max(0,?-(SELECT count(*) FROM takto_suppliers WHERE owner=?))").bind(owner,JSON.stringify(items),owner,supplierLimit,owner).run();
   return json({items:await list(),added:result.meta?.changes??result.changes??0});
  }
  let next;try{next=supplier(data);if(next.id!==id||data.expected!==null&&(!Number.isSafeInteger(data.expected)||data.expected<1))throw Error('Неверный номер или версия.')}catch(e){return json({error:e.message},400)}
  const payload=JSON.stringify(next);
  let saved;
  if(data.expected===null){saved=await env.DB.prepare('INSERT OR IGNORE INTO takto_suppliers(owner,id,payload,revision) SELECT ?,?,?,1 WHERE (SELECT count(*) FROM takto_suppliers WHERE owner=?)<? RETURNING revision').bind(owner,id,payload,owner,supplierLimit).first()}
  else{saved=await env.DB.prepare('UPDATE takto_suppliers SET payload=?,revision=revision+1 WHERE owner=? AND id=? AND revision=? RETURNING revision').bind(payload,owner,id,data.expected).first()}
  if(!saved)return json({error:'Запись уже существует, изменена или достигнут лимит. Обнови список.'},409);
  return json({item:{...next,revision:saved.revision}});
 }catch{return json({error:'Не удалось подтвердить изменение. Обнови список поставщиков.'},503)}
}
