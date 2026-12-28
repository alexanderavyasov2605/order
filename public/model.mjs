import {normalizeStage,moveStage,stageLabel} from './conveyor-model.mjs';
import {printSharesOf,allocatedEstimate} from './print-model.mjs';
import {paymentEventsOf} from './cash-model.mjs';
export const statuses={new:'Принят',progress:'В работе',ready:'Готов',done:'Выдан',canceled:'Отменён'};
export const idPattern=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
export const active=o=>o.status!=='done'&&o.status!=='canceled';
export const today=(now=new Date())=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Tashkent',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
export function dateOK(s){if(typeof s!=='string'||!/^[2-9]\d{3}-\d{2}-\d{2}$/.test(s))return false;const d=new Date(s);return Number.isFinite(+d)&&d.toISOString().slice(0,10)===s;}
export function offset(s,n){let d=new Date(s+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);}
export const legacyOrderNumber=id=>'TK-'+String(id).replaceAll('-','').slice(0,8).toUpperCase()+'-'+String(id).replaceAll('-','').slice(-4).toUpperCase();
// Short numeric reference for humans. The full UUID remains the database key.
export const orderCode=id=>String(Number(BigInt('0x'+String(id).replaceAll('-',''))%100000000n)).padStart(8,'0');
export const orderNumber=id=>'№ '+orderCode(id);
const maxMoney=100000000000;
export const itemTotal=r=>r.qty*r.unitPrice;
export function orderItems(rows){
 if(!Array.isArray(rows)||rows.length<1||rows.length>25)throw Error('Добавь от 1 до 25 позиций заказа.');
 const result=rows.map(r=>{
  if(!r||typeof r.name!=='string'||!r.name.trim()||r.name.length>200)throw Error('Укажи название каждой позиции.');
  if(!Number.isSafeInteger(r.qty)||r.qty<1||r.qty>1000000)throw Error('Количество позиции должно быть целым и больше нуля.');
  if(!Number.isSafeInteger(r.unitPrice)||r.unitPrice<0||r.unitPrice>maxMoney||itemTotal(r)>maxMoney)throw Error('Проверь цену позиции.');
  return {name:r.name.trim(),qty:r.qty,unitPrice:r.unitPrice};
 });
 if(itemsAmount(result)>maxMoney)throw Error('Сумма заказа слишком большая.');
 return result;
}
export const itemsAmount=rows=>rows.reduce((n,r)=>n+itemTotal(r),0);
export const orderTitle=rows=>rows.map(r=>r.name+(r.qty>1?' × '+r.qty:'')).join(', ').slice(0,200);
export const itemsOf=o=>o.items?.length?o.items:[{name:o.title,qty:1,unitPrice:o.amount}];
export const lineCost=r=>Math.round(r.qty*r.unitPrice);
export function expenseRows(rows){
 if(!Array.isArray(rows)||rows.length>25)throw Error('В смете может быть до 25 расходников.');
 const result=rows.map(r=>{
  if(!r||typeof r.name!=='string'||!r.name.trim()||r.name.length>100||typeof r.unit!=='string'||r.unit.length>20)throw Error('Укажи название расходника и единицу.');
  if(!Number.isFinite(r.qty)||r.qty<=0||r.qty>1000000||Math.abs(r.qty*1000-Math.round(r.qty*1000))>.000001)throw Error('Количество расходника должно быть больше нуля (до 3 знаков после запятой).');
  if(!Number.isSafeInteger(r.unitPrice)||r.unitPrice<0||r.unitPrice>maxMoney||lineCost(r)>maxMoney)throw Error('Проверь цену расходника.');
  return {name:r.name.trim(),qty:r.qty,unit:r.unit.trim()||'шт',unitPrice:r.unitPrice};
 });
 if(result.reduce((n,r)=>n+lineCost(r),0)>maxMoney)throw Error('Сумма расходников слишком большая.');
 return result;
}
export const estimateCost=allocatedEstimate;
export const estimateProfit=o=>estimateCost(o)===null?null:o.amount-estimateCost(o);
export function estimateSummary(list,month){
 const eligible=list.filter(o=>o.status!=='canceled'&&(!month||o.ordered.startsWith(month+'-')));
 const costed=eligible.filter(o=>estimateCost(o)!==null);
 return {cost:costed.reduce((n,o)=>n+estimateCost(o),0),profit:costed.reduce((n,o)=>n+estimateProfit(o),0),count:costed.length,missing:eligible.length-costed.length};
}
export function receiptData(o){
 return {number:orderNumber(o.id),client:o.client||'Без имени',items:itemsOf(o),ordered:o.ordered,due:o.due,amount:o.amount,paid:o.paid,balance:o.amount-o.paid};
}
export function order(x){
 if(!x||typeof x!=='object'||!idPattern.test(x.id??''))throw Error('Некорректный номер заказа.');
 const clean=(k,n)=>{if(typeof x[k]!=='string'||x[k].length>n)throw Error('Проверь текстовые поля.');return x[k].trim();};
 const items=Object.hasOwn(x,'items')?orderItems(x.items):null;
 const title=items?orderTitle(items):clean('title',200),client=clean('client',100),note=clean('note',1000);
 if(!title)throw Error('Напиши, что заказали.');
 if(!dateOK(x.ordered)||!dateOK(x.due)||x.due<x.ordered)throw Error('Срок не может быть раньше даты заказа.');
 if(items&&x.amount!==itemsAmount(items))throw Error('Сумма заказа изменилась. Проверь позиции.');
 if(![x.amount,x.paid].every(n=>Number.isSafeInteger(n)&&n>=0&&n<=100000000000)||x.paid>x.amount)throw Error('Оплата не может превышать сумму заказа.');
 if(!Object.hasOwn(statuses,x.status))throw Error('Выбери статус.');
 const result={id:x.id,title,client,note,ordered:x.ordered,due:x.due,amount:x.amount,paid:x.paid,status:x.status};
 // Legacy records remain byte-compatible until the owner edits them.
 // Only fields explicitly provided in JSON are included.
 if(Object.hasOwn(x,'phone'))result.phone=clean('phone',50);
 if(Object.hasOwn(x,'address'))result.address=clean('address',300);
 if(Object.hasOwn(x,'expenses'))result.expenses=expenseRows(x.expenses);
 if(items)result.items=items;
 if(Object.hasOwn(x,'paymentEvents'))result.paymentEvents=paymentEventsOf(x.paymentEvents,x.paid);
 if(Object.hasOwn(x,'printShares'))result.printShares=printSharesOf(x.printShares);
 const stage=normalizeStage(x.status,x.stage);if(stage)result.stage=stage;
 if(Object.hasOwn(x,'source')){const v=clean('source',100);if(v)result.source=v;}
 return result;
}
export function summarize(list,month){return list.reduce((s,o)=>{
 if(o.status==='canceled'||(month&&!o.ordered.startsWith(month+'-')))return s;
 return {amount:s.amount+o.amount,paid:s.paid+o.paid,due:s.due+o.amount-o.paid};
},{amount:0,paid:0,due:0});}
export const byDue=(a,b)=>a.due.localeCompare(b.due)||a.title.localeCompare(b.title,'ru');
export function csv(list){const cell=v=>{let s=String(v??'');if(/^[\s\uFEFF]*[=+@-]|^[\t\r\n]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"';};return '\uFEFF'+[['Номер','Заказ','Клиент','Телефон','Адрес','Дата заказа','Срок','Сумма (UZS)','Оплачено (UZS)','Остаток (UZS)','Смета (UZS)','Прибыль по смете (UZS)','Позиции','Расходники','Статус','Этап производства','Источник','Заметка'],...list.map(o=>[orderNumber(o.id),o.title,o.client,o.phone??'',o.address??'',o.ordered,o.due,o.amount,o.paid,o.amount-o.paid,estimateCost(o)??'',estimateProfit(o)??'',itemsOf(o).map(r=>r.name+' × '+r.qty+' × '+r.unitPrice+' = '+itemTotal(r)).join(' | '),(o.expenses??[]).map(r=>r.name+' × '+r.qty+' '+r.unit+' × '+r.unitPrice+' = '+lineCost(r)).join(' | '),statuses[o.status],o.stage?stageLabel(o.stage):'',o.source??'',o.note])].map(r=>r.map(cell).join(';')).join('\r\n');}

export const forward=Object.freeze({new:'progress',progress:'ready',ready:'done'});
export function quickChange(o,p){
 if(!p||typeof p!=='object')throw Error('Некорректная операция.');
 if(p.type==='stage')return order(moveStage(o,p.stage));
 if(p.type==='advance'&&forward[o.status])return order({...o,status:forward[o.status]});
 if(p.type==='pay'&&o.status!=='canceled'&&Number.isSafeInteger(p.received)&&p.received>0&&p.received<=o.amount-o.paid)return order({...o,paid:o.paid+p.received});
 throw Error('Заказ изменился или сумма больше остатка. Проверь карточку.');
}
export function gridFor(m){
 const start=m+'-01';
 if(!dateOK(start))throw Error('Некорректный месяц.');
 const base=new Date(start+'T00:00:00Z');const lead=(base.getUTCDay()+6)%7;
 const len=new Date(Date.UTC(base.getUTCFullYear(),base.getUTCMonth()+1,0)).getUTCDate();
 return [...Array(lead).fill(null),...Array.from({length:len},(_,i)=>offset(start,i))];
}
export function readBackup(x){
 if(x?.app!=='takto-orders'||x?.version!==1||!Array.isArray(x.orders)||x.orders.length>1000)throw Error('Нужна копия из ТАКТО. Заказы (до 1 000 записей на импорт).');
 const a=x.orders.map(order);
 if(new Set(a.map(o=>o.id)).size!==a.length)throw Error('В копии повторяются номера заказов.');
 return a;
}

export const isArchived=o=>typeof o?._archive==='string'&&o._archive.length>0;
export const archiveBatch=()=>new Date().toISOString()+'-'+crypto.randomUUID();
export const archivePattern=/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z-[a-f0-9-]{36}$/;
export function archiveIds(ids){
 if(!Array.isArray(ids)||!ids.length||ids.length>1000||ids.some(id=>typeof id!=='string'||!idPattern.test(id))||new Set(ids).size!==ids.length)throw Error('Неверный список заказов для архива.');
 return ids;
}
export function groupArchives(rows){
 const groups=new Map();
 for(const x of rows)if(isArchived(x)){const batch=x._archive;if(!groups.has(batch))groups.set(batch,[]);const {_archive,...plain}=x;groups.get(batch).push(plain);}
 return [...groups].sort(([a],[b])=>b.localeCompare(a)).map(([batch,orders])=>({batch,orders}));
}
