import {recipeKey} from './recipe-model.mjs';
import {itemsOf} from './model.mjs';
const scale=n=>Number.isFinite(n)&&n>=0?Math.round(n*1000):null;
const units=n=>n/1000;const validPrice=n=>Number.isSafeInteger(n)&&n>=0;
export function arrivalHistory(stock,materialId=''){
 return stock.filter(s=>!materialId||s.id===materialId).flatMap(s=>(s.moves??[]).filter(m=>m.kind==='in'&&Number.isFinite(m.delta)&&m.delta>0&&validPrice(m.unitPrice)).map(m=>({materialId:s.id,name:s.name,unit:s.unit,qty:m.delta,unitPrice:m.unitPrice,total:Math.round(m.delta*m.unitPrice),at:m.at,note:m.note??''}))).sort((a,b)=>String(b.at).localeCompare(String(a.at)));
}
export function recipeCapacities(recipes,stock){
 const byId=new Map(stock.map(s=>[s.id,s]));
 return recipes.filter(r=>r.active!==false).map(r=>{
  let capacity=Infinity,limiting=[],unknown=[];const requirements=new Map();
  for(const l of r.lines??[]){const q=scale(l.qty);if(q===null||q<=0){unknown.push('Некорректное количество');continue}requirements.set(l.materialId,(requirements.get(l.materialId)??0)+q)}
  for(const [id,q] of requirements){const s=byId.get(id),stockQty=scale(s?.qty);if(stockQty===null){unknown.push(s?.name??'Материал не найден');continue}const n=Math.floor(stockQty/q);if(n<capacity){capacity=n;limiting=[s.name]}else if(n===capacity)limiting.push(s.name)}
  return {id:r.id,name:r.name,capacity:unknown.length||!Number.isFinite(capacity)?null:capacity,limiting,unknown};
 }).sort((a,b)=>a.name.localeCompare(b.name,'ru'));
}
export function forecastDemand(orders,recipes,stock){
 const byName=new Map(recipes.filter(r=>r.active!==false).map(r=>[recipeKey(r.name),r])),known=new Set(stock.map(s=>s.id)),totals=new Map(),missing=[];
 const pending=orders.filter(o=>['new','progress'].includes(o.status)&&!o._archive);
 const paid=pending.filter(o=>Number.isFinite(o.paid)&&o.paid>0);
 for(const o of paid){
  const covered=new Set((o.printShares??[]).map(s=>s.materialId));
  for(const item of itemsOf(o)){const r=byName.get(recipeKey(item.name));if(!r||!Number.isSafeInteger(item.qty)||item.qty<1){missing.push(item.name);continue}
   for(const l of r.lines??[]){if(covered.has(l.materialId))continue;const q=scale(l.qty);if(!known.has(l.materialId)||q===null||q<=0){missing.push(item.name);continue}const n=(totals.get(l.materialId)??0)+q*item.qty;if(!Number.isSafeInteger(n)){missing.push(item.name);continue}totals.set(l.materialId,n)}
  }
 }
 return {byId:new Map([...totals].map(([id,q])=>[id,units(q)])),missing:[...new Set(missing)],unpaidExcluded:pending.length-paid.length};
}
export function shoppingList(stock,recipes=[],orders=[],targets={}){
 const forecast=forecastDemand(orders,recipes,stock),rows=[];
 for(const s of stock){const qty=scale(s.qty),minimum=scale(s.minimum);if(qty===null||minimum===null)continue;
  const demand=scale(forecast.byId.get(s.id)??0)??0;
  if(qty>minimum&&qty>=demand+minimum&&!Object.hasOwn(targets,s.id))continue;
  const suggested=Math.min(1e9,Math.max(minimum*2,demand+minimum)),edited=Object.hasOwn(targets,s.id)?scale(targets[s.id]):null;
  const target=edited!==null&&edited<=1e9?edited:suggested,need=Math.max(0,target-qty),price=validPrice(s.unitPrice)?s.unitPrice:null;
  rows.push({id:s.id,name:s.name,unit:s.unit,qty:units(qty),minimum:units(minimum),demand:units(demand),target:units(target),suggested:units(suggested),buy:units(need),unitPrice:price,total:price===null?null:Math.round(units(need)*price),low:qty<=minimum});
 }
 rows.sort((a,b)=>Number(b.low)-Number(a.low)||a.name.localeCompare(b.name,'ru'));
 return {rows,missing:forecast.missing,unpaidExcluded:forecast.unpaidExcluded,estimatedTotal:rows.reduce((n,r)=>n+(r.total??0),0),unknownPriceCount:rows.filter(r=>r.buy>0&&r.unitPrice===null).length};
}
