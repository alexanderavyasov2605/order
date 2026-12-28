import {techCards,cardById,techSearch,materialModes} from './techcards.mjs?v=9';
export function initTech({money,download,openRecipe,toast}){
 const $=s=>document.querySelector(s),E=(t,v,c)=>{const e=document.createElement(t);if(v!==null)e.textContent=v;if(c)e.className=c;return e};
 const dialog=$('#tech-dialog'),root=$('#tech-list');let active=null;
 const opt=(v,t)=>{const e=E('option',t);e.value=v;return e};
 for(const [id,name] of new Map(techCards.map(c=>[c.categoryId,c.category])))$('#tech-category').append(opt(id,name));
 $('#tech-count-caption').textContent=techCards.length+' позиций · нормы и контроль качества';
 const qty=v=>new Intl.NumberFormat('ru-RU',{maximumFractionDigits:3}).format(v);
 function render(){
  const cards=techSearch($('#tech-search').value,$('#tech-category').value);$('#tech-result-count').textContent=cards.length+' из '+techCards.length;root.replaceChildren();
  for(const c of cards){
   const d=E('details',null,'tech-card'),summary=E('summary',null),left=E('span',null,'tech-card-heading'),tag=E('span',c.comingSoon?'Скоро':c.preliminary?'Пробная':c.price===null?'По запросу':'Черновик','tech-tag');
   left.append(E('small',c.group+' · '+c.id),E('strong',c.name),E('small',c.price===null?'Цена по запросу':'Цена продажи '+money(c.price)));
   summary.append(left,tag);d.append(summary);
   d.addEventListener('toggle',()=>{if(d.open){active=c.id;for(const other of root.querySelectorAll('details[open]'))if(other!==d)other.open=false;}});
   const body=E('div',null,'tech-body');body.append(E('h3','Расход на одну позицию'));
   const mat=E('div',null,'tech-materials');for(const m of c.materials){const row=E('div',null,'tech-material '+m.mode),content=E('div',null),amount=E('div',null,'tech-amount');content.append(E('strong',m.name));if(m.note)content.append(E('small',m.note));amount.append(E('strong',m.qty===null?'—':qty(m.qty)+' '+m.unit),E('small',materialModes[m.mode]));row.append(content,amount);mat.append(row)}body.append(mat);
   if(c.components.length){const list=E('div',null,'tech-components');list.append(E('h3','Комплектация набора'));for(const p of c.components){const related=cardById.get(p.productId);const row=E('p',(p.qty===null?'':p.qty+' × ')+(related?.name??p.productId));if(related){const b=E('button','Открыть карту','light compact');b.type='button';b.onclick=()=>{$('#tech-category').value='';$('#tech-search').value=related.id;active=related.id;render()};row.append(b);}list.append(row)}body.append(list)}
   const s=E('ol',null,'tech-steps');for(const step of c.steps)s.append(E('li',step));body.append(E('h3','Процесс и контроль'),s);
   if(c.notes.length)for(const t of c.notes)body.append(E('p',t,'muted sm'));
   if(c.questions.length){const q=E('div',null,'tech-questions');q.append(E('strong','Что уточнить'),...c.questions.map(t=>E('p',t)));body.append(q)}
   const buttons=E('div',null,'actions'),b=E('button','Собрать рецептуру','primary');b.type='button';b.onclick=async()=>{if(!openRecipe)return;b.disabled=true;try{const success=await openRecipe(c);if(success)dialog.close();}finally{b.disabled=false;}};buttons.append(b);body.append(buttons);d.append(body);root.append(d);if(active===c.id)d.open=true;
  }
  if(!cards.length)root.append(E('p','Ничего не найдено.','empty'));
 }
 $('#tech-open').onclick=()=>{render();dialog.showModal()};
 $('#tech-close').onclick=()=>dialog.close();$('#tech-search').oninput=$('#tech-category').onchange=()=>{active=null;render()};
 $('#tech-export').onclick=()=>download(JSON.stringify({app:'takto-techcards',version:1,source:'Прайс TAKTO 28.12.2026',cards:techCards},null,2),'application/json','TAKTO-techcards.json');
}
