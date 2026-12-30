import {receiptPaper,paperCaption,printThermal,downloadThermalPdf} from './thermal-print.mjs?v=22';
import {createLocalPaymentSettings,paymentCaption,receiptClipboardFormats,receiptSharePayload} from './payment-copy.mjs?v=19';
import {initReferences} from './references.mjs?v=1';
import {requestApi,connectionMode,configureTransport,transportLabel,diagnoseTransport} from './transport.mjs?v=12';
import {initConveyor} from './conveyor.mjs?v=10';
import {stageLabel} from './conveyor-model.mjs?v=10';
import {initProcurement} from './procurement.mjs?v=19';
import {initInsights} from './insights.mjs?v=10';
import {initReport} from './report-ui.mjs?v=17';
import {initTech} from './tech-ui.mjs?v=9';
import {initPrintBatch} from './print-batch.mjs?v=12';
import {allocatedEstimate,printCost,isSharedExpense} from './print-model.mjs?v=10';
import {initRecipes} from './recipes.mjs?v=12';
import {parseQuickOrder} from './quick-order.mjs?v=21';
import {initCash} from './cash.mjs?v=12';
import {withPayment,undatedPaid} from './cash-model.mjs?v=10';
import {initSuppliers} from './suppliers.mjs?v=24';
import {initStock} from './stock.mjs?v=12';
import {catalogPresets,presetChoices,presetTarget} from './presets.mjs?v=6';
import {statuses,today,offset,active,byDue,order,summarize,csv,forward,quickChange,gridFor,readBackup,orderNumber,legacyOrderNumber,orderCode,orderItems,itemTotal,itemsAmount,orderTitle,itemsOf,expenseRows,lineCost,estimateCost,estimateProfit,estimateSummary,isArchived,archiveBatch,archiveIds,groupArchives} from './model.mjs?v=10';
import {drawReceipt} from './receipt.mjs?v=5';
import {initLabel} from './label.mjs?v=22';
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)], E=(tag,t,cls)=>{let e=document.createElement(tag);if(t!==null)e.textContent=t;if(cls)e.className=cls;return e;};
const preview=document.body.dataset.mode==='preview', key='takto-orders-preview-v1';
const tg=window.Telegram?.WebApp;const d=$('#editor'), form=$('#form');let records=[],editId=null,clock=today(),timer,busy=false,quickBusy=false,calMonth=clock.slice(0,7),calDay=clock,payId=null;
const money=n=>new Intl.NumberFormat('ru-RU').format(n)+' сум';
const date=s=>new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'short',timeZone:'UTC'}).format(new Date(s));
const list=async(method='GET',data,id)=>{
 if(preview){const map=new Map(JSON.parse(localStorage.getItem(key)||'[]').map(x=>[x.id,x]));const visible=()=>[...map.values()].filter(x=>!isArchived(x));
 if(id==='archive'){if(method==='GET')return {batches:groupArchives([...map.values()])};if(method==='POST'){const ids=archiveIds(data.ids),batch=archiveBatch();let archived=0;for(const key of ids){const o=map.get(key);if(o&&!isArchived(o)){map.set(key,{...o,_archive:batch});archived++;}}localStorage.setItem(key,JSON.stringify([...map.values()]));return {batch,archived,orders:visible()};}if(method==='PUT'){let restored=0;for(const [key,o]of map)if(o._archive===data.batch){const {_archive,...plain}=o;map.set(key,plain);restored++}localStorage.setItem(key,JSON.stringify([...map.values()]));return {restored,orders:visible()};}}
 if(method==='GET')return visible();if(method==='DELETE'){const prev=map.get(id);if(prev?.paymentEvents?.length||prev?.printShares?.length)throw Error('Заказ связан с кассой или складом. Используй архив.');if(!isArchived(prev))map.delete(id);}else if(method==='PATCH'){const prev=map.get(id);if(!prev||isArchived(prev)||data.expected!==JSON.stringify(order(prev)))throw Error('Заказ изменился. Обнови страницу.');data=order(data.type==='allocate'?withPayment(prev,prev,{date:data.date,allocate:data.received}):withPayment(prev,quickChange(prev,data),{date:data.type==='pay'?data.date:''}));map.set(id,data);}else if(method==='POST'){for(const x of readBackup(data))if(!map.has(x.id))map.set(x.id,x);data=visible();}else{const previous=map.get(id);if(isArchived(previous))throw Error('Заказ в архиве.');if(Object.hasOwn(data,'expected')&&(data.expected===null?!!previous:!previous||JSON.stringify(order(previous))!==data.expected))throw Error('Заказ изменился. Обнови страницу.');if(previous?.printShares)data.printShares=previous.printShares;if(previous?.stage&&!Object.hasOwn(data,'stage'))data.stage=previous.stage;if(previous?.source&&!Object.hasOwn(data,'source'))data.source=previous.source;data=order(withPayment(previous,order(data),{date:data.paymentDate}));map.set(data.id,data);}localStorage.setItem(key,JSON.stringify([...map.values()]));return data;}
 let r;try{r=await requestApi('/api/orders'+(id?'/'+id:''),{method,body:data},tg);}catch(e){throw Error(e?.message?.includes('Нет связи')?e.message:'Нет связи. Обнови кабинет и проверь соединение.');}
 let j;try{j=await r.json();}catch{throw Error('Не удалось получить ответ сервера.');}
 if(!r.ok)throw Error(j.error||'Не удалось сохранить заказ.');return id==='archive'?j:j.orders??j.order;
};
function haptic(kind='light'){try{if(preview)return;if(kind==='success')tg?.HapticFeedback?.notificationOccurred('success');else tg?.HapticFeedback?.impactOccurred('light')}catch{}}
function toast(t,success=false){const e=$('#toast');if(success)haptic('success');e.textContent=success?'✓ '+t:t;e.hidden=false;e.classList.remove('toast-in');void e.offsetWidth;e.classList.add('toast-in');clearTimeout(timer);timer=setTimeout(()=>e.hidden=true,2300);}
function metric(label,value,cls='',onClick=null){const e=E(onClick?'button':'div',null,'metric '+cls+(onClick?' metric-action':''));e.append(E('span',label),E('strong',String(value)));if(onClick){e.type='button';e.onclick=onClick}return e;}
function showOrders(filter='all'){haptic();$('#filter').value=filter;$('#search').value='';render();navigateTab('orders');}
function matchesFilter(o,f){return f==='all'||(f==='open'?active(o):f==='today'?active(o)&&o.due===clock:f==='late'?active(o)&&o.due<clock:f==='week'?active(o)&&o.due>=clock&&o.due<=offset(clock,7):o.status===f);}

