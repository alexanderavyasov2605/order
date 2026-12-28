import {catalogSnapshot} from './tech-catalog.mjs?v=9';
import {catalogPresets} from './presets.mjs?v=6';
const names=new Map(catalogPresets.map(p=>[p.id,p.name]));
const M=(name,unit,qty,mode,note='')=>({name,unit,qty,mode,note});
const fixed=(name,unit,qty,note='')=>M(name,unit,qty,'confirmed',note);
const calc=(name,unit,qty,note='')=>M(name,unit,qty,'calculated',note);
const draft=(name,unit,qty=null,note='')=>M(name,unit,qty,'draft',note);
const measured=(name,unit,note='')=>M(name,unit,null,'measure',note);
const shared=(name,unit,note='')=>M(name,unit,null,'shared',note);
const optional=(name,unit,note='')=>M(name,unit,null,'optional',note);
const ink=()=>measured('Чернила','мл','Замерить расход по контрольному тиражу и покрытию. Не списывать условный объём.');
const pack=()=>optional('Упаковка','шт','Выбрать по заказу; в составе набора не дублировать.');
const photo=format=>'Фотобумага '+format;
const foil=format=>'Плёнка для ламинации '+format;
const paper=format=>'Бумага '+format;
const board=format=>'Картон / материал обложки '+format;
const vinyl=()=>measured('Самоклеящийся винил','м²','Считать по реальному раскрою с технологическими полями и отходом.');
const sharedLabel=(n=1)=>shared('Самоклеящаяся бумага A4','лист',n+' шт. этикеток; списать целые фактически отпечатанные листы в «Общий лист» по площади.');
const transfer=()=>measured('Монтажная плёнка','м²','По площади отреза, если требуется.');
const magnet=(format,n)=>[calc(photo(format),'лист',n,'Один отпечаток на магнит, если используется отдельная заготовка; при раскрое считать общий лист.'),draft('Магнитная основа '+format,'шт',n,'Подтвердить тип основы (магнитная бумага, лента или заготовка).'),optional(foil(format),'лист','Если нужна защита поверхности.'),ink(),pack()];
const photoRows=(format,n)=>[calc(photo(format),'лист',n,'Готовые листы нужного формата; если режешь A4, учти реальный раскрой и поля.'),ink(),pack()];
const plate=(format,n=1)=>[calc(paper(format),'лист',n,'При раскрое из большего формата учти фактическую раскладку.'),ink(),optional(foil(format),'лист','По согласованию.'),pack()];
const flow={
 photo:['Проверить формат, разрешение, кадрирование и согласованный макет','Напечатать контрольный образец в Actual Size','Напечатать тираж, высушить, обрезать по меткам и пересчитать','Упаковать, записать брак и фактический расход'],
 bound:['Подготовить разворот/страницы и отдельно обложки','Распечатать пробу: размер, поля, ориентация и зона переплёта','Напечатать и обработать страницы, проверить порядок; пробить и переплести','Проверить перелистывание и комплектность, упаковать'],
 sticker:['Проверить размер, контур и материал','Разложить несколько заказов на листе, напечатать пробу; при Print & Cut проверить метки','Выполнить контрольный рез, снять лишнее, пересчитать готовые изделия','Списать фактический общий лист или отрез винила, упаковать'],
 cards:['Согласовать текст, размер и макет','Проверить раскладку, поля и пробную печать','Вырезать, при необходимости биговать/ламинировать','Пересчитать изделия, проверить края и упаковать'],
 gift:['Согласовать полный состав и даты','Подготовить компоненты по их техкартам','Собрать и проверить комплектность, не удваивать упаковку компонентов','Записать фактические материалы коробки и выдать'],
 candle:['Подтвердить совместимость воска, отдушки, тары и фитиля по документации поставщика','Определить массу заливки на пробном образце и проверить режим по инструкции воска','После выдержки выполнить тест горения и только затем допускать партию к продаже','Маркировка и упаковка; записать фактический расход и брак'],
 vinyl:['Согласовать цвет, размер и поверхность','Проверить совместимость плёнки, сделать тестовый рез','Вырезать, удалить лишнее, перенести на монтажную плёнку при необходимости','Проверить размеры, адгезию и комплектность'],
 lam:['Проверить формат, материал и совместимость с ламинацией','Проверить режим на пробе, запаять без пузырей','Обрезать с безопасным швом и проверить края']
};
function tech(p){
 const {id,group,rawName:n,categoryId:c}=p;let materials=[],steps=flow.photo,notes=[],questions=[],components=[];
 const name=names.get(id)??(group==='Фотобуки'?'Фотобук '+n:group==='Фотомагниты'?'Фотомагнит '+n:group==='Блокноты'&&!n.includes('Закладка')?'Блокнот '+n:group==='Раскраски по фотографиям'&&!n.includes('Отдельный')?'Раскраска '+n:group==='Календари'?'Календарь '+n:group==='Открытки'?'Открытка '+n:group==='Постеры'?'Постер '+n:n);
 let unit='1 позиция прайса';
 // Gift boxes deliberately compose other cards instead of fabricating the components.
 if(c==='gift-sets'){
  steps=flow.gift;const refs={
   'gift-sweet':[['sweets-1-1',1],['sweets-1-3',1],['cards-1-2',1]],
   'gift-memories':[['memories-2-7',1],['Фотомагнит: согласовать формат',1],['cards-1-2',1]],
   'gift-love':[['memories-1-1',1],['sweets-1-2',1],['sweets-1-3',1],['Открытки: согласовать тип',2],['memories-2-7',1]],
   'gift-family':[['Календарь-магнит: согласовать формат',1],['memories-2-2',1],['cards-1-2',1]],
   'gift-kids':[['paper-2-1',1],['sweets-1-1',1],['stickers-1-1',1]],
   'sweets-1-4':[['Индивидуальный состав по согласованию',null]]
  };components=(refs[id]??[]).map(([productId,qty])=>({productId,qty}));materials=[draft('Подарочная коробка или пакет','шт',1,'Тип/формат выбрать по размеру набора.'),optional('Наполнитель','г'),optional('Лента','м'),optional('Пломба / наклейка','шт'),optional('Защитная упаковка','шт')];notes.push('Состав комплектуется по отдельным техкартам; на складе расход каждого компонента учитывается один раз.');questions.push('Тип упаковки, размеры, фактические количества декоративных материалов.');
 }else if(c==='candles'){
  steps=flow.candle;materials=[draft('Тара 100 мл','шт',1,'Контроль фактической вместимости и безопасного уровня заливки.'),measured('Воск','г','100 мл — объём тары, не масса воска.'),measured('Совместимая отдушка '+n.split(' · ')[1]?.split(',')[0],'г','Дозировку определить по спецификации воска и отдушки.'),draft('Фитиль','шт',1,'Диаметр, тип и количество подтвердить тестом горения.'),draft('Держатель / крепление фитиля','шт',1,'Если предусмотрено конструкцией.'),optional('Крышка','шт'),sharedLabel(),pack()];questions.push('Тип воска, отдушка, диаметр тары, масса заливки, фитиль, тест горения.');notes.push('Концепт 100 мл, доступность и технология не подтверждены; не активировать без контрольной партии.');
 }else if(group==='Фотобуки'){
  steps=flow.bound;const format=n.includes('A5')?'A5':'10×15 см';const count=Number(n.match(/(\d+) страниц/)?.[1]??1),extra=n.includes('дополнительная');
  if(extra){materials=[calc(photo(format),'лист',1,'Дополнительный отдельный лист; обложка и пружина уже включены в основной фотобук.'),optional('Ламинация','лист','Если ламинируются внутренние страницы; учесть совместный раскрой.'),ink()];notes.push('Дополнительная позиция не включает второй комплект обложок или пружину.');}
  else{materials=[(format==='10×15 см'&&count===20?fixed:calc)(photo(format),'лист',count,format==='10×15 см'&&count===20?'Подтверждено: 20 отдельных листов.':'Предполагаем по одному отдельному листу на страницу; подтвердить для тиража.'),draft(board(format),'лист',2,'Передняя + задняя; подтвердить плотность и материал.'),(format==='10×15 см'?fixed:calc)('Пружина А4','шт',0.5,'10×15 подтверждено; для A5 половина пружины из правила А4 = 1.'),draft('Плёнка для ламинации','лист',null,format==='10×15 см'?'1 лист плёнки на 2 листа 10×15. Если все страницы + 2 обложки: '+Math.ceil((count+2)/2)+' лист.; если только обложки: 1.':'Формат плёнки и покрытие страниц/обложек уточнить.'),ink(),pack()];questions.push('Ламинируются все листы или только две обложки? Материал обложки?');}
 }else if(group==='Фотопечать'){
  if(n.startsWith('Полароид 7,5')){const count=Number(n.match(/(\d+) шт/)?.[1]??1);materials=[shared(photo('10×15 см'),'лист',count+' отпечатков 7,5×10; номинально по 2 на лист. Отдельный тираж: '+Math.ceil(count/2)+' лист.; при совмещении — фактический общий лист.'),ink(),pack()];notes.push('При одном фото не списывать автоматически 0,5 листа: остаток зависит от совмещения.');}
  else if(n.startsWith('Фото 10×15')){const count=Number(n.match(/(\d+) шт/)?.[1]??1);materials=photoRows('10×15 см',count);}
  else if(/\bA[456]\b/.test(n)){materials=photoRows(n.match(/\bA[456]\b/)[0],1);}
  else{materials=[shared(photo('по формату'),'лист','Подтвердить размеры, количество на лист и раскладку.'),ink(),pack()];questions.push('Точный размер фото/полоски и число на лист.')}
 }else if(group==='Фотомагниты'){
  const format=n.includes('7,5×10')?'7,5×10 см':n.includes('10×15')?'10×15 см':n.includes('A5')?'A5':'A4';const count=Number(n.match(/(\d+) шт/)?.[1]??1);
  materials=magnet(format,count);questions.push('Самоклеящаяся магнитная основа или печать на магнитном листе? Ламинирование?');
 }else if(c==='sweets'){
  steps=flow.sticker;const kinder=id!=='sweets-1-3';
  materials=kinder?[fixed(id==='sweets-1-1'?'Kinder, 4 порции':'Kinder, 8 порций','шт',1,'Подтверждено: один шоколад соответствующего формата.'),fixed('Пакет','шт',1,'Подтверждено владельцем.'),sharedLabel(),ink()]:[draft('Coca-Cola','шт',1,'Объём бутылки подтвердить.'),sharedLabel(),ink(),pack()];
  notes.push(kinder?'Развёртка и припуски проверяются на физической упаковке; размер зависит от формата.':'Согласовать объём и размеры бутылки; контроль посадки этикетки.');
 }else if(group==='Блокноты'&&!n.includes('Закладка')){
  steps=flow.bound;let format=n.includes('A6')?'A6':'A5';materials=[draft(paper(format),'лист',null,'48 страниц: 24 листа при двусторонней печати, 48 при односторонней; пересчитать на исходный формат бумаги.'),draft(board(format),'лист',2,'Обложка спереди и сзади; плотность подтвердить.'),draft('Пружина А4','шт',0.5,'Если пружинное крепление по правилу формата; если скобы, заменить по факту.'),optional(foil(format),'лист','Ламинация обложки по выбору.'),ink(),pack()];questions.push('48 страниц считаются сторонами или листами? Пружина или скобы?');
 }else if(n.includes('Закладка')||group==='Для творчества'){
  steps=flow.cards;materials=[shared('Плотная бумага / картон A4','лист','По размерам и фактической раскладке.'),optional('Ламинация','лист'),optional('Лента / кисточка','шт'),ink(),pack()];questions.push('Размер, количество элементов и материал.');
 }else if(group==='Раскраски по фотографиям'){
  steps=flow.bound;const format=n.match(/\bA[456]\b/)?.[0]??'A5',single=n.startsWith('Отдельный'),count=Number(n.match(/(\d+) страниц/)?.[1]??1);
  materials=[calc(paper(format),'лист',count,'Односторонняя печать по предыдущему формату раскрасок; A5 из А4 по фактической раскладке.'),ink(),pack()];
  if(!single){materials.push(draft(board(format),'лист',2,'Уточнить переднюю/заднюю обложку.'),draft('Пружина А4','шт',format==='A4'?1:0.5,'Для пружинного переплёта; если скобы — заменить.'),optional(foil(format),'лист','Если ламинируются обложки.'));questions.push('Плотность обычной бумаги, обложки и способ крепления.');}
 }else if(group==='Календари'){
  steps=n.includes('Перекидной')?flow.bound:flow.photo;const format=n.includes('10×15')?'10×15 см':n.match(/\bA[456]\b/)?.[0]??'A6';
  if(n.includes('Перекидной')){materials=[draft(photo(format),'лист',12,'Предполагаем 1 лист на месяц; уточнить титул, двусторонность.'),draft('Пружина А4','шт',format==='A4'?1:0.5,'Уточнить фактическую длину и подвес.'),draft(n.includes('настольный')?'Картон для подставки':n.includes('магнит')?'Магнитная основа':'Подвес календарный',n.includes('настольный')?'лист':'шт',null,'Количество определяется развёрткой.'),optional('Ламинация','лист'),ink(),pack()];questions.push('12 отдельных листов или 6 двусторонних? Титул, подставка, подвес, магнит.');}
  else if(n.includes('магнит'))materials=magnet(format,1);
  else materials=photoRows(format,1);
 }else if(group==='Постеры'){const format=n.includes('A5')?'A5':'A4';materials=photoRows(format,1);notes.push('Проверить читаемость текста и кодов на контрольной печати. QR/Spotify-код проверять только по предоставленной ссылке.');}
 else if(c==='kids'){
  steps=flow.cards;if(n.includes('книга')||n.includes('Дневник')){steps=flow.bound;materials=[draft(paper('по формату'),'лист',null,'Согласовать число страниц, односторонность и раскладку.'),draft('Материал обложки','лист',2,'Уточнить тип.'),draft('Пружина А4 / скобы','шт',null,'По выбранному формату и креплению.'),optional('Ламинация','лист'),ink(),pack()];}
  else if(id==='kids-1-5')materials=plate('A4',1);
  else materials=[shared('Плотная бумага A4','лист','Формат и количество карточек уточнить; фактическая раскладка.'),n.includes('ламинированные')?measured('Ламинация','лист','Число листов по раскладке карточек.'):optional('Ламинация','лист'),ink(),pack()];
  questions.push('Комплектность, размеры, способ крепления и упаковка.');
 }else if(group==='Открытки'){
  steps=flow.cards;materials=n.includes('Складная')?[draft('Плотная бумага A5 / раскрой A4','лист',1,'Развёртка A6 после сгиба требует A5; проверить поля и раскрой.'),ink(),optional('Конверт A6','шт')]:[draft('Плотная бумага 10×15 см','лист',1,'Подтвердить плотность и исходный формат.'),ink(),optional('Конверт','шт')];
 }else if(group==='Упаковка и фигурная резка'){
  steps=flow.sticker;if(n.includes('накле')||n.includes('Накле'))materials=[sharedLabel(n.includes('20')?20:1),ink(),optional('Ламинация','лист'),pack()];
  else{const count=n.includes('10 шт')?10:1;materials=[shared('Плотная бумага / картон A4','лист',count+' элементов; размеры, раскрой и припуски уточнить.'),optional('Лента / шнур','м'),optional('Клей / скотч','м'),ink(),pack()];}
  questions.push('Размер, тип материала, длина крепления и необходимость ламинации.');
 }else if(c==='stickers'){
  steps=flow.sticker;if(n.includes('Виниловая')){steps=flow.vinyl;materials=[vinyl(),transfer(),pack()];questions.push('Точная ширина и высота надписи, площадь монтажной плёнки.');}
  else{const count=n.includes('10 шт')?10:1;materials=[sharedLabel(count),ink(),optional('Ламинация','лист'),pack()];notes.push('A6/A5/A4 — размер готового стикерпака, не количество исходных листов. Учитывать поля Print & Cut и реальную раскладку.');}
 }else if(c==='merch'){
  steps=['Уточнить материал и размер футболки, тип термоплёнки и совместимость','Согласовать одноцветный дизайн и пробный отрез','Термоперенос по инструкции производителя плёнки; контроль тестового образца','Только после теста подтвердить качество и доступность'];materials=[draft('Футболка / изделие заказчика','шт',1,'Уточнить, предоставляет ли клиент футболку.'),measured('Термотрансферная плёнка','м²','По размерам принта и фактическому раскрою.'),optional('Защитный лист для переноса','шт'),pack()];notes.push('Скоро: технология и оборудование требуют подтверждения.');
 }else if(c==='party'){
  steps=flow.cards;const count=Number(n.match(/(\d+) (?:шт|элементов)/)?.[1]??0)||null;materials=[shared('Картон / плотная бумага A4','лист',(count?count+' элементов; ':'')+'Фактическая раскладка по размерам.'),ink(),optional('Лента / шнур','м'),optional('Клей / двусторонний скотч','м'),pack()];
  if(id==='party-1-1')materials.push(draft('Палочка топпера','шт',1,'Если требуется.'));
  if(id==='party-1-6')materials.push(draft('Палочки для фотобутафории','шт',10,'Если конструкция на держателях.'));
  questions.push('Размеры, число элементов, материалы крепления и состав набора.');
 }else if(c==='business'){
  if(id==='business-1-4'||id==='business-1-7'){steps=flow.vinyl;materials=[vinyl(),transfer(),pack()];}
  else if(id==='business-1-5'){steps=flow.vinyl;materials=[measured('Плёнка для трафарета','м²','Фактический отрез под A5 с полями.'),optional('Монтажная плёнка','м²'),pack()];}
  else if(id==='business-1-3'){steps=flow.cards;materials=[shared('Плотная бумага / картон A4','лист','30 ценников или бирок — размер и фактический раскрой.'),ink(),optional('Шнур / крепление','м'),pack()];}
  else {steps=flow.sticker;const count=Number(n.match(/(\d+) шт/)?.[1]??1);materials=[sharedLabel(count),ink(),optional('Ламинация / защита','лист'),pack()];notes.push('Для QR проверить считывание; для банок проверить адгезию к фактической поверхности и прозрачность/влагостойкость материала. Не обещать пищевой контакт без спецификации.');}
  questions.push('Точный размер, основа, поверхность, покрытие, цвет.');
 }else if(c==='services'){
  steps=flow.lam;const format=n.includes('A4')?'A4':n.includes('A5')?'A5':n.includes('A6')?'10×15 см':null;
  materials=id==='services-1-5'?[measured('Матовая плёнка','лист','Доплата за обложку: учесть только замену/добавление плёнки, не дублировать глянцевую.')]:format?[calc(foil(format),'лист',1,'Один пакет плёнки соответствующего формата; если используешь большой лист, считать раскладку по факту.')]:[measured('Плёнка для ламинации','лист','Малый формат: уточнить точный пакет или раскрой.')];
 }else{throw Error('Не покрыта позиция '+id)}
 return {...p,name,unit,materials,steps,notes,questions,components};
}
export const techCards=catalogSnapshot.map(tech);
export const cardById=new Map(techCards.map(c=>[c.id,c]));
export const materialModes={confirmed:'Подтверждено',calculated:'Расчёт',draft:'Уточнить',measure:'Замерить',shared:'Общий лист',optional:'По заказу'};
export function techSearch(query='',category=''){const q=query.toLocaleLowerCase('ru').trim();return techCards.filter(c=>(!category||c.categoryId===category)&&[c.name,c.group,c.category,c.id].join(' ').toLocaleLowerCase('ru').includes(q))}
export function techDraftRows(card,stock){return card.materials.filter(m=>['confirmed','calculated','draft','measure'].includes(m.mode)).map(m=>{const same=stock.find(s=>s.name.toLocaleLowerCase('ru').trim()===m.name.toLocaleLowerCase('ru').trim()&&s.unit===m.unit);return {materialId:same?.id??'',qty:m.qty??'',hint:m.name+' · '+materialModes[m.mode]+' · '+m.unit+(m.note?' · '+m.note:'')};});}
