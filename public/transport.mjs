// Desktop WebViews and some proxy layers fail requests carrying Authorization/PUT/PATCH.
// The compatibility channel uses a simple same-origin POST; Telegram verification is unchanged.
export const desktopPlatform=(tg,ua='')=>!/^(android|android_x|ios)$/i.test(tg?.platform??'')&&(/^(tdesktop|macos|web|weba|webk|unigram)$/i.test(tg?.platform??'')||/Windows NT|Macintosh|X11; Linux/i.test(ua)&&!/Android|iPhone|iPad/i.test(ua));
let chosen=null;
export function initialTransport(tg,ua=typeof navigator==='undefined'?'':navigator.userAgent){return desktopPlatform(tg,ua)?'compatible':'standard'}
export const connectionMode=(tg)=>chosen??initialTransport(tg);
export function configureTransport(mode){chosen=['compatible','standard'].includes(mode)?mode:null;}
export async function requestApi(path,{method='GET',body}={},tg,send=fetch){
 const initData=tg?.initData||'',primary=connectionMode(tg),alternate=primary==='compatible'?'standard':'compatible';
 const call=(mode)=>{
  if(mode==='compatible')return send('/api/bridge',{method:'POST',headers:{'Content-Type':'text/plain;charset=UTF-8'},body:JSON.stringify({path,method,initData,body:body??null}),credentials:'same-origin'});
  const headers={Authorization:'tma '+initData};if(body!==undefined&&body!==null)headers['Content-Type']='application/json';
  return send(path,{method,headers,body:body===undefined||body===null?undefined:JSON.stringify(body),cache:'no-store',credentials:'same-origin'});
 };
 // Read-only retry only. Writes are never automatically repeated after unknown delivery.
 try{const r=await call(primary);
  if(method==='GET'&&primary==='compatible'&&(r.status===404||r.status===405)){const next=await call(alternate);chosen=alternate;return next;}
  return r;
 }catch(e){
  if(method==='GET'){const r=await call(alternate);chosen=alternate;return r;}
  // Do not retry this mutation. Switch transport for the next explicit request.
  chosen=alternate;throw Error('Нет связи. Проверь, не сохранилось ли изменение, и повтори после обновления.');
 }
}