function action(label, fn, extra=''){const b=E('button',label,'light '+extra);b.type='button';b.onclick=fn;return b;}
function replace(saved){records=records.filter(x=>x.id!==saved.id).concat(saved);render();}
async function quick(o,p){
 if(quickBusy)throw Error('Сохраняю другое изменение.');
 quickBusy=true;
 try{const saved=await list('PATCH',{...p,expected:JSON.stringify(order(o))},o.id);replace(saved);haptic('success');return saved;}
 finally{quickBusy=false;}
}
function savedStatus(status){return status==='ready'?'Заказ выдан!':'Статус обновлён'}
function fill(selector,arr,empty){const node=$(selector);if(!arr.length){node.replaceChildren(E('p',empty,'empty'));return;}
 node.replaceChildren(...arr.map(o=>{
  const b=E('button',null,'row'), left=E('span',null), right=E('span',null,'right');
  const late=active(o)&&o.due<clock;
  const until=o.due===clock?'Сегодня':o.due===offset(clock,1)?'Завтра':date(o.due);
  const leftSub=orderNumber(o.id)+' · '+(o.client?o.client+' · ':'')+date(o.ordered)+' · Срок '+until;
  left.append(E('strong',o.title),E('small',leftSub));if(estimateCost(o)!==null&&selector==='#order-list')left.append(E('small',(o.printShares?.length&&!o.expenses?.length?'Только печать ':'Смета ')+money(estimateCost(o))+' · остаток до других затрат '+money(estimateProfit(o))));right.append(E('small',money(selector==='#outstanding'?o.amount-o.paid:o.amount)),E('span',late?'Просрочен':o.stage?stageLabel(o.stage):statuses[o.status],'pill'+(late?' over':'')));
  b.type='button';b.append(left,right);b.addEventListener('click',()=>open(o));const wrap=E('div',null,'row-wrap'), controls=E('div',null,'quick');wrap.append(b);
  if(forward[o.status]&&selector!=='#outstanding'){const title={new:'В работу',progress:'Готово',ready:'Выдан'}[o.status];controls.append(action(title,async ev=>{const button=ev.currentTarget;button.disabled=true;try{const saved=await quick(o,{type:'advance'});toast(savedStatus(o.status));if(saved.status==='ready')recipes.production(saved);}catch(err){toast(err.message);}finally{button.disabled=false;}},'status-go'));}
  if(o.status!=='canceled'&&o.paid<o.amount)controls.append(action('+ Оплата',()=>openPay(o)));
  if(selector==='#order-list'||selector==='#urgent'||selector==='#day-list')controls.append(action('Чек',()=>showReceipt(o)),action('Бирка',()=>label.open(o),'label-action'));if(['ready','done'].includes(o.status)&&selector!=='#outstanding')controls.append(action('Материалы',()=>recipes.production(o)));if(selector==='#order-list')controls.append(action('Копировать',()=>copyOrder(o),'copy-order'));if(controls.childElementCount)wrap.append(controls);return wrap;
 }));
}
function render(){
 clock=today();$('#archive-reset').disabled=!records.length||archiveBusy;$('#today').textContent='ТАШКЕНТ / '+date(clock);
 let opened=records.filter(active).sort(byDue);
 const todayDue=opened.filter(x=>x.due===clock).length,late=opened.filter(x=>x.due<clock).length;$('#alerts').replaceChildren(metric('В работе',opened.length,'',()=>showOrders('open')),metric('Сдать сегодня',todayDue,'',()=>showOrders('today')),metric('Просрочено',late,'over',()=>showOrders('late')));
 $('#daily-done').textContent=late||todayDue?'В фокусе: '+(late+todayDue):'Сегодня всё спокойно';$('#daily-caption').textContent=late?'Начни с просроченных: '+late:todayDue?'К сдаче сегодня: '+todayDue:'Нет срочных заказов';
 fill('#urgent',opened.filter(x=>x.due<=clock),'На сегодня всё сделано. Просрочек нет.');
 fill('#soon',opened.filter(x=>x.due>clock&&x.due<=offset(clock,7)),'Пока нет заказов на следующие 7 дней.');
 renderCal(opened);
 let f=$('#filter').value,q=$('#search').value.trim().toLocaleLowerCase('ru');
 fill('#order-list',[...records].sort(byDue).filter(o=>matchesFilter(o,f)&&[orderNumber(o.id),legacyOrderNumber(o.id),o.title,...(o.items??[]).map(r=>r.name),o.client,o.phone,o.address,o.note].join(' ').toLocaleLowerCase('ru').includes(q)),'Нет заказов по этому фильтру.');
 let month=$('#month').value;
 const sums=summarize(records,month);
 $('#totals').replaceChildren(metric('Сумма заказов',money(sums.amount)),metric('Уже оплачено',money(sums.paid)),metric('Осталось получить',money(sums.due)));
 const est=estimateSummary(records,month);$('#estimate-totals').replaceChildren(metric('Расходники по смете',est.count?money(est.cost):'—'),metric('Результат по известным затратам',est.count?money(est.profit):'—',est.profit<0?'over':''));const partial=records.filter(o=>o.status!=='canceled'&&(!month||o.ordered.startsWith(month+'-'))&&o.printShares?.length&&!o.expenses?.length).length;$('#estimate-coverage').textContent='С затратами: '+est.count+' · без затрат: '+est.missing+(partial?' · только печать: '+partial:'')+'. Это результат по внесённым затратам, не чистая прибыль.';
 const bar=E('div',null,'bar'), i=E('i',null), pct=sums.amount?Math.round(100*sums.paid/sums.amount):0; i.style.width=pct+'%';bar.setAttribute('aria-label','Оплачено '+pct+'%');bar.append(i);$('#bar').replaceChildren(bar,E('span','Оплачено '+pct+'%','muted'));
 cash.render();
 fill('#outstanding',records.filter(o=>o.status!=='canceled'&&o.paid<o.amount&&(!month||o.ordered.startsWith(month+'-'))).sort(byDue),'Неоплаченных заказов нет.');
 conveyor.render();insights.render();procurement.render();
}
$('#daily-orders').onclick=()=>showOrders('all');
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
const payDialog=$('#payment'), pf=$('#payment-form');let payMode='pay';
function openPay(o,mode='pay'){
 payMode=mode;const limit=mode==='allocate'?undatedPaid(o):o.amount-o.paid;
 payId=o.id;pf.elements.received.value='';pf.elements.received.max=limit;pf.elements.date.value=pf.elements.date.max=today();
 $('#payment-context').textContent=o.title+' · '+(mode==='allocate'?'Без даты ':'Остаток ')+money(limit);$('#payment-amount-label').firstChild.textContent=mode==='allocate'?'Сумма с известной датой, сум':'Получено сейчас, сум';$('#payment-save').textContent=mode==='allocate'?'Указать дату':'Записать';$('#payment-full').textContent=mode==='allocate'?'Вся сумма':'Весь остаток';
 $('#payment-error').textContent='';payDialog.showModal();
}
$('#payment-full').onclick=()=>{pf.elements.received.value=pf.elements.received.max;};
$('#payment-close').onclick=()=>{if(!quickBusy)payDialog.close();};
payDialog.addEventListener('cancel',e=>{if(quickBusy)e.preventDefault();});
pf.onsubmit=async e=>{e.preventDefault();if(quickBusy)return;const o=records.find(x=>x.id===payId);
 if(!o){$('#payment-error').textContent='Заказ не найден.';return;}
 $('#payment-save').disabled=true;
 try{await quick(o,{type:payMode,received:Number(pf.elements.received.value),date:pf.elements.date.value});payDialog.close();toast(payMode==='allocate'?'Дата записана':'Оплата записана');}
 catch(e){$('#payment-error').textContent=e.message;}finally{$('#payment-save').disabled=false;}
};
let editExpected=null,draftId=null,receiptOrder=null,receiptResult=null,receiptBlob=null,receiptGeneration=0;
const receiptDialog=$('#receipt-dialog');
function expenseInput(label,type,value,cls,extra={}){
 const wrap=E('label',label);const input=E('input',null,cls);input.type=type;input.value=value??'';for(const [k,v] of Object.entries(extra))input.setAttribute(k,v);wrap.append(input);input.addEventListener('input',updateEstimate);return wrap;
}
function itemInput(label,type,value,cls,extra={}){
 const wrap=E('label',label),input=E('input',null,cls);input.type=type;input.value=value??'';for(const [k,v] of Object.entries(extra))input.setAttribute(k,v);wrap.append(input);input.addEventListener('input',updateItems);return wrap;
}
function readItems(){return $$('.item-row').map(r=>({name:r.querySelector('.item-name').value,qty:Number(r.querySelector('.item-qty').value),unitPrice:Number(r.querySelector('.item-price').value)}))}
function addItem(r={name:'',qty:1,unitPrice:''}){
 const root=$('#item-rows');if(root.childElementCount>=25){toast('До 25 позиций в заказе');return}
 const row=E('div',null,'item-row'),top=E('div',null,'item-top'),fields=E('div',null,'item-fields'),remove=E('button','×','danger'),total=E('div','—','item-total');
 remove.type='button';remove.setAttribute('aria-label','Удалить позицию');remove.onclick=()=>{row.remove();if(!root.childElementCount)addItem();updateItems()};
 top.append(itemInput('Товар','text',r.name,'item-name',{required:'required',maxlength:'200',list:'item-suggestions',placeholder:'Kinder, блокнот…'}),remove);
 fields.append(itemInput('Количество','number',r.qty,'item-qty',{required:'required',min:'1',max:'1000000',step:'1',inputmode:'numeric'}),itemInput('Цена за шт., сум','number',r.unitPrice,'item-price',{required:'required',min:'0',max:'100000000000',step:'1',inputmode:'numeric'}));
 const full=E('p',r.name||'','item-full-name muted');full.hidden=(r.name||'').length<42;row.append(top,full,fields,total);root.append(row);updateItems();
}
function updateItems(){
 const rows=$$('.item-row');let total=0,complete=rows.length>0;
 rows.forEach(r=>{const n=r.querySelector('.item-name').value.trim(),q=r.querySelector('.item-qty').value,p=r.querySelector('.item-price').value,qty=Number(q),price=Number(p);const ok=q!==''&&p!==''&&Number.isSafeInteger(qty)&&qty>0&&Number.isSafeInteger(price)&&price>=0;
  const full=r.querySelector('.item-full-name');if(full){full.textContent=n;full.hidden=n.length<42;}complete=complete&&ok&&!!n;if(ok){const sum=qty*price;total+=sum;r.querySelector('.item-total').textContent=money(sum)}else r.querySelector('.item-total').textContent='—';
 });
 form.elements.amount.value=total;form.elements.title.value=orderTitle(readItems().filter(r=>r.name.trim()));$('#item-sum').textContent=money(total);updateEstimate();markQuickChoices();
}
$('#add-item').onclick=()=>{haptic();addItem();$('#item-rows .item-row:last-child .item-name')?.focus()};
function applyPreset(p){
 const rows=$$('.item-row'),current=rows.map(r=>({name:r.querySelector('.item-name').value,qty:Number(r.querySelector('.item-qty').value),unitPrice:Number(r.querySelector('.item-price').value),priceEmpty:r.querySelector('.item-price').value===''}));
 const target=presetTarget(current,p);
 if(target.type==='fill'){const r=rows[target.index];r.querySelector('.item-name').value=p.name;r.querySelector('.item-qty').value=1;r.querySelector('.item-price').value=p.unitPrice;}
 else if(target.type==='increment')rows[target.index].querySelector('.item-qty').value=current[target.index].qty+1;
 else {if(rows.length>=25){toast('До 25 позиций в заказе');return}addItem({name:p.name,qty:1,unitPrice:p.unitPrice});}
 haptic();updateItems();toast('Добавлено: '+p.name);
}
function renderPresets(){
 const grid=$('#preset-grid'),choices=presetChoices(records,$('#preset-search').value);grid.replaceChildren();
 for(const p of choices){const b=E('button',null,'preset-item');b.type='button';b.append(E('strong',p.name),E('small',(p.group==='Недавние'?'Недавнее · ':'')+money(p.unitPrice)),E('span','+','preset-plus'));b.onclick=()=>applyPreset(p);grid.append(b)}
 if(!choices.length)grid.append(E('p','Не найдено. Можно добавить свою позицию.','muted sm'));
}
$('#preset-search').addEventListener('input',renderPresets);
$$('[data-due-days]').forEach(b=>b.onclick=()=>{const val=offset(today(),Number(b.dataset.dueDays));if(val<form.elements.ordered.value){toast('Срок раньше даты заказа');return}form.elements.due.value=val;haptic();markQuickChoices()});
$$('[data-pay-pct]').forEach(b=>b.onclick=()=>{form.elements.paid.value=Math.round(Number(form.elements.amount.value||0)*Number(b.dataset.payPct)/100);haptic();updateEstimate();markQuickChoices()});
function markQuickChoices(){const due=form.elements.due.value,amount=Number(form.elements.amount.value||0),paid=Number(form.elements.paid.value||0);
 $$('[data-due-days]').forEach(b=>b.setAttribute('aria-pressed',String(due===offset(today(),Number(b.dataset.dueDays)))));
 $$('[data-pay-pct]').forEach(b=>b.setAttribute('aria-pressed',String(Number(b.dataset.payPct)===0?paid===0:amount>0&&paid===Math.round(amount*Number(b.dataset.payPct)/100))));
}
form.elements.ordered.addEventListener('input',()=>{if(!editId&&form.elements.ordered.value<today()&&form.elements.paymentDate.value===today())form.elements.paymentDate.value=''});form.elements.due.addEventListener('input',markQuickChoices);form.elements.paid.addEventListener('input',markQuickChoices);
function orderMessage(o){return ['TAKTO. '+orderNumber(o.id),...itemsOf(o).map(r=>r.name+' × '+r.qty+' — '+money(itemTotal(r))), 'Итого: '+money(o.amount),'Готовность: '+o.due.split('-').reverse().join('.')].join('\n')}
async function copyOrder(o){const value=orderMessage(o);try{await navigator.clipboard.writeText(value);toast('Текст заказа скопирован',true)}catch{$('#copy-text').value=value;$('#copy-dialog').showModal();$('#copy-text').focus();$('#copy-text').select();}}
$('#copy-close').onclick=()=>$('#copy-dialog').close();$('#copy-select').onclick=()=>{$('#copy-text').focus();$('#copy-text').select();};

