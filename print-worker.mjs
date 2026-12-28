import {stockChange} from './public/stock-model.mjs';
import {splitPrint} from './public/print-model.mjs';
import {order,idPattern,isArchived} from './public/model.mjs';
const schemas=[
 'CREATE TABLE IF NOT EXISTS takto_stock (owner TEXT NOT NULL,id TEXT NOT NULL,payload TEXT NOT NULL,PRIMARY KEY(owner,id))',
 'CREATE TABLE IF NOT EXISTS takto_production (owner TEXT NOT NULL,order_id TEXT NOT NULL,payload TEXT NOT NULL,PRIMARY KEY(owner,order_id))',
 'CREATE TABLE IF NOT EXISTS takto_print_batches (owner TEXT NOT NULL,id TEXT NOT NULL,payload TEXT NOT NULL,PRIMARY KEY(owner,id))'
];
export async function printRoute(req,env,owner,id,json){
 if(req.headers.get('Origin')&&req.headers.get('Origin')!==new URL(req.url).origin)return json({error:'Запрос отклонён.'},403);
 if(req.method!=='GET'&&req.method!=='PUT')return json({error:'Операция недоступна.'},405);
 const db=env.DB;
 try{
  await db.batch(schemas.map(s=>db.prepare(s)));
  if(req.method==='GET'&&!id){const rows=await db.prepare('SELECT payload FROM takto_print_batches WHERE owner=? ORDER BY id').bind(owner).all();return json({batches:rows.results.map(r=>JSON.parse(r.payload))});}
  if(req.method!=='PUT'||!id)return json({error:'Операция недоступна.'},405);
  let data;try{if(!req.headers.get('Content-Type')?.includes('application/json'))throw Error('Неверный формат.');const raw=await req.text();if(raw.length>16000)throw Error('Слишком большой запрос.');data=JSON.parse(raw);if(data.id!==id||!idPattern.test(data.materialId??''))throw Error('Неверный номер материала.');}catch(e){return json({error:e.message},400)}
  const existing=await db.prepare('SELECT payload FROM takto_print_batches WHERE owner=? AND id=?').bind(owner,id).first();
  if(existing)return json({batch:JSON.parse(existing.payload),already:true});
  const sr=await db.prepare('SELECT payload FROM takto_stock WHERE owner=? AND id=?').bind(owner,data.materialId).first();
  if(!sr)return json({error:'Материал не найден.'},404);
  const material=JSON.parse(sr.payload);
  if(!['лист','шт'].includes(material.unit))return json({error:'Выбери бумагу со складской единицей лист или шт.'},400);
  if(material.revision!==data.expectedRevision)return json({error:'Остаток или цена изменились. Пересчитай.'},409);
  let shares,next;const now=new Date(),at=now.toISOString();
  try{shares=splitPrint(data.qty,material.unitPrice,data.shares);next=stockChange(material,{id:material.id,opId:id,type:'out',qty:data.qty,expected:material.revision,note:'Общий лист · '+shares.length+' заказов'},now);if(next===material)throw Error('Списание уже существует.')}catch(e){return json({error:e.message},400)}
  const orders=[];for(const s of shares){
   const row=await db.prepare('SELECT payload FROM orders WHERE owner=? AND id=?').bind(owner,s.orderId).first();
   if(!row)return json({error:'Один из заказов не найден.'},404);
   const old=JSON.parse(row.payload);if(isArchived(old)||old.status==='canceled')return json({error:'Заказ отменён или в архиве.'},409);
   const done=await db.prepare('SELECT payload FROM takto_production WHERE owner=? AND order_id=?').bind(owner,s.orderId).first();if(done)return json({error:'По одному из заказов уже завершено списание рецептуры. Не списывай повторно.'},409);
   let updated;try{updated=order({...old,printShares:[...(old.printShares??[]),{batchId:id,materialId:material.id,name:material.name,unit:material.unit,qty:s.qty,cost:s.cost,at}]});}catch(e){return json({error:e.message},400)}
   orders.push({id:s.orderId,old:row.payload,next:JSON.stringify(updated)});
  }
  const batch={id,at,materialId:material.id,name:material.name,unit:material.unit,qty:data.qty,unitPrice:material.unitPrice,totalCost:data.qty*material.unitPrice,shares};
  const guard=db.prepare("INSERT INTO takto_print_batches(owner,id,payload) VALUES(?,?,CASE WHEN EXISTS(SELECT 1 FROM takto_stock WHERE owner=? AND id=? AND payload=?) AND NOT EXISTS(SELECT 1 FROM json_each(?) g WHERE NOT EXISTS(SELECT 1 FROM orders o WHERE o.owner=? AND o.id=json_extract(g.value,'$.id') AND o.payload=json_extract(g.value,'$.old')) OR EXISTS(SELECT 1 FROM takto_production p WHERE p.owner=? AND p.order_id=json_extract(g.value,'$.id'))) THEN ? ELSE NULL END)").bind(owner,id,owner,material.id,sr.payload,JSON.stringify(orders.map(({id,old})=>({id,old}))),owner,owner,JSON.stringify(batch));
  try{await db.batch([guard,db.prepare('UPDATE takto_stock SET payload=? WHERE owner=? AND id=? AND payload=?').bind(JSON.stringify(next),owner,material.id,sr.payload),...orders.map(o=>db.prepare('UPDATE orders SET payload=? WHERE owner=? AND id=? AND payload=?').bind(o.next,owner,o.id,o.old))]);}
  catch(e){const prior=await db.prepare('SELECT payload FROM takto_print_batches WHERE owner=? AND id=?').bind(owner,id).first();if(prior)return json({batch:JSON.parse(prior.payload),already:true});return json({error:'Данные изменились. Обнови расчёт; частичного списания не было.'},409)}
  return json({batch});
 }catch{return json({error:'Не удалось подтвердить списание листов. Обнови историю перед повтором.'},503)}
}
