import {stockId,stockChange} from './public/stock-model.mjs';
import {itemsOf,isArchived,orderCode} from './public/model.mjs';
import {recipeKey,recipeRecord,recipePlan} from './public/recipe-model.mjs';
const schemas=[
 'CREATE TABLE IF NOT EXISTS takto_stock (owner TEXT NOT NULL,id TEXT NOT NULL,payload TEXT NOT NULL,PRIMARY KEY(owner,id))',
 'CREATE TABLE IF NOT EXISTS takto_recipes (owner TEXT NOT NULL,id TEXT NOT NULL,name_key TEXT NOT NULL,payload TEXT NOT NULL,PRIMARY KEY(owner,id),UNIQUE(owner,name_key))',
 'CREATE TABLE IF NOT EXISTS takto_production (owner TEXT NOT NULL,order_id TEXT NOT NULL,payload TEXT NOT NULL,PRIMARY KEY(owner,order_id))'
];
const stockRows=async(db,owner)=>(await db.prepare('SELECT payload FROM takto_stock WHERE owner=? ORDER BY id').bind(owner).all()).results.map(r=>JSON.parse(r.payload));
const recipeRows=async(db,owner)=>(await db.prepare('SELECT payload FROM takto_recipes WHERE owner=? ORDER BY name_key').bind(owner).all()).results.map(r=>JSON.parse(r.payload));
const storedReceipt=async(db,owner,id)=>{const r=await db.prepare('SELECT payload FROM takto_production WHERE owner=? AND order_id=?').bind(owner,id).first();return r?JSON.parse(r.payload):null};
const hash=async data=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(data))))).map(v=>v.toString(16).padStart(2,'0')).join('');
async function body(req,max=12000){if(!req.headers.get('Content-Type')?.includes('application/json'))throw Error('Неверный формат.');const raw=await req.text();if(raw.length>max)throw Error('Запрос слишком большой.');return JSON.parse(raw)}
export async function recipeRoute(req,env,owner,area,id,json){
 if(id&&!stockId.test(id))return json({error:'Не найдено.'},404);
 if(req.headers.get('Origin')&&req.headers.get('Origin')!==new URL(req.url).origin)return json({error:'Запрос отклонён.'},403);
 if(area==='recipes'&&!(req.method==='GET'&&!id||req.method==='PUT'&&id)||area==='production'&&(!id||!['GET','POST'].includes(req.method)))return json({error:'Операция недоступна.'},405);
 const db=env.DB;
 try{
  await db.batch(schemas.map(sql=>db.prepare(sql)));
  if(area==='recipes'){
   if(req.method==='GET')return json({recipes:await recipeRows(db,owner)});
   let raw;try{raw=await body(req);if(raw.id!==id)throw Error('Неверный номер.')}catch(e){return json({error:'Неверная рецептура.'},400)}
   const row=await db.prepare('SELECT payload FROM takto_recipes WHERE owner=? AND id=?').bind(owner,id).first();
   let next;try{next=recipeRecord(raw,row?JSON.parse(row.payload):null,await stockRows(db,owner))}catch(e){return json({error:e.message},e.conflict?409:400)}
   const nameKey=recipeKey(next.name),value=JSON.stringify(next);
   try{
    const saved=row?await db.prepare('UPDATE takto_recipes SET name_key=?,payload=? WHERE owner=? AND id=? AND payload=? RETURNING payload').bind(nameKey,value,owner,id,row.payload).first():await db.prepare('INSERT OR IGNORE INTO takto_recipes(owner,id,name_key,payload) VALUES(?,?,?,?) RETURNING payload').bind(owner,id,nameKey,value).first();
    if(!saved)return json({error:'Такая рецептура уже есть или изменилась. Обнови список.'},409);
   }catch(e){if(String(e.message).includes('UNIQUE'))return json({error:'Рецептура с таким названием уже есть.'},409);throw e}
   return json({recipe:next});
  }
  const row=await db.prepare('SELECT payload FROM orders WHERE owner=? AND id=?').bind(owner,id).first();
  if(!row)return json({error:'Заказ не найден.'},404);
  const o=JSON.parse(row.payload);if(isArchived(o))return json({error:'Сначала восстанови заказ из архива.'},409);
  const receipt=await storedReceipt(db,owner,id);
  if(receipt)return json({receipt,plan:null,items:req.method==='POST'?await stockRows(db,owner):undefined});
  const [recipes,stock]=await Promise.all([recipeRows(db,owner),stockRows(db,owner)]);
  const plan=recipePlan(itemsOf(o),recipes,stock);const covered=new Set((o.printShares??[]).map(s=>s.materialId));plan.lines=plan.lines.filter(l=>!covered.has(l.materialId));plan.sharedCost=(o.printShares??[]).reduce((n,s)=>n+s.cost,0);plan.estimatedCost=plan.lines.reduce((n,l)=>n+l.cost,0)+plan.sharedCost;plan.possible=(!plan.missing.length&&(plan.lines.length||covered.size)&&plan.lines.every(l=>l.shortage===0));const statusOK=['ready','done'].includes(o.status);
  plan.fingerprint=await hash([row.payload,plan]);plan.canConsume=plan.possible&&statusOK;
  if(req.method==='GET')return json({receipt:null,plan});
  let raw;try{raw=await body(req,2000)}catch{return json({error:'Неверный запрос.'},400)}
  if(!statusOK)return json({error:'Сначала отметь заказ готовым или выданным.'},409);
  if(raw?.fingerprint!==plan.fingerprint)return json({error:'Заказ, рецепт или склад изменился. Обнови расчёт.'},409);
  if(!plan.possible)return json({error:'Не все рецептуры заполнены или материалов недостаточно.'},409);
  const now=new Date(),byId=new Map(stock.map(s=>[s.id,s])),nextStock=[];
  try{for(const l of plan.lines){const s=byId.get(l.materialId),next=stockChange(s,{id:s.id,type:'out',qty:l.qty,opId:id,expected:s.revision,note:'Заказ '+orderCode(id)+' · рецептура'},now);if(next===s)throw Error('Этот заказ уже есть в движениях. Проверь склад.');nextStock.push(next)}}catch(e){return json({error:e.message},409)}
  const doc={orderId:id,at:now.toISOString(),items:plan.items,lines:plan.lines.map(({materialId,name,unit,qty,unitPrice,cost})=>({materialId,name,unit,qty,unitPrice,cost})),sharedCost:plan.sharedCost,totalCost:plan.estimatedCost};
  // A failed guard violates NOT NULL and rolls back all stock writes.
  const sql="INSERT INTO takto_production(owner,order_id,payload) VALUES(?,?,CASE WHEN EXISTS(SELECT 1 FROM orders WHERE owner=? AND id=? AND payload=?) AND NOT EXISTS(SELECT 1 FROM json_each(?) g WHERE NOT EXISTS(SELECT 1 FROM takto_recipes r WHERE r.owner=? AND r.id=json_extract(g.value,'$.id') AND json_extract(r.payload,'$.revision')=json_extract(g.value,'$.revision') AND json_extract(r.payload,'$.active')=1)) AND NOT EXISTS(SELECT 1 FROM json_each(?) g WHERE NOT EXISTS(SELECT 1 FROM takto_stock s WHERE s.owner=? AND s.id=json_extract(g.value,'$.materialId') AND json_extract(s.payload,'$.revision')=json_extract(g.value,'$.revision'))) THEN ? ELSE NULL END)";
  const guard=db.prepare(sql).bind(owner,id,owner,id,row.payload,JSON.stringify(plan.recipeRevisions),owner,JSON.stringify(plan.lines.map(({materialId,revision})=>({materialId,revision}))),owner,JSON.stringify(doc));
  const changes=nextStock.map(s=>db.prepare("UPDATE takto_stock SET payload=? WHERE owner=? AND id=? AND json_extract(payload,'$.revision')=?").bind(JSON.stringify(s),owner,s.id,s.revision-1));
  try{await db.batch([guard,...changes])}catch(e){const prior=await storedReceipt(db,owner,id);if(prior)return json({receipt:prior,plan:null,items:await stockRows(db,owner)});return json({error:'Не удалось подтвердить списание. Обнови расчёт.'},409)}
  return json({receipt:doc,plan:null,items:await stockRows(db,owner)});
 }catch{return json({error:'Не удалось открыть или сохранить рецептуру. Обнови страницу.'},503)}
}
