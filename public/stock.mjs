import {categories,units,stockStats,stockChange} from './stock-model.mjs?v=7';
export function initStock({preview,tg,toast,money,addExpense,download,onUpdate=()=>{}}){
 const $=s=>document.querySelector(s),E=(tag,t,cls)=>{const e=document.createElement(tag);if(t!==null)e.textContent=t;if(cls)e.className=cls;return e;};
 const form=$('#stock-form'),dialog=$('#stock-dialog'),key='takto-stock-preview-v7';let items=[],loaded=false,loading=false,busy=false,lowOnly=false,historyLimit=12,selected=null,mode='create',opId=null,newId=null;
 const qty=x=>new Intl.NumberFormat('ru-RU',{maximumFractionDigits:3}).format(x);
 const option=(v,t=v)=>{const o=E('option',t);o.value=v;return o};
 categories.forEach(c=>{$('#stock-category').append(option(c));form.elements.category.append(option(c))});units.forEach(u=>form.elements.unit.append(option(u)));
 const button=(name,fn,cls='light compact')=>{const b=E('button',name,cls);b.type='button';b.onclick=fn;return b};
 async function request(command){
  if(preview){const map=new Map(JSON.parse(localStorage.getItem(key)||'[]').map(i=>[i.id,i]));if(!command)return [...map.values()];const next=stockChange(map.get(command.id),command);map.set(next.id,next);localStorage.setItem(key,JSON.stringify([...map.values()]));return next}
  const r=await fetch('/api/stock'+(command?'/'+command.id:''),{method:command?'PUT':'GET',headers:{Authorization:'tma '+(tg?.initData||''),'Content-Type':'application/json'},body:command?JSON.stringify(command):undefined,cache:'no-store'});
  const j=await r.json();if(!r.ok)throw Error(j.error||'Ошибка склада');return command?j.item:j.items;
 }
 function render(){
  const stats=stockStats(items),root=$('#stock-list'),history=$('#stock-history');const m=(label,val,cl='')=>{const e=E('div',null,'metric '+cl);e.append(E('span',label),E('strong',String(val)));return e}
  $('#stock-metrics').replaceChildren(m('Материалов',stats.count),m('К закупке',stats.low,stats.low?'over':''),m('Оценка запасов',money(stats.value)));
  $('#stock-alert').hidden=!stats.low;$('#stock-alert-title').textContent='Заканчиваются: '+stats.low;
  const search=$('#stock-search').value.trim().toLocaleLowerCase('ru'),cat=$('#stock-category').value;
  const list=items.filter(i=>(!lowOnly||i.qty<=i.minimum)&&(!cat||i.category===cat)&&[i.name,i.category,i.unit].join(' ').toLocaleLowerCase('ru').includes(search)).sort((a,b)=>(a.qty>a.minimum)-(b.qty>b.minimum)||a.name.localeCompare(b.name,'ru'));
  root.replaceChildren();
  for(const i of list){
   const low=i.qty<=i.minimum,card=E('article',null,'stock-card'+(low?' stock-card-low':'')),top=E('div',null,'stock-card-head'),left=E('div',null),badge=E('span',i.qty===0?'Нет в наличии':low?'К закупке':'В наличии','pill'+(low?' over':''));
   left.append(E('small',i.category,'stock-label'),E('h3',i.name));top.append(left,badge);
   const counts=E('div',null,'stock-counts'),balance=E('div',null),cost=E('div',null);balance.append(E('strong',qty(i.qty)+' '+i.unit),E('small','Мин. '+qty(i.minimum)+' '+i.unit));cost.append(E('strong',money(i.unitPrice)),E('small','За единицу'));counts.append(balance,cost);
   const controls=E('div',null,'stock-actions');controls.append(button('＋ Приход',()=>open('in',i),'primary compact'),button('− Расход',()=>open('out',i)),button('Сверка',()=>open('count',i)),button('Править',()=>open('edit',i)));card.append(top,counts,controls);root.append(card);
  }
  if(!list.length){const empty=E('div',null,'box stock-empty');empty.append(E('h2',items.length?'Ничего не найдено':'Склад пока пуст'),E('p',items.length?'Поменяй фильтр или поиск.':'Добавь бумагу, шоколад, плёнку и другие материалы с фактическими остатками.','muted'));if(!items.length)empty.append(button('＋ Добавить материал',()=>open('create'),'primary'));root.append(empty)}
  const events=items.flatMap(i=>i.moves.map(m=>({...m,name:i.name,unit:i.unit}))).sort((a,b)=>b.at.localeCompare(a.at));
  history.replaceChildren();for(const m of events.slice(0,historyLimit)){
   const row=E('div',null,'stock-event'),left=E('div',null),right=E('div',null,'stock-event-right');const label={initial:'Начальный остаток',in:'Приход',out:'Расход',count:'Сверка'}[m.kind];
   left.append(E('strong',m.name),E('small',label+' · '+new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',timeZone:'Asia/Tashkent'}).format(new Date(m.at))+(m.note?' · '+m.note:'')));right.append(E('strong',(m.delta>0?'+':'')+qty(m.delta)+' '+m.unit,m.delta<0?'stock-negative':'stock-positive'),E('small','Остаток '+qty(m.balance)));row.append(left,right);history.append(row)
  }
  if(!events.length)history.append(E('p','Движений пока нет.','empty'));$('#stock-more').hidden=events.length<=historyLimit;
  $('#stock-export').disabled=!loaded;$('#stock-add').disabled=!loaded;
  const pick=$('#stock-expense-select');pick.replaceChildren(option('','Выбери материал…'),...items.map(i=>option(i.id,i.name+' · '+money(i.unitPrice)+' / '+i.unit)));$('#stock-pick').hidden=!items.length;
 }
 function filter(low){lowOnly=low;$('#stock-all').setAttribute('aria-pressed',String(!low));$('#stock-only-low').setAttribute('aria-pressed',String(low));render()}
 async function load(){
  if(loading||busy)return;loading=true;$('#stock-message').textContent='Загружаю склад…';
  try{items=await request();loaded=true;$('#stock-message').textContent='';render()}catch(e){$('#stock-message').textContent=e.message||'Не удалось открыть склад.'}finally{loading=false;}
 }
 function open(type,item=null){
  if(!loaded||busy)return;selected=item;mode=type;opId=crypto.randomUUID();newId=item?.id??crypto.randomUUID();form.reset();$('#stock-form-error').textContent='';
  const meta=type==='create'||type==='edit',q=type!=='edit',price=meta||type==='in';
  $('#stock-dialog-title').textContent={create:'Новый материал',edit:'Карточка материала',in:'Приход на склад',out:'Списание',count:'Инвентаризация'}[type];
  $('#stock-context').textContent=item?item.name+' · в наличии '+qty(item.qty)+' '+item.unit:'Внеси фактический остаток и цену за одну единицу.';
  $('#stock-meta').hidden=!meta;$('#stock-qty-label').hidden=!q;$('#stock-price-label').hidden=!price;$('#stock-note-label').hidden=meta;
  for(const k of ['name','category','unit','minimum']){form.elements[k].disabled=!meta||(type==='edit'&&k==='unit');form.elements[k].required=meta&&k!=='unit';}
  form.elements.name.value=item?.name??'';form.elements.category.value=item?.category??categories[0];form.elements.unit.value=item?.unit??units[0];form.elements.minimum.value=item?.minimum??0;
  form.elements.qty.disabled=!q;form.elements.qty.required=q;form.elements.qty.min=type==='in'||type==='out'?'0.001':'0';form.elements.qty.value=type==='create'?0:type==='count'?item.qty:'';
  form.elements.unitPrice.disabled=!price;form.elements.unitPrice.required=meta;form.elements.unitPrice.value=item?.unitPrice??0;
  form.elements.note.disabled=meta;$('#stock-qty-caption').textContent=type==='count'?'Фактически в наличии':type==='create'?'Начальный остаток':'Количество';updatePreview();dialog.showModal();
 }
 function updatePreview(){const q=Number(form.elements.qty.value),i=selected;$('#stock-move-preview').textContent=i&&['in','out','count'].includes(mode)?'После операции: '+qty(mode==='count'?q:i.qty+(mode==='in'?q:-q))+' '+i.unit+(mode==='in'?' · цена обновится на указанную':''):''}
 form.elements.qty.addEventListener('input',updatePreview);
 form.onsubmit=async e=>{e.preventDefault();if(busy)return;busy=true;$('#stock-save').disabled=true;$('#stock-close').disabled=true;$('#stock-form-error').textContent='';
  const data={type:mode,id:newId,opId,expected:selected?.revision??null,name:form.elements.name.value,category:form.elements.category.value,unit:form.elements.unit.value,minimum:Number(form.elements.minimum.value),unitPrice:form.elements.unitPrice.value===''?null:Number(form.elements.unitPrice.value),qty:Number(form.elements.qty.value),note:form.elements.note.value};
  try{const saved=await request(data);items=items.filter(i=>i.id!==saved.id).concat(saved);dialog.close();render();toast('Склад обновлён',true);onUpdate()}
  catch(e){$('#stock-form-error').textContent=e.message||'Не удалось сохранить.'}
  finally{busy=false;$('#stock-save').disabled=false;$('#stock-close').disabled=false}
 };
 $('#stock-close').onclick=()=>{if(!busy)dialog.close()};dialog.addEventListener('cancel',e=>{if(busy)e.preventDefault()});
 $('#stock-add').onclick=()=>open('create');$('#stock-reload').onclick=load;$('#stock-search').oninput=render;$('#stock-category').onchange=render;$('#stock-all').onclick=()=>filter(false);$('#stock-only-low').onclick=$('#stock-low').onclick=()=>filter(true);
 $('#stock-more').onclick=()=>{historyLimit+=30;render()};$('#stock-export').onclick=()=>download(JSON.stringify({app:'takto-stock',version:1,items},null,2),'application/json','TAKTO-stock.json');
 $('#stock-expense-add').onclick=()=>{const i=items.find(x=>x.id===$('#stock-expense-select').value);if(i){addExpense({name:i.name,qty:1,unit:i.unit,unitPrice:i.unitPrice});toast('Материал добавлен в смету');}};
 return {load};
}
