const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const max=100000000000;
export const cashToday=(now=new Date())=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Tashkent',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
export function cashDateOK(v){return typeof v==='string'&&/^[2-9]\d{3}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(+new Date(v))&&new Date(v).toISOString().slice(0,10)===v;}
export const cashCategories=['Закупка материалов','Упаковка','Доставка','Реклама','Оборудование','Аренда и услуги','Возврат клиенту','Прочее'];
export const knownPaid=o=>(o.paymentEvents??[]).reduce((n,p)=>n+p.amount,0);
export const undatedPaid=o=>o.paid-knownPaid(o);
export function paymentEventsOf(rows,paid){
 if(!Array.isArray(rows)||rows.length>200)throw Error('Слишком много записей оплаты.');
 const set=new Set();const clean=rows.map(x=>{
  if(!x||!uuid.test(x.id??'')||set.has(x.id)||!cashDateOK(x.date)||!Number.isSafeInteger(x.amount)||!x.amount||Math.abs(x.amount)>max||!['payment','correction','allocated'].includes(x.kind)||x.kind!=='correction'&&x.amount<0)throw Error('Некорректная история оплаты.');
  set.add(x.id);return {id:x.id,date:x.date,amount:x.amount,kind:x.kind};
 });
 const known=clean.reduce((n,p)=>n+p.amount,0);
 if(!Number.isSafeInteger(known)||known>paid||paid-known>max)throw Error('История оплат не соответствует сумме.');
 return clean;
}
// The server derives dated changes from the verified previous order, never trusts a submitted history.
// Old clients that do not specify a date leave the difference undated, not backdated to order day.
export function withPayment(previous,next,{date='',allocate=0,now=cashToday(),opId=crypto.randomUUID()}={}){
 const rows=[...(previous?.paymentEvents??[])],delta=next.paid-(previous?.paid??0);
 if(date&&(!cashDateOK(date)||date>now))throw Error('Укажи фактическую дату оплаты, не позже сегодня.');
 if(allocate){
  if(delta!==0||!date||!Number.isSafeInteger(allocate)||allocate<=0||allocate>undatedPaid(previous??{paid:0}))throw Error('Сумма больше оплаты без даты или не указана дата.');
  rows.push({id:opId,date,amount:allocate,kind:'allocated'});
 }else if(delta&&date){rows.push({id:opId,date,amount:delta,kind:delta>0?'payment':'correction'});}
 const result={...next};delete result.paymentEvents;
 if(rows.length||previous&&Object.hasOwn(previous,'paymentEvents'))result.paymentEvents=paymentEventsOf(rows,next.paid);
 return result;
}
export function cashEntry(raw){
 if(!raw||!uuid.test(raw.id??'')||!cashDateOK(raw.date)||raw.date>cashToday()||!Number.isSafeInteger(raw.amount)||raw.amount<=0||raw.amount>max||!cashCategories.includes(raw.category)||typeof raw.note!=='string'||raw.note.length>200)throw Error('Проверь дату, сумму и категорию расхода.');
 return {id:raw.id,date:raw.date,amount:raw.amount,category:raw.category,note:raw.note.trim()};
}
export function cashReport(orders,expenses,month){
 const match=date=>!month||date.startsWith(month+'-');
 const payments=orders.flatMap(o=>(o.paymentEvents??[]).filter(p=>match(p.date)).map(p=>({...p,orderId:o.id,title:o.title,client:o.client})));
 const costs=expenses.filter(e=>match(e.date));
 const inflow=payments.filter(p=>p.amount>0).reduce((n,p)=>n+p.amount,0),corrections=payments.filter(p=>p.amount<0).reduce((n,p)=>n+p.amount,0),outflow=costs.filter(e=>!e.voidedAt).reduce((n,e)=>n+e.amount,0);
 const unknown=orders.reduce((n,o)=>n+undatedPaid(o),0);
 return {inflow,corrections,outflow,net:inflow+corrections-outflow,unknown,payments,costs};
}
