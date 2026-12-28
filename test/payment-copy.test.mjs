import {test} from 'node:test';import assert from 'node:assert/strict';
import {normalizePayCard,paymentCaption,paymentStorageKey,createLocalPaymentSettings,receiptClipboardFormats,receiptSharePayload} from '../public/payment-copy.mjs';
const tg=id=>({initData:new URLSearchParams({user:JSON.stringify({id})}).toString()});
test('payment destination only locally, separated by Telegram account, text includes exact number',()=>{
 const m=new Map(),store={getItem:k=>m.get(k),setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)};
 const a=createLocalPaymentSettings(tg(101),store);assert.equal(a.card,'');assert.throws(()=>a.save('12'));
 assert.equal(a.save('1234 5678 9012 3456').persisted,true);assert.equal(a.card,'1234567890123456');assert.match(paymentCaption(a.card),/Номер карты:\n1234567890123456/);
 assert.equal(createLocalPaymentSettings(tg(202),store).card,'');assert.equal(createLocalPaymentSettings(tg(101),store).card,a.card);
 a.remove();assert.equal(createLocalPaymentSettings(tg(101),store).card,'');assert.equal(paymentStorageKey({}),null);assert.equal(createLocalPaymentSettings({},store).save('1234567890123456').persisted,false);
});
test('clipboard carries text and original image without changing printable receipt; share payload includes both',async()=>{
 const b=new Blob(['png'],{type:'image/png'}),c=paymentCaption('1234567890123456');
 const r=receiptClipboardFormats(b,c);assert.equal(r['image/png'],b);assert.equal(await r['text/plain'].text(),c);assert.deepEqual(Object.keys(receiptClipboardFormats(b)),['image/png']);
 const share=receiptSharePayload(b,'test.png',c);assert.equal(share.files[0].name,'test.png');assert.equal(await share.files[0].text(),'png');assert.equal(share.text,c);
});
