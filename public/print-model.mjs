const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
export function splitPrint(totalSheets,unitPrice,shares){
 if(!Number.isSafeInteger(totalSheets)||totalSheets<1||totalSheets>100000||!Number.isSafeInteger(unitPrice)||unitPrice<0||unitPrice>100000000)throw Error('Введи фактическое целое число листов.');
 if(!Array.isArray(shares)||!shares.length||shares.length>20||new Set(shares.map(s=>s.orderId)).size!==shares.length||shares.some(s=>!uuid.test(s.orderId??'')||!Number.isSafeInteger(s.weight)||s.weight<1||s.weight>10000))throw Error('Выбери от 1 до 20 разных заказов и число этикеток.');
 const weight=shares.reduce((n,s)=>n+s.weight,0),cost=totalSheets*unitPrice;if(!Number.isSafeInteger(cost)||cost>100000000000)throw Error('Стоимость листов слишком большая.');
 // Use integer largest remainder to guarantee exact totals even when splitting 1/3.
 function distribute(total){const parts=shares.map((s,i)=>{const exact=BigInt(total)*BigInt(s.weight);return {i,value:Number(exact/BigInt(weight)),remainder:exact%BigInt(weight)}});let left=total-parts.reduce((a,p)=>a+p.value,0);for(const p of [...parts].sort((a,b)=>a.remainder>b.remainder?-1:a.remainder<b.remainder?1:a.i-b.i))if(left-->0)p.value++;return parts.map(p=>p.value);}
 const q=distribute(totalSheets*1000),c=distribute(cost);
 return shares.map((s,i)=>({orderId:s.orderId,weight:s.weight,qty:q[i]/1000,cost:c[i]}));
}
export function printSharesOf(rows){
 if(!Array.isArray(rows)||rows.length>150)throw Error('Неверная история печати.');
 const ids=new Set();return rows.map(r=>{if(!r||!uuid.test(r.batchId??'')||ids.has(r.batchId)||!uuid.test(r.materialId??'')||typeof r.name!=='string'||!r.name.trim()||r.name.length>100||typeof r.unit!=='string'||r.unit.length>20||!Number.isFinite(r.qty)||r.qty<0||r.qty>100000||!Number.isSafeInteger(r.cost)||r.cost<0||r.cost>100000000000||typeof r.at!=='string'||!Number.isFinite(+new Date(r.at)))throw Error('Неверная история печати.');ids.add(r.batchId);return {batchId:r.batchId,materialId:r.materialId,name:r.name,unit:r.unit,qty:r.qty,cost:r.cost,at:r.at}})
}
const key=s=>String(s??'').trim().replace(/\s+/g,' ').toLocaleLowerCase('ru');
export function printCost(o){return (o.printShares??[]).reduce((n,s)=>n+s.cost,0)}
export function isSharedExpense(r,o){return (o.printShares??[]).some(s=>key(s.name)===key(r.name)&&key(s.unit)===key(r.unit))}
export function allocatedEstimate(o){const shares=o.printShares??[],expenses=o.expenses??[];if(!shares.length&&!expenses.length)return null;return printCost(o)+expenses.filter(r=>!isSharedExpense(r,o)).reduce((n,r)=>n+Math.round(r.qty*r.unitPrice),0)}