$('#quick-parse').onclick=()=>{
 const text=$('#quick-paste-text').value.trim(),result=$('#quick-paste-result');if(!text){result.textContent='Вставь сообщение клиента.';return}
 if($$('.item-row').some(r=>r.querySelector('.item-name').value.trim())&&!confirm('Заменить черновик позициями из сообщения?'))return;
 const p=parseQuickOrder(text,{catalog:catalogPresets,today:today()});
 if(p.client)form.elements.client.value=p.client;if(p.phone)form.elements.phone.value=p.phone;if(p.address)form.elements.address.value=p.address;if(p.due&&p.due>=form.elements.ordered.value)form.elements.due.value=p.due;
 else if(!p.due)form.elements.due.value='';
 if(p.items.length){$('#item-rows').replaceChildren();for(const r of p.items)addItem({...r,unitPrice:r.unitPrice??''});}
 form.elements.note.value=p.note;updateItems();
 result.replaceChildren(E('strong',p.items.length?'Позиций в черновике: '+p.items.length+'. Проверь перед сохранением.':'Позиции не распознаны. Заполни вручную.'));
 if(p.warnings.length){const warnings=E('details',null,'parse-warnings');warnings.append(E('summary','Что уточнить · '+p.warnings.length),...p.warnings.map(w=>E('div','• '+w)));result.append(warnings);}
 const jump=E('button','К позициям заказа','light');jump.id='quick-to-items';jump.type='button';jump.onclick=()=>{if(!$('#quick-paste-result button[data-payment-confirm]:not([disabled])'))$('#quick-paste').open=false;$('#preset-panel').open=false;const section=$('#add-item').closest('.editor-section'),scroll=d.querySelector('.dock-content');scroll.scrollTop+=section.getBoundingClientRect().top-scroll.getBoundingClientRect().top-10;};result.append(jump);
 if(p.paid!==null&&p.paid>0){const b=action('Подтвердить оплату '+money(p.paid),()=>{form.elements.paid.value=p.paid;form.elements.paymentDate.value='';updateEstimate();markQuickChoices();b.disabled=true;result.append(E('div','Укажи фактическую дату платежа или оставь без даты.'))});b.dataset.paymentConfirm='true';result.append(b)}
 if(p.quotedTotal!==null)result.append(E('div','Итог из текста: '+money(p.quotedTotal)));haptic();
};
function addExpense(r={name:'',qty:1,unit:'шт',unitPrice:''}){
 const root=$('#expense-rows');if(root.childElementCount>=25){toast('До 25 расходников в заказе');return}
 const row=E('div',null,'expense-row'),top=E('div',null,'expense-top'),fields=E('div',null,'expense-fields'),remove=E('button','×','danger'),total=E('div','—','expense-total');
 remove.type='button';remove.setAttribute('aria-label','Удалить расходник');remove.onclick=()=>{row.remove();updateEstimate()};
 top.append(expenseInput('Расходник','text',r.name,'exp-name',{required:'required',maxlength:'100',list:'expense-suggestions',placeholder:'Бумага, чернила…'}),remove);
 fields.append(expenseInput('Кол-во','number',r.qty,'exp-qty',{required:'required',min:'0.001',max:'1000000',step:'0.001',inputmode:'decimal'}),expenseInput('Ед.','text',r.unit,'exp-unit',{maxlength:'20',placeholder:'шт'}),expenseInput('Цена, сум','number',r.unitPrice,'exp-price',{required:'required',min:'0',max:'100000000000',step:'1',inputmode:'numeric'}));
 row.append(top,fields,total);root.append(row);updateEstimate();
}
function readExpenses(){
 return $$('.expense-row').map(r=>({name:r.querySelector('.exp-name').value,qty:Number(r.querySelector('.exp-qty').value),unit:r.querySelector('.exp-unit').value,unitPrice:Number(r.querySelector('.exp-price').value)}));
}
function updateEstimate(){
 const rows=$$('.expense-row'),original=records.find(o=>o.id===editId),shared=original?.printShares??[];$('#expense-empty').hidden=rows.length>0||shared.length>0;let valid=rows.length>0||shared.length>0,cost=printCost(original??{});
 rows.forEach(r=>{const q=r.querySelector('.exp-qty').value,p=r.querySelector('.exp-price').value,n=r.querySelector('.exp-name').value.trim();const line={qty:Number(q),unitPrice:Number(p)};const ok=!!n&&q!==''&&p!==''&&line.qty>0&&line.unitPrice>=0&&Number.isSafeInteger(line.unitPrice)&&Number.isFinite(line.qty);valid=valid&&ok;if(ok){const sum=lineCost(line),sharedLine=isSharedExpense({name:n,unit:r.querySelector('.exp-unit').value},original??{});if(!sharedLine)cost+=sum;r.querySelector('.expense-total').textContent=sharedLine?'Учтено в общем листе':money(sum)}else r.querySelector('.expense-total').textContent='—';});
 const hasAmount=form.elements.amount.value!=='',amount=Number(form.elements.amount.value),paid=Number(form.elements.paid.value);$('#cost-preview').textContent=valid?money(cost):'—';$('#profit-preview').textContent=valid&&hasAmount?money(amount-cost):'—';$('#profit-preview').classList.toggle('negative',valid&&hasAmount&&amount-cost<0);$('#balance-preview').textContent=hasAmount&&paid<=amount?money(amount-paid):'—';
}
$('#add-expense').onclick=()=>{addExpense();$('#expense-rows .expense-row:last-child .exp-name')?.focus();};form.elements.amount.addEventListener('input',updateEstimate);form.elements.paid.addEventListener('input',updateEstimate);
let paymentStorage;try{paymentStorage=localStorage}catch{}const paymentSettings=createLocalPaymentSettings(tg,paymentStorage);
const payDetails=$('#receipt-payment-settings'),payInput=$('#receipt-pay-card'),payStatus=$('#receipt-payment-status'),payInclude=$('#receipt-include-payment');
function receiptCaption(){return paymentSettings.card&&payInclude.checked?paymentCaption(paymentSettings.card):'';}
function receiptShareData(){return receiptBlob?receiptSharePayload(receiptBlob,'TAKTO-'+orderCode(receiptOrder.id)+'.png',receiptCaption()):null;}
function updatePaymentReceipt(reset=false){
 const saved=paymentSettings.card;
 if(reset){payInput.value='';payDetails.open=false;payStatus.textContent='';payInclude.checked=!!saved&&Number(receiptOrder?.amount)>Number(receiptOrder?.paid);}
 $('#receipt-payment-summary').textContent=saved?'Реквизиты сохранены · •••• '+saved.slice(-4):'Добавить реквизиты оплаты';
 $('#receipt-payment-toggle').hidden=!saved;$('#receipt-pay-remove').hidden=!saved;$('#receipt-payment-copy').hidden=!saved;
 $('#receipt-copy').textContent=receiptCaption()?'Скопировать чек + реквизиты':'Скопировать чек';$('#receipt-share').textContent=receiptCaption()?'Поделиться с реквизитами':'Поделиться';
 const data=receiptShareData();$('#receipt-share').hidden=!(data&&navigator.canShare?.(data));
}
payDetails.addEventListener('toggle',()=>{payInput.value=payDetails.open?paymentSettings.card:'';});
payInclude.onchange=()=>updatePaymentReceipt();
$('#receipt-pay-save').onclick=()=>{try{const r=paymentSettings.save(payInput.value);payInclude.checked=Number(receiptOrder?.amount)>Number(receiptOrder?.paid);payStatus.textContent=r.persisted?'Реквизиты сохранены.':'Реквизиты сохранены на текущую сессию.';payDetails.open=false;payInput.value='';updatePaymentReceipt();$('#receipt-error').textContent=r.persisted?'✓ Реквизиты сохранены на этом устройстве.':'Реквизиты доступны только до закрытия приложения.';}catch(e){payStatus.textContent=e.message}};
$('#receipt-pay-remove').onclick=()=>{paymentSettings.remove();payInput.value='';payInclude.checked=false;payStatus.textContent='Реквизиты удалены.';updatePaymentReceipt();};
$('#receipt-payment-copy').onclick=async()=>{if(!paymentSettings.card)return;const value=paymentCaption(paymentSettings.card);try{await navigator.clipboard.writeText(value);$('#receipt-error').textContent='✓ Текст реквизитов скопирован.';haptic('success')}catch{$('#copy-text').value=value;$('#copy-dialog').showModal();$('#copy-text').focus();$('#copy-text').select();}};

