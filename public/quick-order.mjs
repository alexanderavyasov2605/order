import {catalogCopyRows} from './catalog-copy.mjs?v=21';
const norm=s=>String(s??'').toLocaleLowerCase('ru').replace(/ё/g,'е').replace(/[’‘ʻʼ]/g,"'").replace(/киндер(?:а|ов|ы)?/g,'kinder').replace(/(?:coca[\s-]?cola|кока[\s-]?кола|кола|колы)/g,'coca-cola').replace(/блакнот|блокнотик/g,'блокнот').replace(/фото[\s-]?бук(?:а|ов|и)?/g,'фотобук').replace(/поларойд|полароид(?:ов|ы)?/g,'полароид').replace(/[аa](?=[456]\b)/g,'a').replace(/\s+/g,' ').trim();
const moneyPattern=String.raw`(?:\d{1,3}(?:[ \u00a0\u202f]\d{3})+|\d+(?:[.,]\d+)?)\s*(?:тыс\.?|ming|минг|[кk](?=\s|$|[.,;!])|сум(?:ов)?|so'?m|sum|uzs)?`;
function amount(s){const raw=String(s??'').trim();let v=raw.match(/^\d{1,3}(?:[ \u00a0\u202f]\d{3})+|^\d+(?:[.,]\d+)?/)?.[0];if(!v)return null;v=Number(v.replace(/[ \u00a0\u202f]/g,'').replace(',','.'))*(/(?:тыс\.?|ming|минг|[кk])\s*$/i.test(raw)?1000:1);return Number.isSafeInteger(v)&&v>=0&&v<=100000000000?v:null;}
function dayISO(y,m,d){const t=new Date(Date.UTC(y,m-1,d));return t.getUTCFullYear()===y&&t.getUTCMonth()===m-1&&t.getUTCDate()===d?t.toISOString().slice(0,10):''}
const months={января:1,февраля:2,марта:3,апреля:4,мая:5,июня:6,июля:7,августа:8,сентября:9,октября:10,ноября:11,декабря:12};
const dateToken=String.raw`(?:послезавтра|завтра|сегодня|ertaga|bugun|\d{4}-\d{1,2}-\d{1,2}|\d{1,2}[./]\d{1,2}(?:[./]\d{2,4})?|\d{1,2}\s+(?:января|февраля|марта|апреля|мая|июня|июля|августа|сентября|октября|ноября|декабря)(?:\s+\d{4})?)`;
function dateFrom(s,today,warnings){const value=norm(s),year=+today.slice(0,4),dates=[];
 for(const m of value.matchAll(/(?:^|[^\p{L}])(послезавтра|завтра|сегодня|ertaga|bugun)(?!\p{L})/gu)){const d=new Date(today+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+({сегодня:0,bugun:0,завтра:1,ertaga:1,послезавтра:2}[m[1]]));dates.push(d.toISOString().slice(0,10));}
 const add=(y,m,d)=>{let iso=dayISO(y??year,m,d);if(!iso){warnings.push('Невозможная дата — уточни срок.');return;}if(y==null){if(iso<today)iso=dayISO(year+1,m,d);warnings.push('Год срока предположен, проверь дату.');}if(iso)dates.push(iso);};
 for(const m of value.matchAll(/(?:^|[^\d])(\d{4})-(\d{1,2})-(\d{1,2})(?![\d-])|(?:^|[^\d])(\d{1,2})[./](\d{1,2})(?:[./](\d{2,4}))?(?![\d./])/g)){if(m[1])add(+m[1],+m[2],+m[3]);else add(m[6]?(m[6].length===2?2000+(+m[6]):+m[6]):null,+m[5],+m[4]);}
 for(const m of value.matchAll(/(?:^|[^\d])(\d{1,2})\s+(января|февраля|марта|апреля|мая|июня|июля|августа|сентября|октября|ноября|декабря)(?:\s+(\d{4}))?(?!\p{L})/gu))add(m[3]?+m[3]:null,months[m[2]],+m[1]);
 const unique=[...new Set(dates)];if(unique.length>1){warnings.push('Несколько дат — выбери срок вручную.');return '';}return unique[0]??'';}
