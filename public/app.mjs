import {statuses,today,offset,active,byDue,order,summarize,csv,forward,quickChange,gridFor,readBackup} from './model.mjs';
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)], E=(tag,t,cls)=>{let e=document.createElement(tag);if(t!==null)e.textContent=t;if(cls)e.className=cls;return e;};
const preview=document.body.dataset.mode==='preview', key='takto-orders-preview-v1';
const tg=window.Telegram?.WebApp;const d=$('#editor'), form=$('#form');let records=[],editId=null,clock=today(),timer,busy=false,quickBusy=false,calMonth=clock.slice(0,7),calDay=clock,payId=null;
const money=n=>new Intl.NumberFormat('ru-RU').format(n)+' сум';
const date=s=>new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'short',timeZone:'UTC'}).format(new Date(s));
const list=async(method='GET',data,id)=>{
 if(preview){const map=new Map(JSON.parse(localStorage.getItem(key)||'[]').map(x=>[x.id,x]));if(method==='GET')return [...map.values()];if(method==='DELETE')map.delete(id);else if(method==='PATCH'){const prev=map.get(id);if(!prev||data.expected!==JSON.stringify(prev))throw Error('Заказ изменился. Обнови страницу.');data=quickChange(prev,data);map.set(id,data);}else if(method==='POST'){for(const x of readBackup(data))if(!map.has(x.id))map.set(x.id,x);data=[...map.values()];}else map.set(data.id,data);localStorage.setItem(key,JSON.stringify([...map.values()]));return data;}
 let r;try{r=await fetch('/api/orders'+(id?'/'+id:''),{method,headers:{Authorization:'tma '+(tg?.initData||''),'Content-Type':'application/json'},body:data?JSON.stringify(data):undefined,cache:'no-store'});}catch{throw Error('Нет связи. Попробуй ещё раз.');}
 let j;try{j=await r.json();}catch{throw Error('Не удалось получить ответ сервера.');}
 if(!r.ok)throw Error(j.error||'Не удалось сохранить заказ.');return j.orders??j.order;
};
function toast(t){const e=$('#toast');e.textContent=t;e.hidden=false;clearTimeout(timer);timer=setTimeout(()=>e.hidden=true,2300);}
function metric(label,value,cls=''){const e=E('div',null,'metric '+cls);e.append(E('span',label),E('strong',String(value)));return e;}
function action(label, fn, extra=''){const b=E('button',label,'light '+extra);b.type='button';b.onclick=fn;return b;}
function replace(saved){records=records.filter(x=>x.id!==saved.id).concat(saved);render();}
async function quick(o,p){
 if(quickBusy)throw Error('Сохраняю другое изменение.');
 quickBusy=true;
 try{const saved=await list('PATCH',{...p,expected:JSON.stringify(o)},o.id);replace(saved);return saved;}
 finally{quickBusy=false;}
}
function fill(selector,arr,empty){const node=$(selector);if(!arr.length){node.replaceChildren(E('p',empty,'empty'));return;}
 node.replaceChildren(...arr.map(o=>{
  const b=E('button',null,'row'), left=E('span',null), right=E('span',null,'right');
  const late=active(o)&&o.due<clock;
  const until=o.due===clock?'Сегодня':o.due===offset(clock,1)?'Завтра':date(o.due);
  const leftSub=(o.client?o.client+' · ':'')+'Заказ '+date(o.ordered)+' · Срок '+until;
  left.append(E('strong',o.title),E('small',leftSub));right.append(E('small',money(selector==='#outstanding'?o.amount-o.paid:o.amount)),E('span',late?'Просрочен':statuses[o.status],'pill'+(late?' over':'')));
  b.type='button';b.append(left,right);b.addEventListener('click',()=>open(o));const wrap=E('div',null,'row-wrap'), controls=E('div',null,'quick');wrap.append(b);
  if(forward[o.status]&&selector!=='#outstanding'){const title={new:'В работу',progress:'Готово',ready:'Выдан'}[o.status];controls.append(action(title,async ev=>{const button=ev.currentTarget;button.disabled=true;try{await quick(o,{type:'advance'});toast('Статус обновлён');}catch(err){toast(err.message);}finally{button.disabled=false;}},'status-go'));}
  if(o.status!=='canceled'&&o.paid<o.amount)controls.append(action('+ Оплата',()=>openPay(o)));
  if(controls.childElementCount)wrap.append(controls);return wrap;
 }));
}
function render(){
 clock=today();$('#today').textContent='ТАШКЕНТ / '+date(clock);
 let opened=records.filter(active).sort(byDue);
 $('#alerts').replaceChildren(metric('В работе',opened.length),metric('Сдать сегодня',opened.filter(x=>x.due===clock).length),metric('Просрочено',opened.filter(x=>x.due<clock).length,'over'));
 fill('#urgent',opened.filter(x=>x.due<=clock),'На сегодня всё сделано. Просрочек нет.');
 fill('#soon',opened.filter(x=>x.due>clock&&x.due<=offset(clock,7)),'Пока нет заказов на следующие 7 дней.');
 renderCal(opened);
 let f=$('#filter').value,q=$('#search').value.trim().toLocaleLowerCase('ru');
 fill('#order-list',[...records].sort(byDue).filter(o=>(f==='all'||(f==='open'?active(o):o.status===f))&&[o.title,o.client,o.note].join(' ').toLocaleLowerCase('ru').includes(q)),'Нет заказов по этому фильтру.');
 let month=$('#month').value;
 const sums=summarize(records,month);
 $('#totals').replaceChildren(metric('Сумма заказов',money(sums.amount)),metric('Уже оплачено',money(sums.paid)),metric('Осталось получить',money(sums.due)));
 const bar=E('div',null,'bar'), i=E('i',null), pct=sums.amount?Math.round(100*sums.paid/sums.amount):0; i.style.width=pct+'%';bar.setAttribute('aria-label','Оплачено '+pct+'%');bar.append(i);$('#bar').replaceChildren(bar,E('span','Оплачено '+pct+'%','muted'));
 fill('#outstanding',records.filter(o=>o.status!=='canceled'&&o.paid<o.amount&&(!month||o.ordered.startsWith(month+'-'))).sort(byDue),'Неоплаченных заказов нет.');
}
function renderCal(opened){
 const cal=$('#cal-grid'), weeks=['Пн','Вт','Ср','Чт','Пт','Сб','Вс'];const months=new Intl.DateTimeFormat('ru-RU',{month:'long',year:'numeric',timeZone:'UTC'});
 $('#cal-month').textContent=months.format(new Date(calMonth+'-01T00:00:00Z'));
 const counts=new Map();for(const o of opened)counts.set(o.due,(counts.get(o.due)||0)+1);
 cal.replaceChildren(...weeks.map(x=>E('span',x,'dow')),...gridFor(calMonth).map(k=>{
 if(!k)return E('span',null);const n=counts.get(k)||0,b=E('button',null,n&&k<clock?'late':'');
 b.type='button';b.setAttribute('aria-label',date(k)+', активных заказов: '+n);b.setAttribute('aria-pressed',String(k===calDay));if(k===clock)b.setAttribute('aria-current','date');
 b.append(E('strong',String(+k.slice(-2))),E('small',n?String(n):''));b.onclick=()=>{calDay=k;renderCal(opened);cal.querySelector('[aria-pressed=true]')?.focus();};return b;
 }));
 $('#cal-day').textContent=(calDay===clock?'Сегодня, ':'')+date(calDay);
 $('#cal-add').hidden=calDay<clock;
 fill('#day-list',records.filter(o=>o.due===calDay&&o.status!=='canceled').sort(byDue),'На этот день заказов нет.');
}
function shiftMonth(n){const base=new Date(calMonth+'-01T00:00:00Z');base.setUTCMonth(base.getUTCMonth()+n);calDay=base.toISOString().slice(0,10);calMonth=calDay.slice(0,7);render();}
$('#cal-prev').onclick=()=>shiftMonth(-1);$('#cal-next').onclick=()=>shiftMonth(1);$('#cal-now').onclick=()=>{calDay=today();calMonth=calDay.slice(0,7);render();};
$('#cal-add').onclick=()=>open(null,calDay);
const payDialog=$('#payment'), pf=$('#payment-form');
function openPay(o){
 payId=o.id;pf.elements.received.value='';pf.elements.received.max=o.amount-o.paid;
 $('#payment-context').textContent=o.title+' · Остаток '+money(o.amount-o.paid);
 $('#payment-error').textContent='';payDialog.showModal();
}
$('#payment-full').onclick=()=>{pf.elements.received.value=pf.elements.received.max;};
$('#payment-close').onclick=()=>{if(!quickBusy)payDialog.close();};
payDialog.addEventListener('cancel',e=>{if(quickBusy)e.preventDefault();});
pf.onsubmit=async e=>{e.preventDefault();if(quickBusy)return;const o=records.find(x=>x.id===payId);
 if(!o){$('#payment-error').textContent='Заказ не найден.';return;}
 $('#payment-save').disabled=true;
 try{await quick(o,{type:'pay',received:Number(pf.elements.received.value)});payDialog.close();toast('Оплата записана');}
 catch(e){$('#payment-error').textContent=e.message;}finally{$('#payment-save').disabled=false;}
};
function open(o,due=clock,copy=false){
 editId=copy?null:o?.id??null; const v=copy?{...o,ordered:clock,due:clock,paid:0,status:'new'}:o??{title:'',client:'',note:'',ordered:clock,due,amount:'',paid:0,status:'new'};
 for(const k of Object.keys(v)){if(form.elements.namedItem(k))form.elements[k].value=v[k];}
 $('#editor-title').textContent=editId?'Редактировать заказ':'Новый заказ';$('#remove').hidden=!editId;$('#duplicate').hidden=!editId;$('#form-error').textContent='';d.showModal();
}
function busyState(v){busy=v;for(const el of ['#save','#close','#remove','#duplicate'])$(el).disabled=v;}
d.addEventListener('cancel',e=>{if(busy)e.preventDefault();});
$('#close').onclick=()=>d.close();$('#duplicate').onclick=()=>{const o=records.find(x=>x.id===editId);if(o){d.close();open(o,clock,true);}};$$('[data-new]').forEach(b=>b.onclick=()=>open());
form.onsubmit=async e=>{e.preventDefault();if(busy)return;$('#form-error').textContent='';busyState(true);
 try{const fields=Object.fromEntries(new FormData(form));const v=order({...fields,id:editId??crypto.randomUUID(),amount:Number(fields.amount),paid:Number(fields.paid)});
 const saved=await list('PUT',v,v.id);records=records.filter(x=>x.id!==saved.id).concat(saved);d.close();render();toast('Заказ сохранён');}
 catch(e){$('#form-error').textContent=e.message;}finally{busyState(false);}
};
$('#remove').onclick=async()=>{if(!editId||busy||!confirm('Удалить этот заказ? Отменить удаление нельзя.'))return;busyState(true);
 try{await list('DELETE',null,editId);records=records.filter(x=>x.id!==editId);d.close();render();toast('Заказ удалён');}
 catch(e){$('#form-error').textContent=e.message;}finally{busyState(false);}
};
function tab(which){if(!['home','orders','calendar','money'].includes(which))which='home';$$('[data-tab]').forEach(b=>b.dataset.tab===which?b.setAttribute('aria-current','page'):b.removeAttribute('aria-current'));$$('.page').forEach(p=>p.hidden=p.id!==which);}
$$('[data-tab]').forEach(b=>b.onclick=()=>{const hash='#'+b.dataset.tab;if(location.hash!==hash)location.hash=hash;else tab(b.dataset.tab);});window.addEventListener('hashchange',()=>tab(location.hash.slice(1)));
for(const s of ['#filter','#search','#month'])$(s).addEventListener('input',render);
function download(content,type,name){const blob=new Blob([content],{type}),u=URL.createObjectURL(blob),a=E('a',null);a.href=u;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),1500);}
$('#export').onclick=()=>{download(csv([...records].sort(byDue)),'text/csv;charset=utf-8','TAKTO-orders.csv');toast('CSV со всеми заказами скачан');};
$('#backup').onclick=()=>download(JSON.stringify({app:'takto-orders',version:1,orders:records},null,2),'application/json','TAKTO-orders-'+clock+'.json');
$('#restore').onclick=()=>$('#restore-file').click();
$('#restore-file').onchange=async e=>{const file=e.target.files[0];e.target.value='';if(!file)return;
 const status=$('#restore-msg'),button=$('#restore');button.disabled=true;
 try{if(file.size>4000000)throw Error('Файл копии слишком большой.');const backup=JSON.parse(await file.text()), parsed=readBackup(backup);const before=new Set((await list()).map(x=>x.id));
 if(!confirm('Добавить заказы из копии ('+parsed.length+' записей)? Совпадающие номера будут пропущены.'))return;
 records=await list('POST',backup);const added=parsed.filter(x=>!before.has(x.id)&&records.some(o=>o.id===x.id)).length;
 status.textContent='Добавлено: '+added+' · Пропущено: '+(parsed.length-added);render();
 }catch(e){status.textContent=e instanceof SyntaxError?'Неверный формат файла.':e.message;}finally{button.disabled=false;}
};
async function init(){
 if(!preview&&!tg?.initData){$('#gate').textContent='Открой кабинет кнопкой меню бота в Telegram. В обычном браузере заказы недоступны.';return;}
 if(preview){$('#mode-label').textContent='Превью · этот браузер';}else{tg.ready();tg.expand();$('#mode-label').textContent='Облачное сохранение';}
 try{records=await list();$('#month').value=clock.slice(0,7);render();tab(location.hash.slice(1));$('#gate').hidden=true;$('#app').hidden=false;}
 catch(e){$('#gate').textContent=e.message;}
}
init();
