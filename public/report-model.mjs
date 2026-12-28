import {today,offset,active,orderNumber} from './model.mjs';
import {undatedPaid} from './cash-model.mjs';
const money=n=>new Intl.NumberFormat('ru-RU').format(n)+' сум';
const quantity=n=>new Intl.NumberFormat('ru-RU',{maximumFractionDigits:3}).format(n);
const safe=s=>String(s??'').replace(/[\r\n\t]/g,' ').slice(0,100);
export function reportHour(now){return Number(new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Tashkent',hour:'2-digit',hourCycle:'h23'}).format(now))}
export function reportSettings(raw){if(typeof raw?.enabled!=='boolean'||!Number.isInteger(raw.hour)||raw.hour<0||raw.hour>23)throw Error('Выбери час отчёта (0–23).');return {enabled:raw.enabled,hour:raw.hour}}
export function dailyReport(orders,expenses,stock,now=new Date()){
 const day=today(now),tm=offset(day,1),visible=orders.filter(o=>!o._archive),opened=visible.filter(active);
 const paid=visible.flatMap(o=>o.paymentEvents??[]).filter(p=>p.date===day);
 const incoming=paid.filter(p=>p.amount>0).reduce((n,p)=>n+p.amount,0),corrections=paid.filter(p=>p.amount<0).reduce((n,p)=>n+p.amount,0);
 const outgoing=expenses.filter(e=>e.date===day&&!e.voidedAt).reduce((n,e)=>n+e.amount,0),unknown=visible.reduce((n,o)=>n+Math.max(0,undatedPaid(o)),0);
 const created=visible.filter(o=>o.ordered===day&&o.status!=='canceled'),dueToday=opened.filter(o=>o.due===day),late=opened.filter(o=>o.due<day),tomorrow=opened.filter(o=>o.due===tm);
 const low=stock.filter(s=>s.qty<=s.minimum).sort((a,b)=>a.qty-b.qty||String(a.name).localeCompare(String(b.name),'ru'));
 const lines=['TAKTO. | Итоги дня '+day.split('-').reverse().join('.'),'','💳 Касса','Поступило: '+money(incoming),'Расходы: '+money(outgoing)];
 if(corrections)lines.push('Корректировки: '+money(corrections));
 lines.push('Денежный итог: '+money(incoming+corrections-outgoing)+' (не чистая прибыль)');
 if(unknown)lines.push('Оплаты без даты (все заказы): '+money(unknown));
 lines.push('','📦 Заказы','Новых за день: '+created.length+' · сумма '+money(created.reduce((n,o)=>n+o.amount,0)),'Сегодня ещё сдать: '+dueToday.length,'Просрочено: '+late.length,'На завтра: '+tomorrow.length);
 for(const o of tomorrow.slice(0,5))lines.push('• '+orderNumber(o.id)+' '+safe(o.title));
 if(tomorrow.length>5)lines.push('Ещё '+(tomorrow.length-5)+' в календаре.');
 lines.push('',stock.length?'🛒 Склад · к закупке: '+low.length:'🛒 Склад · остатки пока не внесены');
 for(const s of low.slice(0,6))lines.push('• '+safe(s.name)+' — '+quantity(s.qty)+' '+safe(s.unit)+' (мин. '+quantity(s.minimum)+')');
 if(low.length>6)lines.push('Ещё '+(low.length-6)+' в кабинете.');
 
 if(stock.length&&!late.length&&!dueToday.length&&!tomorrow.length&&!low.length)lines.push('','Всё спокойно. Можно закрывать день.');
 return {day,incoming,outgoing,corrections,net:incoming+corrections-outgoing,created:created.length,dueToday:dueToday.length,late:late.length,tomorrow:tomorrow.length,low:low.length,text:lines.join('\n')};
}
