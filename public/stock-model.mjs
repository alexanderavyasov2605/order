export const stockId=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
export const categories=['Бумага и картон','Чернила и печать','Плёнка и винил','Переплёт','Упаковка','Сладости','Свечи','Прочее'];
export const units=['шт','лист','упак.','м','м²','г','кг','мл','л','рулон'];
const text=(x,max,required=false)=>{if(typeof x!=='string'||x.length>max||(required&&!x.trim()))throw Error('Проверь название и текст.');return x.trim()};
const number=(x,max)=>{if(!Number.isSafeInteger(x)||x<0||x>max)throw Error('Проверь цену или количество.');return x};
const quantity=x=>{if(!Number.isFinite(x)||x<0||x>1000000||Math.abs(x*1000-Math.round(x*1000))>0.000001)throw Error('Количество: от 0 до 1 000 000, до трёх знаков после запятой.');return Math.round(x*1000)};
const formatQty=n=>n/1000;
export function stockStats(items){return {count:items.length,low:items.filter(i=>i.qty<=i.minimum).length,value:items.reduce((sum,i)=>sum+Math.round(i.qty*i.unitPrice),0)}}
export function stockChange(old,command,now=new Date()){
 if(!command||!stockId.test(command.opId??''))throw Error('Неверная операция.');
 if(old?.moves.some(m=>m.opId===command.opId)||old?.lastOp===command.opId)return old;
 if(command.expected!==(old?.revision??null)){const err=Error('Материал изменился. Обнови склад и попробуй ещё раз.');err.conflict=true;throw err}
 const type=command.type,revision=(old?.revision??0)+1;
 const base=old?{...old,moves:[...old.moves]}:{id:command.id,moves:[],qty:0};
 const move=(delta,kind,price,note)=>{base.moves.push({opId:command.opId,at:now.toISOString(),kind,delta:formatQty(delta),balance:base.qty,unitPrice:price,note});};
 if(type==='create'||type==='edit'){
  if(type==='create'&&old||type==='edit'&&!old)throw Error('Материал не найден или уже существует.');
  const name=text(command.name,100,true),category=command.category,unit=command.unit;
  if(!stockId.test(base.id??'')||!categories.includes(category)||!units.includes(unit)||old&&unit!==old.unit)throw Error('Проверь категорию и единицу измерения.');
  Object.assign(base,{name,category,unit,minimum:formatQty(quantity(command.minimum)),unitPrice:number(command.unitPrice,100000000)});
  if(type==='create'){const q=quantity(command.qty);base.qty=formatQty(q);move(q,'initial',base.unitPrice,'Начальный остаток');}
 }else if(type==='in'||type==='out'||type==='count'){
  if(!old)throw Error('Материал не найден.');
  const q=quantity(command.qty),prev=quantity(old.qty),delta=type==='in'?q:type==='out'?-q:q-prev;
  if(type!=='count'&&q===0)throw Error('Введи количество больше нуля.');
  const next=prev+delta;if(next<0||next>1000000000)throw Error('Недостаточно остатка или слишком большое количество.');
  if(type==='in'&&command.unitPrice!==null&&command.unitPrice!==undefined)base.unitPrice=number(command.unitPrice,100000000);
  base.qty=formatQty(next);move(delta,type,base.unitPrice,text(command.note??'',180));
 }else throw Error('Неверная операция.');
 // Prevent a single material from silently losing history or exceeding D1 limits.
 if(base.moves.length>5000)throw Error('Журнал материала заполнен. Создай новый материал после выгрузки истории.');
 return {...base,revision,lastOp:command.opId,updated:now.toISOString()};
}
