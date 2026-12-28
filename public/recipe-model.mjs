import {stockId} from './stock-model.mjs';
export const recipeKey=s=>String(s??'').normalize('NFKC').trim().replace(/\s+/g,' ').toLocaleLowerCase('ru');
const qtyInt=x=>{if(!Number.isFinite(x)||x<=0||x>1e6||Math.abs(x*1000-Math.round(x*1000))>1e-6)throw Error('Количество расходника: больше нуля, до трёх знаков после запятой.');return Math.round(x*1000)};
export function recipeRecord(raw,old,stock){
 if(!raw||!stockId.test(raw.id??''))throw Error('Некорректный номер рецептуры.');
 if(raw.expected!==(old?.revision??null)){const e=Error('Рецептура изменилась. Обнови список.');e.conflict=true;throw e}
 if(raw.type==='disable'){if(!old)throw Error('Рецептура не найдена.');return {...old,active:false,revision:old.revision+1}}
 if(typeof raw.name!=='string'||!raw.name.trim()||raw.name.length>200)throw Error('Укажи точное название товара.');
 if(!Array.isArray(raw.lines)||!raw.lines.length||raw.lines.length>20)throw Error('Добавь от 1 до 20 расходников.');
 const byId=new Map(stock.map(s=>[s.id,s])),seen=new Set();
 const lines=raw.lines.map(l=>{if(!l||!stockId.test(l.materialId??'')||!byId.has(l.materialId)||seen.has(l.materialId))throw Error('Выбери разные материалы из склада.');seen.add(l.materialId);return {materialId:l.materialId,qty:qtyInt(l.qty)/1000}});
 return {id:raw.id,name:raw.name.trim(),active:true,lines,revision:(old?.revision??0)+1};
}
export function recipePlan(items,recipes,stock){
 const byName=new Map(recipes.filter(r=>r.active!==false).map(r=>[recipeKey(r.name),r])),byStock=new Map(stock.map(s=>[s.id,s]));
 const totals=new Map(),missing=[],matched=[],used=new Map();
 for(const item of items??[]){const r=byName.get(recipeKey(item.name));if(!r){missing.push({product:item.name,reason:'Нет рецептуры'});continue}
  if(!Number.isSafeInteger(item.qty)||item.qty<1){missing.push({product:item.name,reason:'Проверь количество'});continue}
  matched.push({name:item.name,qty:item.qty,recipeId:r.id});used.set(r.id,r.revision);
  for(const l of r.lines){const s=byStock.get(l.materialId);if(!s){missing.push({product:item.name,reason:'Материал не найден'});continue}
   const n=(totals.get(s.id)??0)+qtyInt(l.qty)*item.qty;if(!Number.isSafeInteger(n)||n>1e9){missing.push({product:item.name,reason:'Слишком большой расход'});continue}totals.set(s.id,n);
  }
 }
 const lines=[...totals].sort(([a],[b])=>a.localeCompare(b)).map(([materialId,n])=>{const s=byStock.get(materialId),qty=n/1000;return {materialId,name:s.name,unit:s.unit,qty,unitPrice:s.unitPrice,available:s.qty,cost:Math.round(qty*s.unitPrice),revision:s.revision,shortage:Math.max(0,(n-Math.round(s.qty*1000))/1000)}});
 if(lines.length>25)missing.push({product:'Заказ',reason:'Слишком много разных материалов (максимум 25)'});
 return {items:matched,missing,lines,estimatedCost:lines.reduce((n,l)=>n+l.cost,0),possible:!!lines.length&&!missing.length&&lines.every(l=>l.shortage===0),recipeRevisions:[...used].sort(([a],[b])=>a.localeCompare(b)).map(([id,revision])=>({id,revision}))};
}
