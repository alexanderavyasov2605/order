import {cashCategories,cashEntry,cashReport,cashToday,undatedPaid} from './cash-model.mjs?v=8';
export function initCash({preview,tg,getOrders,money,orderNumber,onAllocate,onOrder,toast,download}){
 const $=s=>document.querySelector(s),E=(tag,t,cl)=>{let e=document.createElement(tag);if(t!==null)e.textContent=t;if(cl)e.className=cl;return e;};
 const dialog=$('#cash-dialog'),form=$('#cash-form'),key='takto-cash-preview-v8';let expenses=[],loaded=false,loading=false,busy=false,draft=null;
 const btn=(text,fun,cl='light compact')=>{const b=E('button',text,cl);b.type='button';b.onclick=fun;return b};
 for(const c of cashCategories){const o=E('option',c);o.value=c;form.elements.category.append(o);}
 $('#cash-month').value=cashToday().slice(0,7);
 async function api(method='GET',id=null,data=null){
  if(preview){let a=JSON.parse(localStorage.getItem(key)||'[]');if(method==='GET')return a;if(method==='PUT'){const e=cashEntry(data),old=a.find(x=>x.id===id);if(old)return old;a.push(e);localStorage.setItem(key,JSON.stringify(a));return e;}if(method==='PATCH'){const e=a.find(x=>x.id===id);if(!e)throw Error('Расход не найден');e.voidedAt=new Date().toISOString();localStorage.setItem(key,JSON.stringify(a));return e;}}
  const r=await fetch('/api/cash'+(id?'/'+id:''),{method,headers:{Authorization:'tma '+(tg?.initData||''),'Content-Type':'application/json'},body:data?JSON.stringify(data):undefined,cache:'no-store'});const j=await r.json();if(!r.ok)throw Error(j.error||'Ошибка кассы');return method==='GET'?j.expenses:j.expense;
 }
 function render(){
  const orders=getOrders(),r=cashReport(orders,expenses,$('#cash-month').value),metric=(name,v,cl='')=>{const e=E('div',null,'metric '+cl);e.append(E('span',name),E('strong',v));return e};
  $('#cash-metrics').replaceChildren(metric('Поступило',money(r.inflow)),metric('Расходы',loaded?money(r.outflow):'—'),metric('Корректировки',money(r.corrections),r.corrections?'over':''),metric('Денежный итог',loaded?money(r.net):'—',r.net<0?'over':''));
  const unknown=$('#cash-unallocated');unknown.replaceChildren();if(r.unknown>0){const group=E('details',null,'cash-unknown');group.append(E('summary','Оплаты без даты · '+money(r.unknown)),E('p','Эти деньги не включены в отчёт по датам. Укажи дату, когда получил оплату.','muted sm'));
   orders.filter(o=>undatedPaid(o)>0).forEach(o=>{const line=E('div',null,'cash-row'),left=E('div',null);left.append(E('strong',o.title),E('small',orderNumber(o.id)+' · '+money(undatedPaid(o))));line.append(left,btn('Указать дату',()=>onAllocate(o)));group.append(line)});unknown.append(group);}
  const list=$('#cash-list');list.replaceChildren();let ops=[...r.payments.map(p=>({...p,type:'pay'})),...r.costs.map(e=>({...e,type:'expense'}))].sort((a,b)=>b.date.localeCompare(a.date));
  for(const op of ops){const row=E('div',null,'cash-row'),left=E('div',null),right=E('div',null,'cash-right');
   if(op.type==='pay'){left.append(E('strong',op.kind==='correction'?'Корректировка оплаты':'Оплата · '+op.title),E('small',op.date+' · '+orderNumber(op.orderId)));right.append(E('strong',(op.amount>0?'+':'')+money(op.amount),op.amount<0?'stock-negative':'stock-positive'),btn('Заказ',()=>onOrder(op.orderId)));}
   else {left.append(E('strong',op.category+(op.voidedAt?' · отменён':'')),E('small',op.date+(op.note?' · '+op.note:'')));right.append(E('strong',op.voidedAt?'—':'−'+money(op.amount),'stock-negative'));if(!op.voidedAt)right.append(btn('Отменить',()=>voidExpense(op)))}
   row.append(left,right);list.append(row);
  }
  if(!ops.length)list.append(E('p',loaded?'Нет операций за этот период.':'Расходы ещё не загружены.','empty'));$('#cash-add').disabled=!loaded;$('#cash-export').disabled=!loaded;
 }
 async function load(){if(loading||busy)return;loading=true;$('#cash-status').textContent='Загружаю расходы…';try{expenses=await api();loaded=true;$('#cash-status').textContent='';render()}catch(e){$('#cash-status').textContent=e.message||'Ошибка кассы'}finally{loading=false}}
 async function voidExpense(e){if(busy||!confirm('Отменить расход '+money(e.amount)+'? Запись останется в истории, но сумма больше не уменьшит итог.'))return;busy=true;try{const saved=await api('PATCH',e.id);expenses=expenses.map(x=>x.id===e.id?saved:x);render();toast('Расход отменён',true)}catch(err){toast(err.message)}finally{busy=false}}
 $('#cash-add').onclick=()=>{if(!loaded||busy)return;form.reset();draft=crypto.randomUUID();form.elements.date.value=form.elements.date.max=cashToday();$('#cash-form-error').textContent='';dialog.showModal()};
 $('#cash-close').onclick=()=>{if(!busy)dialog.close()};dialog.addEventListener('cancel',e=>{if(busy)e.preventDefault()});
 form.onsubmit=async e=>{e.preventDefault();if(busy)return;busy=true;$('#cash-save').disabled=true;$('#cash-close').disabled=true;try{const raw=cashEntry({id:draft,date:form.elements.date.value,amount:Number(form.elements.amount.value),category:form.elements.category.value,note:form.elements.note.value});const saved=await api('PUT',draft,raw);expenses=expenses.filter(x=>x.id!==saved.id).concat(saved);dialog.close();render();toast('Расход записан',true)}catch(err){$('#cash-form-error').textContent=err.message}finally{busy=false;$('#cash-save').disabled=false;$('#cash-close').disabled=false}};
 $('#cash-month').oninput=render;$('#cash-refresh').onclick=load;$('#cash-export').onclick=()=>download(JSON.stringify({app:'takto-cash',version:1,expenses},null,2),'application/json','TAKTO-cash.json');
 return {load,render};
}
