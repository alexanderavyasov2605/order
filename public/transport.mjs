// Same-origin requests only. All channels use the same Telegram session verification.
// Never retry a mutation after an uncertain delivery.
export const desktopPlatform=(tg,ua='')=>!/^(android|android_x|ios)$/i.test(tg?.platform??'')&&(/^(tdesktop|macos|web|weba|webk|unigram)$/i.test(tg?.platform??'')||/Windows NT|Macintosh|X11; Linux/i.test(ua)&&!/Android|iPhone|iPad/i.test(ua));
let chosen=null;
export function initialTransport(tg,ua=typeof navigator==='undefined'?'':navigator.userAgent){return desktopPlatform(tg,ua)?'compatible':'standard'}
export const connectionMode=tg=>chosen??initialTransport(tg);
export function configureTransport(mode){chosen=['compatible','standard','xhr'].includes(mode)?mode:null;}
export const transportLabel=m=>({compatible:'совместимый',standard:'стандартный',xhr:'резервный XHR'}[m]??m);
export function xhrRequest(path,opts={}){
 return new Promise((resolve,reject)=>{
  const x=new XMLHttpRequest();
  x.open(opts.method??'GET',path,true);x.timeout=12000;
  for(const [k,v] of Object.entries(opts.headers??{}))x.setRequestHeader(k,v);
  x.onload=()=>x.status?resolve({status:x.status,ok:x.status>=200&&x.status<300,text:async()=>x.responseText,json:async()=>JSON.parse(x.responseText)}):reject(Error('XHR: нет ответа'));
  x.onerror=()=>reject(Error('XHR: ошибка сети'));x.ontimeout=()=>reject(Error('XHR: время ожидания'));x.onabort=()=>reject(Error('XHR: отменено'));
  x.send(opts.body??null);
 });
}
const caller=(mode,path,method,body,initData,send,xhr)=>{
 if(mode==='compatible'||mode==='xhr')return (mode==='xhr'?xhr:send)('/api/bridge',{method:'POST',headers:{'Content-Type':'text/plain;charset=UTF-8'},body:JSON.stringify({path,method,initData,body:body??null}),credentials:'same-origin'});
 const headers={Authorization:'tma '+initData};if(body!==undefined&&body!==null)headers['Content-Type']='application/json';
 return send(path,{method,headers,body:body===undefined||body===null?undefined:JSON.stringify(body),cache:'no-store',credentials:'same-origin'});
};
export async function requestApi(path,{method='GET',body}={},tg,send=globalThis.fetch,xhr=typeof XMLHttpRequest==='undefined'?null:xhrRequest){
 const initData=tg?.initData||'',primary=connectionMode(tg),alternate=primary==='standard'?'compatible':'standard';
 const modes=[primary,alternate,...(xhr&&primary!=='xhr'?['xhr']:[])];
 for(let i=0;i<modes.length;i++){
  const mode=modes[i];try{
   const r=await caller(mode,path,method,body,initData,send,xhr);
   if(method==='GET'&&(mode==='compatible'||mode==='xhr')&&(r.status===404||r.status===405)&&i+1<modes.length)continue;
   if(i>0)chosen=mode;return r;
  }catch(e){
   if(method!=='GET'){chosen=alternate;throw Error('Нет связи. Проверь, не сохранилось ли изменение, и повтори после обновления.');}
   if(i===modes.length-1)throw e;
  }
 }
}
const fetchTimed=async(path,opts)=>{
 const c=new AbortController(),timer=setTimeout(()=>c.abort(),9000);
 try{return await fetch(path,{...opts,signal:c.signal})}finally{clearTimeout(timer)}
};
// Read-only probes, no signed payload, order contents or details are ever shown/logged.
export async function diagnoseTransport(tg,send=fetchTimed,xhr=typeof XMLHttpRequest==='undefined'?null:xhrRequest){
 const modes=['compatible','standard',...(xhr?['xhr']:[])];
 return Promise.all(modes.map(async mode=>{
  try{const r=await caller(mode,'/api/orders','GET',null,tg?.initData||'',send,xhr);
   if(!r.ok)return {mode,status:r.status,label:'HTTP '+r.status,ok:false};
   const j=await r.json();return {mode,status:r.status,label:Array.isArray(j.orders)?'OK':'неожиданный ответ',ok:Array.isArray(j.orders)};
  }catch(e){return {mode,status:0,label:e?.name==='AbortError'?'тайм-аут':'нет ответа',ok:false}}
 }));
}
