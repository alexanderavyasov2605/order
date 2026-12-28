import {requestApi} from './transport.mjs?v=12';
import {dailyReport} from './report-model.mjs?v=10';
export function initReport({preview,tg,getOrders,toast}){
 const $=s=>document.querySelector(s),d=$('#report-dialog'),msg=$('#report-message'),form=$('#report-form');let loading=false,busy=false,configured=false,settings={enabled:false,hour:21};
 for(let hour=0;hour<24;hour++){const o=document.createElement('option');o.value=String(hour);o.textContent=String(hour).padStart(2,'0')+':00';form.elements.hour.append(o)}
 async function api(method='GET',body){
  if(preview){if(method==='GET')return {settings,configured:false,report:dailyReport(getOrders(),[],[]),last:null};throw Error('Отправка в Telegram доступна только в настоящем кабинете.')}
  const paths=method==='GET'?['/api/daily-summary','/api/report']:['/api/daily-summary'];let r=null,last=null;
  for(const path of paths){try{r=await requestApi(path,{method,body},tg);if(r.status===404&&method==='GET'){last=Error('Настройки ещё не доступны.');r=null;continue}break}catch(e){last=e;r=null}}
  if(!r)throw Error(method==='POST'?'Не удалось подтвердить отправку. Проверь чат бота перед повтором.':'Не удалось подключиться к настройкам. Переоткрой Mini App или нажми «Обновить».');
  let j;try{j=await r.json()}catch{throw Error('Сервер не вернул настройки. Нажми «Обновить» после переоткрытия кабинета.')}
  if(!r.ok)throw Error(j.error||'Не удалось открыть отчёт.');return j;
 }
 function apply(s){settings=s;form.elements.enabled.checked=s.enabled;form.elements.hour.value=String(s.hour);$('#report-enabled-label').textContent=s.enabled?'Включён · '+String(s.hour).padStart(2,'0')+':00':'Выключен';}
 function controls(){form.elements.enabled.disabled=busy||loading||!configured;form.elements.hour.disabled=busy||loading;$('#report-save').disabled=busy||loading||!configured;$('#report-test').disabled=busy||loading||!configured;$('#bot-menu-setup').disabled=busy||loading||!configured;$('#report-close').disabled=busy;}
 async function load(){
  if(loading||busy)return;loading=true;controls();msg.textContent='Загружаю отчёт…';
  try{const j=await api();configured=j.configured;apply(j.settings);$('#report-preview').textContent=j.report.text;$('#report-config').hidden=configured;msg.textContent=configured?'': 'Подключение бота пока не настроено.';
   $('#report-last').textContent=j.last?'Последняя попытка: '+j.last.day+' · '+({sent:'доставлено',sending:'в процессе',failed:'ошибка Telegram',uncertain:'проверь чат',skipped:'отключено'}[j.last.status]??j.last.status):'Отправок по расписанию пока нет.';
  }catch(e){msg.textContent=e.message}finally{loading=false;controls()}
 }
 const open=()=>{if(!d.open)d.showModal();load()};$('#report-open').onclick=open;$('#report-close').onclick=()=>{if(!busy)d.close()};d.addEventListener('cancel',e=>{if(busy)e.preventDefault()});
 $('#report-refresh').onclick=load;form.onsubmit=async e=>{e.preventDefault();if(busy||!configured)return;busy=true;controls();msg.textContent='';try{const j=await api('PUT',{enabled:form.elements.enabled.checked,hour:Number(form.elements.hour.value)});apply(j.settings);msg.textContent='✓ Настройки сохранены.';toast('Настройки отчёта сохранены',true)}catch(e){msg.textContent=e.message}finally{busy=false;controls()}};
 $('#report-test').onclick=async()=>{if(busy||!configured)return;busy=true;controls();msg.textContent='Отправляю в личный чат с ботом…';try{await api('POST',{test:true});msg.textContent='✓ Отчёт отправлен. Проверь чат бота.';toast('Отчёт отправлен',true)}catch(e){msg.textContent=e.message}finally{busy=false;controls()}};
 $('#bot-menu-setup').onclick=async()=>{if(busy||!configured)return;busy=true;controls();msg.textContent='Подключаю меню рабочего бота…';try{await api('POST',{action:'setup-menu'});msg.textContent='✓ Меню отправлено в личный чат бота. Проверь кнопки.';toast('Меню бота подключено',true)}catch(e){msg.textContent=e.message}finally{busy=false;controls()}};
 return {open,load};
}
