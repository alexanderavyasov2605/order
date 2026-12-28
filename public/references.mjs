import {referenceCards} from './references-data.mjs?v=1';

export function pngFromImage(src,{imageFactory=()=>new Image(),canvasFactory=()=>document.createElement('canvas')}={}){
 return new Promise((resolve,reject)=>{
  const image=imageFactory();
  image.onload=()=>{try{
   const c=canvasFactory();c.width=image.naturalWidth;c.height=image.naturalHeight;
   const ctx=c.getContext('2d');if(!ctx||!c.width||!c.height)throw Error('Изображение недоступно.');
   ctx.drawImage(image,0,0);
   c.toBlob(blob=>blob?resolve(blob):reject(Error('Не удалось подготовить PNG.')),'image/png');
  }catch(e){reject(e)}};
  image.onerror=()=>reject(Error('Не удалось загрузить изображение.'));
  image.src=src;
 });
}
// The ClipboardItem receives a promise synchronously, before the user gesture is lost.
// Safari/iOS in particular may reject an await-before-write pattern.
export async function copyReference(blobPromise,navigatorObject=globalThis.navigator,Item=globalThis.ClipboardItem){
 if(!navigatorObject?.clipboard?.write||typeof Item!=='function')throw Error('Буфер изображений недоступен.');
 return navigatorObject.clipboard.write([new Item({'image/png':blobPromise})]);
}
const E=(tag,text=null,cls='')=>{const e=document.createElement(tag);if(text!==null)e.textContent=text;if(cls)e.className=cls;return e;};
export function initReferences({root,toast=()=>{}}){
 if(!root)return {render(){}};
 const prepared=new Map();
 function getPNG(card){
  if(!prepared.has(card.id)){
   const promise=pngFromImage(card.image).catch(err=>{prepared.delete(card.id);throw err;});
   prepared.set(card.id,promise);
  }
  return prepared.get(card.id);
 }
 const button=(text,onClick,cls='light compact')=>{const b=E('button',text,cls);b.type='button';b.onclick=onClick;return b;};
 async function copy(card,status,btn){
  btn.disabled=true;status.textContent='Готовлю изображение…';
  try{if(!navigator?.clipboard?.write||typeof globalThis.ClipboardItem!=='function')throw Error('Буфер изображений недоступен.');await copyReference(getPNG(card));status.textContent='✓ Изображение PNG в буфере обмена.';toast('Фото скопировано',true);}
  catch{status.textContent='Копирование изображения недоступно в этом Telegram. Скачай PNG или нажми «Поделиться».';}
  finally{btn.disabled=false;}
 }
 async function save(card,status,btn){
  btn.disabled=true;
  try{const blob=await getPNG(card),url=URL.createObjectURL(blob),a=E('a');a.href=url;a.download='TAKTO-'+card.id+'.png';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),15000);status.textContent='PNG подготовлен к скачиванию.';}
  catch{status.textContent='Не удалось подготовить PNG. Открой фото и сохрани его вручную.';}
  finally{btn.disabled=false;}
 }
 function actions(card,status){
  const row=E('div',null,'ref-actions');
  const c=button('Копировать фото',()=>copy(card,status,c),'primary compact');
  const d=button('Скачать PNG',()=>save(card,status,d));
  row.append(c,d);
  if(typeof navigator.share==='function'&&typeof navigator.canShare==='function'){
   const share=button('Поделиться',async()=>{try{await navigator.share({files:[shareFile]});status.textContent='Изображение передано в меню «Поделиться».';}catch(e){if(e?.name!=='AbortError')status.textContent='Не получилось поделиться. Скачай PNG.';}});
   let shareFile=null;share.hidden=true;row.append(share);
   // Prepare in advance: navigator.share itself must run directly in a click handler.
   getPNG(card).then(blob=>{const file=new File([blob],'TAKTO-'+card.id+'.png',{type:'image/png'});if(navigator.canShare({files:[file]})){shareFile=file;share.hidden=false;}}).catch(()=>{});
  }
  return row;
 }
 const head=E('div',null,'section-head');const heading=E('div');heading.append(E('p','КАТАЛОГ / TAKTO.','eyebrow'),E('h1','Фото-референсы'));head.append(heading);
 const intro=E('div',null,'box ref-intro');intro.append(E('strong','Быстрые фото для клиента'),E('p','Выбери категорию → копируй фото. Это примеры оформления, не фотографии готовых заказов.','muted sm'));
 const filter=E('select');filter.setAttribute('aria-label','Категории фото-референсов');for(const [v,t] of [['all','Все категории'],...referenceCards.map(c=>[c.id,c.title])]){const o=E('option',t);o.value=v;filter.append(o)}
 const filters=E('div',null,'filters ref-filter');filters.append(filter);
 const grid=E('div',null,'ref-grid');
 const dialog=E('dialog',null,'ref-preview');const dh=E('div',null,'section-head');const title=E('h2','Предпросмотр');const close=button('✕',()=>dialog.close());close.setAttribute('aria-label','Закрыть предпросмотр');dh.append(title,close);const detail=E('div');dialog.append(dh,detail);root.append(head,intro,filters,grid,dialog);
 function open(card){
  title.textContent=card.title;const image=E('img');image.src=card.image;image.alt=card.title+' — иллюстративный пример';const status=E('p',null,'muted sm ref-status');status.setAttribute('role','status');detail.replaceChildren(image,actions(card,status),status);dialog.showModal();
 }
 function render(){
  grid.replaceChildren();
  for(const card of referenceCards.filter(c=>filter.value==='all'||c.id===filter.value)){
   const tile=E('article',null,'box ref-card'),preview=button('',()=>open(card),'ref-image-btn');preview.setAttribute('aria-label','Предпросмотр: '+card.title);const img=E('img');img.loading='lazy';img.src=card.image;img.alt=card.title+' — иллюстративный пример';preview.append(img);
   const status=E('p',null,'muted sm ref-status');status.setAttribute('role','status');tile.append(preview,E('h2',card.title),actions(card,status),status);grid.append(tile);
  }
 }
 filter.onchange=render;render();return {render};
}