const stop=new Set(['см','шт','штук','стр','страниц','страницы','страница','порций','порции','порц','на','по','с','и','за','персональной','этикеткой','обложка','обложкой']);
function tokens(s){return norm(s).replace(/[×х]/g,'x').match(/[a-zа-я0-9]+(?:-[a-zа-я]+)?/gu)?.filter(t=>!stop.has(t))??[]}
function catalogMatch(s,catalog){const words=tokens(s);if(!words.length)return null;let options=catalog.filter(p=>Number.isSafeInteger(p.unitPrice)&&p.unitPrice>=0&&p.name&&words.every(w=>tokens(p.name+' '+(p.group??'')).includes(w)));if(options.length===1)return options[0];options=options.filter(p=>norm(p.name)===norm(s));return options.length===1?options[0]:null;}
// Catalogue bullets are structured rows, not free-form phrases. Commas, «и»,
// size symbols and bundle contents are part of a single product name.
const copyKey=s=>String(s??'').toLocaleLowerCase('ru').replace(/ё/g,'е').replace(/[’‘ʻʼ]/g,"'").replace(/\s+/g,' ').trim();
const copyProducts=new Map();
for(const p of catalogCopyRows)for(const [group,name] of [[p.group,p.name],[p.groupUz,p.nameUz]]){const key=copyKey(group+' / '+name);if(copyProducts.has(key))copyProducts.set(key,null);else copyProducts.set(key,p);}
function catalogBullet(raw,catalog,warnings){
 const m=raw.trim().match(/^•\s*(.+?)\s+[×x]\s*(\d{1,6})\s+[—–-]\s+(.+)$/iu);
 if(!m)return null;
 const qty=Number(m[2]);if(qty<1||qty>1000000){warnings.push('Проверь количество в строке каталога: '+m[1].slice(0,90)+'.');return false;}
 const p=copyProducts.get(copyKey(m[1]));
 // Resolve current bilingual row to its existing canonical Russian name. Do
 // not persist a hidden ID that could conflict with an operator editing the name.
 const preset=p&&catalog.find(r=>r.id===p.id);
 const rawName=m[1].trim();
 const name=p?(preset?.name??p.name):('Уточнить товар: '+rawName).slice(0,200);
 if(!p)warnings.push('Неизвестная позиция каталога — уточни товар и состав: «'+rawName.slice(0,110)+'».');
 const priceText=m[3].trim().replace(/\s*\((?:уточнить цену|narxini aniqlashtiring)\)\s*$/iu,'');
 let unitPrice=null,priceSource=null;
 if(/^(?:цена по запросу|narxi kelishiladi)$/iu.test(priceText)){
  warnings.push('Согласуй цену за единицу «'+name+'».');
 }else if(new RegExp('^('+moneyPattern+')$','iu').test(priceText)&&/(?:сум(?:ов)?|so'?m|sum|uzs)$/iu.test(priceText)){
  const total=amount(priceText);
  if(total!==null&&total%qty===0){
   unitPrice=total/qty;priceSource='catalog-line';
   if(!p||p.preliminary||p.price===null||unitPrice!==p.price)warnings.push('Проверь цену «'+name+'»: в заявке '+unitPrice+' сум за единицу.');
  }else warnings.push('Сумма по строке «'+name+'» не делится на количество — уточни цену за единицу.');
 }else warnings.push('Не распознана цена «'+name+'» — уточни вручную.');
 return {name,qty,unitPrice,priceSource,qtySource:'explicit'};
}
function extractItems(source,catalog,warnings){const items=[];
 // Capture every structured bullet before applying the free-text splitter.
 const rest=[];
 for(const raw of source.split('\n')){
  if(!/^\s*•/.test(raw)){rest.push(raw);continue;}
  if(!/\s+\/\s+/.test(raw)){rest.push(raw.replace(/^\s*•\s*/,''));continue;}
  const item=catalogBullet(raw,catalog,warnings);
  if(item)items.push(item);
  else{warnings.push('Неполная строка каталога — проверь вручную: '+raw.trim().slice(0,110)+'.');items.push({name:('Уточнить товар: '+raw.trim().replace(/^•\s*/, '')).slice(0,200),qty:null,unitPrice:null,priceSource:null,qtySource:null});}
 }
 source=rest.join('\n');
 for(const raw of source.split(/[\n;]+|\s+\+\s+|(?:,\s*|\s+и\s+)(?=(?:\d+\s+)?(?:kinder|киндер|кола|coca|блокнот|фотобук|раскраска|полароид))/iu)){
 let line=raw.trim();if(!line)continue;if(/^(?:ориентировочно|taxminiy summa)\s*:/iu.test(line))continue;if(/^(?:клиент|имя|фио|тел(?:ефон)?\.?|номер(?: телефона)?|адрес|срок|дата|когда|готовность|доставка|оплачено|оплата|предоплата|аванс|итого|сумма|остаток|цена|narx|ism|telefon|manzil|jami|oldindan)\s*[:—-]/iu.test(line))continue;
 const explicit=/^(?:товар|позиция|заказ|заказываю|buyurtma)\s*[:—-]\s*/iu.test(line);
 line=line.replace(/^(?:товар|позиция|заказ|заказываю|buyurtma)\s*[:—-]\s*/iu,'').replace(/^(?:здравствуйте|добрый день|привет|салом|salom)[!,.\s]+/iu,'').replace(/^(?:мне\s+)?(?:нужно|нужен|нужна|нужны|хочу|заказать|можно|kerak)\s+/iu,'');
 line=line.split(/(?:,\s*|\s+)(?=(?:на\s+завтра|к\s+завтра|до\s+завтра|завтра|сегодня|послезавтра|ertaga|bugun|к\s+\d{1,2}[./]|до\s+\d{1,2}[./]|оплатил(?:а)?|оплачено|предоплата|аванс|итого|сумма|имя\s*:|тел(?:ефон)?\s*:|адрес\s*:|\+998)(?!\p{L}))/iu)[0].trim();
 let unitPrice=null,priceSource=null;
 const pm=line.match(new RegExp('(?:\\s|^)(?:по\\s+|цена\\s*[:—-]?\\s*|narx\\s*[:—-]?\\s*)('+moneyPattern+')\\s*$','iu'));
 if(pm){unitPrice=amount(pm[1]);priceSource='explicit';line=line.slice(0,pm.index).trim();}else{const currency=line.match(new RegExp('(?:\\s*[-—:=]\\s*|\\s+)('+moneyPattern+')\\s*$','iu'));if(currency&&/(?:тыс|ming|минг|[кk]\s*$|сум|so'?m|sum|uzs)/iu.test(currency[1])){line=line.slice(0,currency.index).trim();unitPrice=amount(currency[1]);priceSource='trailing';}}
 let qty=1,qtySource='default';let m=line.match(/^(\d{1,6})\s*(?:шт\.?|дона|dona|[x×])\s*/iu);if(m){qty=+m[1];qtySource='explicit';line=line.slice(m[0].length).trim();}else if((m=line.match(/^(\d{1,6})\s+(?=[\p{L}])/u))){qty=+m[1];qtySource='explicit';line=line.slice(m[0].length).trim();}else if((m=line.match(/\s+(?:[×x]\s*(\d{1,6})|(\d{1,6})\s*(?:шт\.?|дона|dona))$/iu))&&!catalogMatch(line,catalog)){qty=+(m[1]??m[2]);qtySource='explicit';line=line.slice(0,m.index).trim();}
 line=line.replace(/[,.!?]+$/g,'').trim();if(!line||!qty||qty>1000000)continue;
 const preset=catalogMatch(line,catalog),looksProduct=/\b(?:kinder|coca-cola)\b|фотобук|фото|фотомагнит|блокнот|тетрад|раскрас|полароид|календар|открытк|стикер|постер|свеч|наклейк|коробк|подарочн|шоколад|магнит/iu.test(norm(line));if(!preset&&!explicit&&!looksProduct)continue;if(line.length>200){warnings.push('Уточни название позиции вручную.');continue;}
 if(priceSource==='trailing'&&qty!==1){warnings.push('Проверь сумму для «'+line+'»: неизвестно, это цена за единицу или весь тираж.');unitPrice=null;priceSource='ambiguous';}
 if(unitPrice===null&&preset&&priceSource!=='ambiguous'){unitPrice=preset.unitPrice;priceSource='catalog';warnings.push('Цена «'+preset.name+'» взята из прайса — проверь.');}else if(unitPrice===null)warnings.push('Уточни цену для «'+line+'».');
 if(!preset)warnings.push('Проверь название и вариант товара «'+line+'».');if(qtySource==='default')warnings.push('Количество «'+(preset?.name??line)+'» предполагается 1 — проверь.');items.push({name:preset?.name??line,qty,unitPrice,priceSource:priceSource==='trailing'?'explicit':priceSource,qtySource});}
 if(items.length>25)warnings.push('Распознано больше 25 позиций — остальные нужно добавить отдельным заказом.');return items.slice(0,25);}
export function parseQuickOrder(input,{catalog=[],today=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Tashkent',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date())}={}){
 const original=String(input??'').trim(),source=original.replace(/\r\n?/g,'\n').replace(/[\u00a0\u202f]/g,' ').replace(/[’‘ʻʼ]/g,"'"),warnings=[];if(!/^\d{4}-\d{2}-\d{2}$/.test(today))throw Error('Expected ISO date');
 const client=(source.match(/(?:^|[\n,;])\s*(?:имя|клиент|фио|ism)\s*[:—-]\s*([^\n,;]+)/iu)?.[1]??source.match(/(?:меня\s+зовут|ismim)\s+([\p{L}][\p{L}'’ -]{0,60})(?=[,.;!\n]|$)/iu)?.[1]??'').trim().slice(0,100);
 let phone='',phoneMatch=source.match(/(?:\+998|(?:^|[^\d])998)\s*\(?\d{2}\)?(?:[\s-]*\d){7}(?!\d)/u);if(!phoneMatch)phoneMatch=source.match(/(?:телефон|тел\.?|telefon|номер(?: телефона)?)\s*[:—-]?\s*(\d{2}(?:[\s-]*\d){7})(?!\d)/iu);if(phoneMatch){const digits=(phoneMatch[1]??phoneMatch[0]).replace(/\D/g,'');if(digits.length===9)phone='+998'+digits;else if(digits.length===12&&digits.startsWith('998'))phone='+'+digits;}
 const address=(source.match(/(?:^|[\n;])\s*(?:адрес|manzil)\s*[:—-]\s*([^\n;]+)/iu)?.[1]??'').trim().slice(0,300);
 const contexts=[...source.matchAll(new RegExp('(?:срок|готовность|готово\\s+к|нужно\\s+к|нужно\\s+на|дата|когда|до|к|на|tayyor)\\s*[:—-]?\\s*('+dateToken+')(?![\\p{L}\\d])','giu'))].map(m=>m[1]);const rel=[...source.matchAll(/(?:^|[^\p{L}])(послезавтра|завтра|сегодня|ertaga|bugun)(?!\p{L})/giu)].map(m=>m[1]);const standalone=[...source.matchAll(new RegExp('^\\s*('+dateToken+')\\s*$','gimu'))].map(m=>m[1]);
 const due=dateFrom((contexts.length?contexts:[...rel,...standalone]).join(' '),today,warnings);
 const payment=source.match(new RegExp('(?:^|[\\s,;])(?:оплачено|оплатил(?:а)?|заплатил(?:а)?|получено|внесен[ао]?\\s+аванс|внесен[ао]?\\s+предоплата|предоплата|аванс|oldindan)\\s*[:—-]?\\s*('+moneyPattern+')','iu'));let paid=payment&&!/(?:не\s+(?:оплатил|оплачено)|предоплата\s+будет|аванс\s+будет)/iu.test(source)?amount(payment[1]):null;if(paid===null&&/(?:не оплачено|без предоплаты|без аванса)/iu.test(source))paid=0;if(paid!==null)warnings.push('Проверь, что это уже полученная оплата, а не обещание клиента.');
 const totalMatch=source.match(new RegExp('(?:^|[\\s,;])(?:итого|общая сумма|сумма заказа|jami|ориентировочно|taxminiy summa)\\s*[:—-]?\\s*('+moneyPattern+')','iu')),quotedTotal=totalMatch?amount(totalMatch[1]):null,items=extractItems(source,catalog,warnings);if(quotedTotal!==null&&items.length&&items.every(i=>i.unitPrice!==null)&&items.reduce((a,i)=>a+i.qty*i.unitPrice,0)!==quotedTotal)warnings.push('Итог сообщения не совпадает с суммой позиций — проверь цены.');
 if(!client)warnings.push('Имя клиента не распознано.');if(!phone)warnings.push('Телефон не распознан.');if(!due)warnings.push('Срок заказа не распознан.');if(!items.length)warnings.push('Позиции не распознаны — добавь вручную.');return {client,phone,address,due,items,paid,quotedTotal,note:original.slice(0,1000),warnings:[...new Set(warnings)]};}
