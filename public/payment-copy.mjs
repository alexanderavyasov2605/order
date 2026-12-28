// The card is an incoming transfer destination, never a payment credential
// for charging a card. Keep it on the owner's current device; no API or export.
export function normalizePayCard(value){
 const s=String(value??'').trim().replace(/[\s-]+/g,'');
 if(!/^\d{16,19}$/.test(s))throw Error('Проверь номер карты: 16–19 цифр.');
 return s;
}
export function paymentCaption(card){
 const number=normalizePayCard(card);
 return 'ТАКТО. | Реквизиты для оплаты\n\nНомер карты:\n'+number+'\n\nПосле оплаты, пожалуйста, отправьте чек в этот чат для подтверждения заказа.\n\nБлагодарим, что выбрали ТАКТО. 🤍';
}
export function paymentStorageKey(tg){
 try{const id=JSON.parse(new URLSearchParams(tg?.initData??'').get('user')||'null')?.id;if(Number.isSafeInteger(id)&&id>0)return 'takto-payment-destination-v1:'+id;}catch{}
 return null;
}
export function createLocalPaymentSettings(tg,storage){
 const key=paymentStorageKey(tg);let card='';
 if(key)try{card=normalizePayCard(storage.getItem(key))}catch{}
 return {get card(){return card},save(value){const clean=normalizePayCard(value);let persisted=false;if(key)try{storage.setItem(key,clean);persisted=true}catch{}card=clean;return {persisted,last4:clean.slice(-4)}},remove(){card='';if(key)try{storage.removeItem(key)}catch{}}};
}
export function receiptClipboardFormats(blob,caption=''){
 const formats={'image/png':blob};if(caption)formats['text/plain']=new Blob([caption],{type:'text/plain'});return formats;
}
export function receiptSharePayload(blob,filename,caption=''){
 const payload={files:[new File([blob],filename,{type:'image/png'})]};if(caption)payload.text=caption;return payload;
}
