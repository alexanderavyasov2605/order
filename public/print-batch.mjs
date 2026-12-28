import {requestApi} from './transport.mjs?v=12';
import {splitPrint} from './print-model.mjs?v=8';
import {stockChange} from './stock-model.mjs?v=7';
import {orderNumber} from './model.mjs?v=8';
export function initPrintBatch({preview,tg,getOrders,money,toast,reloadOrders,reloadStock,applyPreview}){
 const $=s=>document.querySelector(s),E=(tag,t,c)=>{const e=document.createElement(tag);if(t!==null)e.textContent=t;if(c)e.className=c;return e},form=$('#print-batch-form'),dialog=$('#print-batch-dialog'),skey='takto-stock-preview-v7',bkey='takto-print-preview-v8',pkey='takto-production-preview-v8';let stock=[],batches=[],busy=false,draft=null,loading=false;
 const opt=(v,t)=>{const e=E('option',t);e.value=v;return e},num=n=>new Intl.NumberFormat('ru-RU',{maximumFractionDigits:3}).format(n),get=k=>JSON.parse(localStorage.getItem(k)||'[]');
 async function api(area,method='GET',id=null,data=null){
  if(preview){
   if(area==='stock')return {items:get(skey)};const all=get(bkey);if(method==='GET')return {batches:all};
   const existing=all.find(b=>b.id===id);if(existing)return {batch:existing,already:true};
   const stock=get(skey),material=stock.find(s=>s.id===data.materialId);if(!material||material.revision!==data.expectedRevision)throw Error('Обнови остаток.');
   if(get(pkey).some(r=>data.shares.some(s=>s.orderId===r.orderId)))throw Error('Заказ уже списан по рецептуре.');
   const shares=splitPrint(data.qty,material.unitPrice,data.shares),now=new Date(),next=stockChange(material,{id:material.id,opId:id,expected:material.revision,qty:data.qty,type:'out',note:'Общий лист'},now);
   const batch={id,at:now.toISOString(),materialId:material.id,name:material.name,unit:material.unit,qty:data.qty,unitPrice:material.unitPrice,totalCost:data.qty*material.unitPrice,shares};
   applyPreview(batch);localStorage.setItem(skey,JSON.stringify(stock.map(s=>s.id===next.id?next:s)));localStorage.setItem(bkey,JSON.stringify(all.concat(batch)));return {batch};
  }
  const r=await requestApi('/api/'+area+(id?'/'+id:''),{method,body:data},tg);const j=await r.json();if(!r.ok)throw Error(j.error||'Ошибка печати');return j;
 }
 function history(){const root=$('#print-batch-history');root.replaceChildren();for(const b of [...batches].sort((a,b)=>b.at.localeCompare(a.at)).slice(0,10)){const row=E('div',null,'cash-row'),left=E('div',null),right=E('div',null,'cash-right');left.append(E('strong',b.name+' · '+num(b.qty)+' лист.'),E('small',b.shares.map(s=>orderNumber(s.orderId)+' → '+money(s.cost)).join(' · ')));right.append(E('strong',money(b.totalCost)));row.append(left,right);root.append(row)}if(!batches.length)root.append(E('p','Общих листов пока нет.','empty'))}
 async function load(){if(loading)return;loading=true;try{const [a,b]=await Promise.all([api('stock'),api('print-batch')]);stock=a.items.filter(s=>['лист','шт'].includes(s.unit));batches=b.batches;history();$('#print-batch-status').textContent=''}catch(e){$('#print-batch-status').textContent=e.message}finally{loading=false}}
 function selected(){return [...form.querySelectorAll('.print-share-line')].map(row=>({orderId:row.querySelector('select').value,weight:Number(row.querySelector('input').value)}))}
 function plan(){
  const material=stock.find(s=>s.id===form.elements.material.value),qty=Number(form.elements.qty.value);const root=$('#print-batch-preview');root.replaceChildren();$('#print-batch-save').disabled=true;
  if(!material)return;try{const shares=splitPrint(qty,material.unitPrice,selected());if(qty>material.qty)throw Error('На складе недостаточно листов.');root.append(E('strong','Со склада: '+qty+' лист. · '+money(qty*material.unitPrice)));for(const s of shares){const o=getOrders().find(o=>o.id===s.orderId);root.append(E('p',(o?.title||orderNumber(s.orderId))+' · '+num(s.qty)+' лист. · '+money(s.cost)))}$('#print-batch-save').disabled=busy;return {material,qty,shares}}catch(e){root.append(E('p',e.message,'muted sm'))}
 }
 function addLine(){if($('#print-share-lines').childElementCount>=20)return;const row=E('div',null,'print-share-line'),select=E('select',null),weight=E('input',null),del=E('button','×','danger compact');select.required=true;select.setAttribute('aria-label','Заказ');select.append(opt('','Заказ…'),...getOrders().filter(o=>o.status!=='canceled').map(o=>opt(o.id,orderNumber(o.id)+' · '+o.title+(o.client?' · '+o.client:''))));weight.type='number';weight.min=1;weight.max=10000;weight.step=1;weight.value=1;weight.required=true;weight.inputMode='numeric';weight.setAttribute('aria-label','Вес или число этикеток');del.type='button';del.onclick=()=>{row.remove();if(!$('#print-share-lines').childElementCount)addLine();plan()};select.onchange=weight.oninput=plan;row.append(select,weight,del);$('#print-share-lines').append(row);plan()}
 $('#print-batch-add').onclick=async()=>{if(busy)return;try{const a=await api('stock');stock=a.items.filter(s=>['лист','шт'].includes(s.unit));if(!stock.length){toast('Добавь бумагу на склад в листах.');return}if(!getOrders().some(o=>o.status!=='canceled')){toast('Сначала создай заказ.');return}draft=crypto.randomUUID();form.reset();form.elements.material.replaceChildren(opt('','Выбери бумагу…'),...stock.map(s=>opt(s.id,s.name+' · '+num(s.qty)+' '+s.unit+' · '+money(s.unitPrice))));form.elements.qty.value=1;$('#print-share-lines').replaceChildren();$('#print-batch-error').textContent='';addLine();dialog.showModal()}catch(e){toast(e.message)}};
 $('#print-share-add').onclick=addLine;form.elements.material.onchange=form.elements.qty.oninput=plan;$('#print-batch-close').onclick=()=>{if(!busy)dialog.close()};dialog.addEventListener('cancel',e=>{if(busy)e.preventDefault()});
 form.onsubmit=async e=>{e.preventDefault();if(busy)return;const p=plan();if(!p)return;busy=true;$('#print-batch-save').disabled=$('#print-batch-close').disabled=true;try{const r=await api('print-batch','PUT',draft,{id:draft,materialId:p.material.id,expectedRevision:p.material.revision,qty:p.qty,shares:p.shares.map(({orderId,weight})=>({orderId,weight}))});dialog.close();batches=batches.filter(b=>b.id!==r.batch.id).concat(r.batch);history();toast('Листы распределены по заказам',true);await reloadOrders();reloadStock()}catch(e){$('#print-batch-error').textContent=e.message}finally{busy=false;$('#print-batch-close').disabled=false;plan()}};
 return {load};
}