function renderReceipt(){
 if(!receiptOrder)return;
 const generation=++receiptGeneration;receiptBlob=null;
 receiptResult=drawReceipt(receiptOrder,$('#receipt-width').value);
 const canvas=receiptResult.canvas;$('#receipt-preview').replaceChildren(canvas);
 $('#receipt-hint').textContent='Размер страницы: '+paperCaption(receiptPaper(receiptResult))+' · печать '+receiptResult.printMm+' мм. В драйвере выбери этот формат, 100%, без полей и колонтитулов.';
 $('#receipt-copy').disabled=true;$('#receipt-download').disabled=true;$('#receipt-share').hidden=true;$('#receipt-error').textContent='';
 canvas.toBlob(blob=>{if(generation!==receiptGeneration)return;receiptBlob=blob;$('#receipt-copy').disabled=!blob;$('#receipt-download').disabled=!blob;updatePaymentReceipt();},'image/png');
}
function showReceipt(o){receiptOrder=o;updatePaymentReceipt(true);try{$('#receipt-width').value=localStorage.getItem('takto-receipt-width')==='80'?'80':'58'}catch{}renderReceipt();if(!receiptDialog.open)receiptDialog.showModal();receiptDialog.querySelector(".thermal-content").scrollTop=0;}
$('#receipt-width').onchange=()=>{try{localStorage.setItem('takto-receipt-width',$('#receipt-width').value)}catch{}renderReceipt();};
$('#receipt-close').onclick=()=>receiptDialog.close();
const label=initLabel({toast});
$('#receipt-label').onclick=()=>{if(receiptOrder){receiptDialog.close();label.open(receiptOrder)}};
$('#receipt-download').onclick=()=>{if(!receiptBlob)return;const url=URL.createObjectURL(receiptBlob),a=E('a',null);a.href=url;a.download='TAKTO-'+orderCode(receiptOrder.id)+'.png';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);};
$('#receipt-copy').onclick=async()=>{
 if(!receiptBlob)return;
 const hint=$('#receipt-error'),b=$('#receipt-copy');b.disabled=true;
 try{if(!navigator.clipboard?.write||typeof ClipboardItem==='undefined')throw Error();const caption=receiptCaption();await navigator.clipboard.write([new ClipboardItem(receiptClipboardFormats(receiptBlob,caption))]);hint.textContent=caption?'✓ Чек и текст в буфере. Если Telegram вставит только картинку, нажми «Копировать реквизиты».':'✓ Изображение чека скопировано. Вставь в нужное приложение.';haptic('success');}
 catch{hint.textContent='Не удалось скопировать. Попробуй «Поделиться» или отключи добавление реквизитов и скопируй отдельно.';}
 finally{b.disabled=!receiptBlob;}
};
$('#receipt-share').onclick=async()=>{if(!receiptBlob)return;try{await navigator.share(receiptShareData())}catch(e){if(e.name!=='AbortError')$('#receipt-error').textContent='Не получилось поделиться. Используй PNG.'}};
$('#receipt-print').onclick=async()=>{
 if(!receiptResult)return;const b=$('#receipt-print');b.disabled=true;
 try{await printThermal(receiptResult.canvas,receiptPaper(receiptResult));}
 catch{$('#receipt-error').textContent='Печать недоступна. Скачай PDF точного размера.';}
 finally{b.disabled=false;}
};
$('#receipt-pdf').onclick=()=>{if(!receiptResult)return;try{const p=receiptPaper(receiptResult);downloadThermalPdf(receiptResult.canvas,p,'TAKTO-'+orderCode(receiptOrder.id)+'-'+p.width+'x'+p.height+'mm.pdf');$('#receipt-error').textContent='PDF точного размера готов. При печати выбери 100% и нужный формат бумаги.';}catch{$('#receipt-error').textContent='Не получилось создать PDF. Используй PNG.';}};
window.addEventListener('afterprint',()=>document.body.classList.remove('print-receipt'));
function open(o,due=clock,copy=false){
 form.reset();$('#recipe-estimate-msg').textContent='';$('#quick-paste').hidden=!!o;$('#quick-paste').open=false;$('#quick-paste-text').value='';$('#quick-paste-result').replaceChildren();form.elements.paymentDate.value=form.elements.paymentDate.max=today();editId=copy?null:o?.id??null;draftId=editId??crypto.randomUUID();editExpected=editId?JSON.stringify(order(o)):null;
 const v=copy?{...o,ordered:clock,due:clock,paid:0,status:'new',source:''}:o??{title:'',client:'',phone:'',address:'',note:'',ordered:clock,due,amount:'',paid:0,status:'new'};
 if(v.source&&!Array.from(form.elements.source.options).some(x=>x.value===v.source)){const op=E('option',v.source);op.value=v.source;form.elements.source.append(op)}
 for(const k of Object.keys(v)){if(form.elements.namedItem(k))form.elements[k].value=v[k];}
 const shareBox=$('#print-order-shares');shareBox.replaceChildren();shareBox.hidden=!editId||!o?.printShares?.length;if(!shareBox.hidden){shareBox.append(E('strong','Фактическая печать · '+money(printCost(o))),...o.printShares.map(p=>E('small',p.name+' · '+p.qty+' '+p.unit+' · '+money(p.cost))));}$('#expense-rows').replaceChildren();$('#item-rows').replaceChildren();for(const r of v.expenses??[])addExpense(r);if(o){for(const r of itemsOf(o))addItem(r)}else addItem();updateItems();
 $('#preset-panel').open=!editId;$('#preset-search').value='';renderPresets();markQuickChoices();
 stock.load();$('#order-number').textContent=orderNumber(draftId);$('#editor-title').textContent=editId?'Редактировать заказ':'Новый заказ';$('#remove').hidden=!editId||!!(o?.paymentEvents?.length||o?.printShares?.length);$('#archive-one').hidden=!editId;$('#duplicate').hidden=!editId;$('#form-error').textContent='';d.showModal();d.querySelector('.dock-content').scrollTop=0;
}
function busyState(v){busy=v;for(const el of ['#save','#save-receipt','#close','#remove','#archive-one','#duplicate','#add-expense','#add-item'])$(el).disabled=v;}
d.addEventListener('cancel',e=>{if(busy)e.preventDefault();});
$('#close').onclick=()=>d.close();$('#duplicate').onclick=()=>{const o=records.find(x=>x.id===editId);if(o){d.close();open(o,clock,true);}};$$('[data-new]').forEach(b=>b.onclick=()=>open());
form.onsubmit=async e=>{e.preventDefault();if(busy)return;$('#form-error').textContent='';busyState(true);
 try{const fields=Object.fromEntries(new FormData(form));const items=orderItems(readItems());const v=order({...fields,id:draftId,title:orderTitle(items),amount:itemsAmount(items),paid:Number(fields.paid),expenses:expenseRows(readExpenses()),items});
 if(editId){const prev=records.find(x=>x.id===editId);if(prev&&v.paid<prev.paid&&!confirm('Уменьшить записанную оплату? Это корректировка, а не новый расход.'))return;}
 const prev=records.find(x=>x.id===editId);const saved=await list('PUT',{...v,source:fields.source||'',...(prev?.stage&&v.status==='progress'?{stage:prev.stage}:{}),paymentDate:fields.paymentDate,expected:editExpected},v.id);records=records.filter(x=>x.id!==saved.id).concat(saved);d.close();render();toast('Заказ сохранён',true);if(e.submitter?.id==='save-receipt')showReceipt(saved);else if(saved.status==='ready'&&(!editId||JSON.parse(editExpected).status!=='ready'))recipes.production(saved);}
 catch(e){$('#form-error').textContent=e.message;}finally{busyState(false);}
};
$('#remove').onclick=async()=>{if(!editId||busy||!confirm('Удалить этот заказ? Отменить удаление нельзя.'))return;busyState(true);
 try{await list('DELETE',null,editId);records=records.filter(x=>x.id!==editId);d.close();render();toast('Заказ удалён');}
 catch(e){$('#form-error').textContent=e.message;}finally{busyState(false);}
};
const suppliers=initSuppliers({preview,tg,toast,download});
const stock=initStock({preview,tg,toast,money,addExpense,download,onUpdate:()=>{if(previousTab==='stock'){recipes.load();procurement.load()}}});
const recipes=initRecipes({preview,tg,catalog:catalogPresets,getOrders:()=>records,readItems,replaceExpenses:rows=>{if($$('.expense-row').length&&!confirm('Заменить текущую смету расчётом по рецептурам?'))return false;$('#expense-rows').replaceChildren();rows.forEach(addExpense);updateEstimate();return true;},money,toast,reloadStock:()=>{stock.load();procurement.load()},onUpdate:()=>{if(previousTab==='stock')procurement.load()}});
initTech({money,download,toast,openRecipe:card=>recipes.openTech(card)});
initReferences({root:$('#references'),toast});
$('#home-refs').onclick=()=>{haptic();navigateTab('references')};
const report=initReport({preview,tg,getOrders:()=>records,toast});
const conveyor=initConveyor({getOrders:()=>records,onMove:async(o,target)=>{const saved=await quick(o,{type:'stage',stage:target});if(saved.status==='ready'&&o.status!=='ready')recipes.production(saved);return saved;},openOrder:o=>open(o),orderNumber,today,toast});
const procurement=initProcurement({preview,tg,getOrders:()=>records,money,toast});
const insights=initInsights({root:$('#insights'),getOrders:()=>records,money,onOrder:o=>open(o),onRepeat:o=>open(o,today(),true)});
const printBatch=initPrintBatch({preview,tg,getOrders:()=>records,money,toast,reloadOrders:async()=>{records=await list();render()},reloadStock:()=>{stock.load();recipes.load();procurement.load()},applyPreview:batch=>{const map=new Map(JSON.parse(localStorage.getItem(key)||'[]').map(o=>[o.id,o]));for(const p of batch.shares){const o=map.get(p.orderId);map.set(o.id,order({...o,printShares:[...(o.printShares??[]),{batchId:batch.id,materialId:batch.materialId,name:batch.name,unit:batch.unit,qty:p.qty,cost:p.cost,at:batch.at}]}));}localStorage.setItem(key,JSON.stringify([...map.values()]));}});
const cash=initCash({preview,tg,getOrders:()=>records,money,orderNumber,onAllocate:o=>openPay(o,'allocate'),onOrder:id=>{const o=records.find(o=>o.id===id);if(o)open(o)},toast,download});
$('#archive-one').onclick=async()=>{if(!editId||busy||!confirm('Убрать заказ в архив? Оплаты и затраты останутся в сохранённой записи.'))return;busyState(true);try{const r=await list('POST',{ids:[editId]},'archive');records=r.orders;d.close();render();toast('Заказ в архиве',true)}catch(e){$('#form-error').textContent=e.message}finally{busyState(false)}};
let previousTab=null;const tabScroll=new Map();
const mobileLayout=()=>window.matchMedia('(max-width:620px)').matches;
function tab(which){
 if(!['home','orders','calendar','stock','money','conveyor','insights','references','suppliers'].includes(which))which='home';
 const changed=previousTab!==which;
 if(changed&&previousTab){const prior=document.getElementById(previousTab);tabScroll.set(previousTab,mobileLayout()?prior.scrollTop:window.scrollY);}
 if(which==='suppliers')suppliers.load();if(which==='money'){loadArchives();cash.load();}if(which==='stock'){stock.load();recipes.load();printBatch.load();procurement.load();}if(which==='conveyor')conveyor.render();if(which==='insights')insights.render();
 $$('[data-tab]').forEach(b=>b.dataset.tab===which?b.setAttribute('aria-current','page'):b.removeAttribute('aria-current'));
 if(['calendar','insights','references','suppliers'].includes(which))$('#nav-more').setAttribute('aria-current','page');else $('#nav-more').removeAttribute('aria-current');
 $$('.page').forEach(p=>p.hidden=p.id!==which);
 if(changed){previousTab=which;const y=tabScroll.get(which)||0;if(mobileLayout())document.getElementById(which).scrollTop=y;else window.scrollTo(0,y);}
}
function navigateTab(which){
 // Changing location.hash triggers native anchor scrolling. History API keeps the fixed chrome still.
 const hash='#'+which;if(location.hash!==hash){try{history.pushState(null,'',hash)}catch{location.hash=hash;}}
 tab(which);
}
try{history.scrollRestoration='manual'}catch{}
const navMore=$('#nav-more-dialog');$('#nav-more').onclick=()=>{haptic();navMore.showModal()};$('#nav-more-close').onclick=()=>navMore.close();$('#nav-report').onclick=()=>{navMore.close();report.open()};$('#procurement-jump').onclick=()=>$('#procurement').scrollIntoView({behavior:'auto',block:'start'});
$$('[data-tab]').forEach(b=>b.onclick=()=>{if(navMore.open)navMore.close();haptic();navigateTab(b.dataset.tab);});window.addEventListener('hashchange',()=>tab(location.hash.slice(1)));window.addEventListener('popstate',()=>{const next=location.hash.slice(1)||'home';if(next!==previousTab)tab(next)});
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
let archiveBusy=false;
async function loadArchives(){
 const root=$('#archive-list');if(archiveBusy)return;
 try{const {batches}=await list('GET',null,'archive');root.replaceChildren();if(!batches.length){root.append(E('p','Архив пока пуст.','empty'));return}
 for(const b of batches){const row=E('div',null,'archive-row'),desc=E('div',null);
  const when=new Intl.DateTimeFormat('ru-RU',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit',timeZone:'Asia/Tashkent'}).format(new Date(b.batch.slice(0,24)));
  desc.append(E('strong',when),E('small',b.orders.length+' заказов','muted'));const controls=E('div',null,'actions archive-actions');
  controls.append(action('JSON',()=>download(JSON.stringify({app:'takto-orders',version:1,orders:b.orders},null,2),'application/json','TAKTO-archive-'+b.batch.slice(0,10)+'.json')),action('Восстановить',()=>restoreArchive(b)));
  row.append(desc,controls);root.append(row);
 }
 }catch(e){root.replaceChildren(E('p',e.message,'empty'));}
}
async function archiveAll(){
 if(archiveBusy||!records.length)return;const ids=records.map(o=>o.id);
 if(!confirm('Перенести в архив все '+ids.length+' текущих заказов? Список и финансы обнулятся. Данные сохранятся.'))return;
 archiveBusy=true;$('#archive-reset').disabled=true;
 try{const r=await list('POST',{ids},'archive');records=r.orders;$('#archive-message').textContent='В архиве: '+r.archived+'. Активных осталось: '+records.length+'.';render();toast('Заказы сохранены в архиве');}
 catch(e){$('#archive-message').textContent=e.message;try{records=await list();render();}catch{}}
 finally{archiveBusy=false;$('#archive-reset').disabled=!records.length;loadArchives()}
}
async function restoreArchive(b){
 if(archiveBusy||!confirm('Вернуть '+b.orders.length+' заказов из этого архива? Они снова будут в списке и финансах.'))return;
 archiveBusy=true;$('#archive-reset').disabled=true;
 try{const r=await list('PUT',{batch:b.batch},'archive');records=r.orders;$('#archive-message').textContent='Восстановлено: '+r.restored;render();toast('Архив восстановлен')}
 catch(e){$('#archive-message').textContent=e.message;try{records=await list();render();}catch{}}
 finally{archiveBusy=false;$('#archive-reset').disabled=!records.length;loadArchives()}
}
$('#archive-reset').onclick=archiveAll;$('#archive-refresh').onclick=loadArchives;
const connectionDialog=$('#connection-dialog');
function updateInsets(event){
 // Telegram reports an unstable viewport while being dragged/expanded. Ignore those frames.
 if(event?.isStateStable===false)return;
 const root=document.documentElement;
 const mobile=!preview&&/^(ios|android|android_x)$/i.test(tg?.platform??'');
 root.dataset.tgMobile=String(mobile);
 const inset=edge=>Math.max(0,Number(tg?.safeAreaInset?.[edge])||0)+Math.max(0,Number(tg?.contentSafeAreaInset?.[edge])||0);
 root.style.setProperty('--tg-safe-top',inset('top')+'px');
 root.style.setProperty('--tg-safe-bottom',inset('bottom')+'px');
 const full=mobile&&Number(tg?.viewportStableHeight)>0?Number(tg.viewportStableHeight):window.innerHeight;
 const active=document.activeElement,editing=active&&(active.tagName==='TEXTAREA'||active.tagName==='INPUT'&&!['checkbox','radio','button','submit','date'].includes(active.type)||active.isContentEditable);
 const visible=window.visualViewport?.height||window.innerHeight;
 const h=Math.max(160,Math.round(editing?Math.min(full,visible,window.innerHeight):full));
 root.dataset.compactKeyboard=String(!!editing&&h<480);root.style.setProperty('--visible-height',h+'px');
 root.style.setProperty('--visible-bottom',Math.max(0,Math.round(window.innerHeight-h-(editing?(window.visualViewport?.offsetTop||0):0)))+'px');
}
updateInsets();window.addEventListener('resize',updateInsets);window.visualViewport?.addEventListener('resize',updateInsets);
document.addEventListener('focusin',updateInsets);document.addEventListener('focusout',()=>requestAnimationFrame(updateInsets));
for(const event of ['safeAreaChanged','contentSafeAreaChanged','viewportChanged','fullscreenChanged'])try{tg?.onEvent?.(event,updateInsets)}catch{}
/* Keep background and modal scroll independent, including when native focus changes. */
let modalPage=null,modalScroll=0,modalActive=false;
const dialogObserver=new MutationObserver(changes=>{
 for(const change of changes){if(change.target.open){const scroller=change.target.querySelector('.dock-content');if(scroller)scroller.scrollTop=0;}}
 const open=$$('dialog[open]');
 if(open.length&&!modalActive){modalActive=true;modalPage=previousTab;modalScroll=modalPage&&mobileLayout()?document.getElementById(modalPage).scrollTop:window.scrollY;document.documentElement.classList.add('modal-open');}
 if(!open.length&&modalActive){modalActive=false;document.documentElement.classList.remove('modal-open');if(modalPage===previousTab&&modalPage){if(mobileLayout())document.getElementById(modalPage).scrollTop=modalScroll;else window.scrollTo(0,modalScroll);}}
});
for(const modal of $$('dialog'))dialogObserver.observe(modal,{attributes:true,attributeFilter:['open']});
function updateConnectionLabel(){if(!preview&&tg?.initData){const m=connectionMode(tg);$('#mode-label').textContent=m==='xhr'?'Связь · резерв':m==='compatible'?'Связь · ПК':'Облако';}}
$('#mode-label').onclick=()=>{if(!tg?.initData||preview)return;$('#connection-mode').value=connectionMode(tg);$('#connection-platform').textContent='Telegram: '+String(tg.platform??'неизвестно')+' · версия кабинета 20';$('#connection-status').textContent='';$('#connection-details').hidden=true;connectionDialog.showModal()};
$('#connection-close').onclick=()=>connectionDialog.close();
$('#connection-mode').onchange=()=>{configureTransport($('#connection-mode').value);updateConnectionLabel();$('#connection-status').textContent='Проверь связь перед следующим изменением.'};
$('#connection-test').onclick=async()=>{
 const b=$('#connection-test'),out=$('#connection-details'),select=$('#connection-mode');b.disabled=true;select.disabled=true;out.hidden=true;$('#connection-status').textContent='Проверяю три способа соединения…';
 try{const checks=await diagnoseTransport(tg);out.textContent=checks.map(x=>transportLabel(x.mode)+': '+x.label).join('\n');out.hidden=false;
  const current=connectionMode(tg),working=checks.find(x=>x.mode===current&&x.ok)??checks.find(x=>x.ok);
  if(!working){$('#connection-status').textContent='Ни один способ не подтвердил соединение. Пришли скриншот этой диагностики.';return;}
  configureTransport(working.mode);select.value=working.mode;records=await list();if(!$('#month').value)$('#month').value=today().slice(0,7);render();tab(location.hash.slice(1));$('#gate').hidden=true;$('#app').hidden=false;$('#header-add').hidden=false;updateConnectionLabel();$('#connection-status').textContent='✓ Связь есть. Получено заказов: '+records.length+'. Режим: '+transportLabel(connectionMode(tg))+'.';
 }catch(e){$('#connection-status').textContent=e.message}finally{b.disabled=false;select.disabled=false}
};
async function init(){
 if(!preview&&!tg?.initData){$('#gate').textContent='Открой кабинет кнопкой меню бота в Telegram. В обычном браузере заказы недоступны.';return;}
 if(preview){$('#mode-label').textContent='Превью · этот браузер';}else{tg.ready();tg.expand();try{if(/^(ios|android|android_x)$/i.test(tg.platform??'')&&typeof tg.disableVerticalSwipes==='function')tg.disableVerticalSwipes()}catch{}$('#mode-label').disabled=false;updateConnectionLabel();}
 try{records=await list();updateConnectionLabel();$('#month').value=clock.slice(0,7);render();tab(location.hash.slice(1));$('#gate').hidden=true;$('#app').hidden=false;$('#header-add').hidden=false;}
 catch(e){$('#gate').textContent=e.message;}
}
init();
