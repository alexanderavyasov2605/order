import { idPattern,dateOK } from './model.mjs';
export const supplierLimit=30;
const str=(v,max,required=false)=>{
 if(typeof v!=='string'||v.length>max||required&&!v.trim())throw Error('Проверь текстовые поля.');
 return v.trim();
};
export function supplier(input){
 if(!input||typeof input!=='object'||!idPattern.test(input.id??''))throw Error('Неверный номер поставщика.');
 const name=str(input.name,120,true),category=str(input.category??'',100),phone=str(input.phone??'',50),telegram=str(input.telegram??'',40).replace(/^@/,'');
 if(phone&&!/^[+0-9 ()-]{5,50}$/.test(phone))throw Error('Проверь телефон.');
 if(telegram&&!/^[A-Za-z0-9_]{5,32}$/.test(telegram))throw Error('Укажи только имя Telegram без ссылки.');
 const address=str(input.address??'',300),note=str(input.note??'',600),date=str(input.date??'',10);
 if(date&&!dateOK(date))throw Error('Проверь дату прайса.');
 if(!Array.isArray(input.prices)||input.prices.length>250)throw Error('Максимум 250 строк прайса.');
 const prices=input.prices.map(r=>{
  if(!r||typeof r!=='object')throw Error('Неверная строка прайса.');
  const material=str(r.material,100,true),tier=str(r.tier??'',60),unit=str(r.unit??'',40,true);
  if(!['UZS','USD'].includes(r.currency)||typeof r.price!=='number'||!Number.isFinite(r.price)||r.price<=0||r.price>1e10||r.currency==='UZS'&&!Number.isInteger(r.price)||Math.abs(r.price*100-Math.round(r.price*100))>1e-5)throw Error('Проверь сумму и валюту.');
  return {material,tier,price:r.price,currency:r.currency,unit};
 });
 if(new Set(prices.map(r=>[r.material.toLowerCase(),r.tier.toLowerCase(),r.currency,r.unit].join('|'))).size!==prices.length)throw Error('В прайсе повторяются одинаковые условия.');
 const photo=str(input.photo??'',220000);
 if(photo&&!/^data:image\/(?:jpeg|webp|png);base64,[A-Za-z0-9+/]+={0,2}$/.test(photo))throw Error('Неверный формат палитры.');
 return {id:input.id,name,category,phone,telegram,address,note,date,prices,photo};
}
export function readSupplierBackup(b){
 if(!b||b.app!=='takto-suppliers'||b.version!==1||!Array.isArray(b.items)||!b.items.length||b.items.length>supplierLimit)throw Error('Это не файл поставщиков TAKTO.');
 const items=b.items.map(supplier);
 if(new Set(items.map(i=>i.id)).size!==items.length)throw Error('В файле повторяются поставщики.');
 return items;
}
export function pricesText(rows){return rows.map(r=>[r.material,r.tier,r.price,r.currency,r.unit].join(' ; ')).join('\n')}
export function parsePrices(text){
 return text.split(/\r?\n/).filter(l=>l.trim()).map((line,i)=>{
  const parts=line.split(';').map(x=>x.trim());
  if(parts.length!==5||!parts[2]||!/^\d+(?:[.,]\d{1,2})?$/.test(parts[2].replace(/\s/g,'')))throw Error('Строка '+(i+1)+': товар ; условие ; цена ; UZS или USD ; единица');
  return {material:parts[0],tier:parts[1],price:Number(parts[2].replace(/\s/g,'').replace(',','.')),currency:parts[3].toUpperCase(),unit:parts[4]};
 });
}
