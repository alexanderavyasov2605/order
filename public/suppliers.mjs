import {requestApi} from './transport.mjs?v=12';
import {supplier,readSupplierBackup,pricesText,parsePrices,supplierLimit} from './suppliers-model.mjs?v=24';
export function initSuppliers({preview,tg,toast,download}){
 const $=s=>document.querySelector(s),root=$('#supplier-list'),status=$('#supplier-status'),dialog=$('#supplier-dialog'),form=$('#supplier-form');
 const el=(tag,text='',cls='')=>{const e=document.createElement(tag);if(text)e.textContent=text;if(cls)e.className=cls;return e};
 const button=(text,fn,cls='light compact')=>{const b=el('button',text,cls);b.type='button';b.onclick=fn;return b};
 let items=[],loaded=false,busy=false,loading=false,selected=null,photo='',id=null;
 const key='takto-suppliers-preview-v24';
 const val=(x)=>new Intl.NumberFormat('ru-RU',{maximumFractionDigits:2}).format(x.price)+(x.currency==='USD'?' $':' сум')+' / '+x.unit;
 async function request(method='GET',body,id=''){
  if(preview){
   const map=new Map(JSON.parse(localStorage.getItem(key)||'[]').map(x=>[x.id,x]));
   if(method==='GET')return {items:[...map.values()]};
   if(method==='POST'){let added=0;for(const i of readSupplierBackup(body))if(!map.has(i.id)&&map.size<supplierLimit){map.set(i.id,{...i,revision:1});added++}localStorage.setItem(key,JSON.stringify([...map.values()]));return {items:[...map.values()],added}}
   const old=map.get(id);if((old?.revision??null)!==body.expected)throw Error('Обнови список.');
   const item={...supplier(body),revision:(old?.revision??0)+1};map.set(id,item);localStorage.setItem(key,JSON.stringify([...map.values()]));return {item};
  }
  const r=await requestApi('/api/suppliers'+(id?'/'+id:''),{method,body},tg),j=await r.json();if(!r.ok)throw Error(j.error||'Не удалось открыть поставщиков.');return j;
 }
 function link(text,url,isTg=false){const a=el('a',text,'light compact supplier-link');a.href=url;if(isTg){a.target='_blank';a.rel='noopener noreferrer';a.addEventListener('click',e=>{if(tg?.openTelegramLink){e.preventDefault();try{tg.openTelegramLink(url)}catch{window.open(url,'_blank','noopener')}}})}return a}
 async function copy(s){try{await navigator.clipboard.writeText(s);toast('Контакт скопирован',true)}catch{toast('Не удалось скопировать. Выдели текст вручную.')}}
 function render(){
  root.replaceChildren();const q=$('#supplier-search').value.trim().toLocaleLowerCase('ru');
  $('#supplier-count').textContent=items.length+' поставщиков · '+items.reduce((n,i)=>n+i.prices.length,0)+' ценовых условий';
  for(const s of [...items].sort((a,b)=>a.name.localeCompare(b.name,'ru'))){
   const meta=[s.name,s.category,s.phone,s.telegram,s.address].join(' ').toLocaleLowerCase('ru'),match=!q||meta.includes(q);
   const rows=s.prices.filter(r=>match||[r.material,r.tier].join(' ').toLocaleLowerCase('ru').includes(q));if(!match&&!rows.length)continue;
   const card=el('article','','box supplier-card'),head=el('div','','section-head'),left=el('div');left.append(el('p',s.category||'ПОСТАВЩИК','eyebrow'),el('h2',s.name));head.append(left,button('Править',()=>open(s)));card.append(head);
   if(s.date)card.append(el('p','Прайс получен '+s.date.split('-').reverse().join('.'),'muted sm'));if(s.address)card.append(el('p',s.address,'sm'));
   const actions=el('div','','supplier-actions');if(s.telegram)actions.append(link('@'+s.telegram,'https://t.me/'+s.telegram,true));if(s.phone)actions.append(link(s.phone,'tel:'+s.phone.replace(/[^+0-9]/g,'')));if(s.telegram||s.phone)actions.append(button('Копировать контакты',()=>copy([s.name,s.phone,s.telegram?'@'+s.telegram:'',s.address].filter(Boolean).join('\n'))));card.append(actions);
   if(s.note)card.append(el('p',s.note,'supplier-note sm'));
   if(s.photo){const details=el('details','','supplier-photo');details.append(el('summary','Фото образцов / палитра'));const img=el('img');img.alt='Палитра поставщика '+s.name;img.src=s.photo;img.loading='lazy';details.append(img);card.append(details)}
   const groups=new Map();for(const p of rows){if(!groups.has(p.material))groups.set(p.material,[]);groups.get(p.material).push(p)}
   if(groups.size){const list=el('div','','supplier-prices');for(const [name,ps] of groups){const section=el('section','','supplier-material');section.append(el('h3',name));const price=el('dl');for(const p of ps){const dt=el('dt',p.tier||'Розница'),dd=el('dd',val(p));price.append(dt,dd)}section.append(price);list.append(section)}card.append(list)}else card.append(el('p','Прайс пока не внесён.','muted sm'));
   root.append(card);
  }
  if(!root.childElementCount)root.append(el('div',items.length?'Ничего не найдено.':'Поставщиков пока нет. Добавь карточку или импортируй готовый прайс.','box empty'));
  $('#supplier-add').disabled=!loaded||busy;$('#supplier-import').disabled=!loaded||busy;$('#supplier-export').disabled=!loaded||!items.length||busy;
 }
 async function load(){
  if(loading||busy)return;loading=true;status.textContent='Загружаю поставщиков…';
  try{items=(await request()).items;loaded=true;status.textContent='';render()}catch(e){status.textContent=e.message;loaded=false;render()}finally{loading=false}
 }
 function open(s=null){
  if(!loaded||busy)return;selected=s;id=s?.id??crypto.randomUUID();photo=s?.photo??'';form.reset();$('#supplier-form-error').textContent='';
  for(const k of ['name','category','phone','telegram','address','note','date'])form.elements[k].value=s?.[k]??'';
  form.elements.prices.value=pricesText(s?.prices??[]);$('#supplier-photo-indicator').textContent=photo?'Фото сохранено. Можно заменить.':'Фото не добавлено.';$('#supplier-remove-photo').hidden=!photo;
  $('#supplier-dialog-title').textContent=s?'Карточка поставщика':'Новый поставщик';dialog.showModal();dialog.querySelector('.dock-content').scrollTop=0;
 }
 $('#supplier-photo-file').onchange=async e=>{
  const f=e.target.files[0];e.target.value='';if(!f)return;
  try{
   if(f.size>15000000)throw Error('Фото слишком большое.');
   const img=await createImageBitmap(f);const canvas=document.createElement('canvas'),max=1000,scale=Math.min(1,max/Math.max(img.width,img.height));canvas.width=Math.round(img.width*scale);canvas.height=Math.round(img.height*scale);canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);img.close?.();let data=canvas.toDataURL('image/jpeg',0.75);if(data.length>220000)data=canvas.toDataURL('image/jpeg',0.5);if(data.length>220000)throw Error('Фото слишком большое после сжатия.');photo=data;$('#supplier-photo-indicator').textContent='Фото готово к сохранению.';$('#supplier-remove-photo').hidden=false;
  }catch(err){$('#supplier-form-error').textContent=err.message}
 };
 $('#supplier-remove-photo').onclick=()=>{photo='';$('#supplier-photo-indicator').textContent='Фото удалено из черновика.';$('#supplier-remove-photo').hidden=true};
 form.onsubmit=async e=>{e.preventDefault();if(busy)return;busy=true;$('#supplier-save').disabled=true;$('#supplier-close').disabled=true;$('#supplier-form-error').textContent='';
  try{const data={id,photo,prices:parsePrices(form.elements.prices.value),expected:selected?.revision??null};for(const k of ['name','category','phone','telegram','address','note','date'])data[k]=form.elements[k].value;const v=supplier(data);const {item}=await request('PUT',{...v,expected:data.expected},id);items=items.filter(i=>i.id!==item.id).concat(item);dialog.close();toast('Поставщик сохранён',true)}
  catch(err){$('#supplier-form-error').textContent=err.message}
  finally{busy=false;$('#supplier-save').disabled=false;$('#supplier-close').disabled=false;render()}
 };
 $('#supplier-close').onclick=()=>{if(!busy)dialog.close()};dialog.addEventListener('cancel',e=>{if(busy)e.preventDefault()});
 $('#supplier-add').onclick=()=>open();$('#supplier-reload').onclick=load;$('#supplier-search').oninput=render;
 $('#supplier-import').onclick=()=>$('#supplier-import-file').click();
 $('#supplier-import-file').onchange=async e=>{
  const f=e.target.files[0];e.target.value='';if(!f||busy||!loaded)return;busy=true;render();
  try{if(f.size>4000000)throw Error('Файл слишком большой.');const b=JSON.parse(await f.text()), parsed=readSupplierBackup(b);
   if(!confirm('Добавить '+parsed.length+' поставщика(ов), '+parsed.reduce((n,i)=>n+i.prices.length,0)+' ценовых условий? Существующие записи не изменятся.'))return;
   const r=await request('POST',{app:'takto-suppliers',version:1,items:parsed});items=r.items;status.textContent='Добавлено: '+r.added+' · Пропущено: '+(parsed.length-r.added);toast('Импорт завершён',true);
  }catch(err){status.textContent=err.message||'Не удалось импортировать.'}finally{busy=false;render()}
 };
 $('#supplier-export').onclick=()=>download(JSON.stringify({app:'takto-suppliers',version:1,items},null,2),'application/json','TAKTO-suppliers.json');
 return {load};
}
