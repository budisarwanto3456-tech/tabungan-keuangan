'use client';

// Device intent is separate from browser permission and the server registration.
// Only a previously opted-in account may be repaired automatically.
export type PushIntent={enabled:boolean;endpoint?:string;candidate?:string};
export type DeviceStatus={permission:NotificationPermission|'unsupported';state:'checking'|'active'|'disabled'|'paused'|'permission'|'repairing'|'unavailable'|'error';showDetails:boolean;message?:string};
type AccountState={enabled:boolean;userId?:string;publicKey?:string};
export const notificationApi=async(body?:unknown)=>{
 const abort=new AbortController(),timer=setTimeout(()=>abort.abort(),12000);
 try{const res=await fetch('/api/notifications',{method:body?'POST':'GET',cache:'no-store',signal:abort.signal,headers:body?{'Content-Type':'application/json'}:undefined,body:body?JSON.stringify(body):undefined});
 const result=await res.json();if(!res.ok)throw Object.assign(new Error(result.error||'Pusat notifikasi belum tersedia.'),{code:result.code,status:res.status});return result;}catch(e){if(abort.signal.aborted)throw Error('Koneksi notifikasi terlalu lama. Akan dicoba lagi.');throw e}finally{clearTimeout(timer)}
};
export const supportsPush=()=>typeof window!=='undefined'&&'Notification'in window&&'serviceWorker'in navigator&&'PushManager'in window;
export const keyBytes=(value:string)=>Uint8Array.from(atob(value.replace(/-/g,'+').replace(/_/g,'/')+'='.repeat((4-value.length%4)%4)),c=>c.charCodeAt(0));

export interface DeviceDeps {
 permission:()=>DeviceStatus['permission'];
 requestPermission:()=>Promise<NotificationPermission>;
 registration:()=>Promise<ServiceWorkerRegistration>;
 read:(userId:string)=>PushIntent|null;
 write:(userId:string,value:PushIntent)=>void;
 api:(body:Record<string,unknown>)=>Promise<any>;
 lock?:<T>(fn:()=>Promise<T>)=>Promise<T>;
}
export function createDeviceController(deps:DeviceDeps){
 let queue:Promise<unknown>=Promise.resolve();
 const suspended=new Set<string>();
 const serial=<T,>(fn:()=>Promise<T>):Promise<T>=>{const task=()=>deps.lock?deps.lock(fn):fn();const run=queue.then(task,task);queue=run.catch(()=>{});return run};
 const status=(state:DeviceStatus['state'],message?:string,showDetails=false):DeviceStatus=>({permission:deps.permission(),state,message,showDetails});
 const api=(userId:string,body:Record<string,unknown>)=>deps.api({...body,userId});
 const repair=async(userId:string,account:AccountState,explicit=false):Promise<DeviceStatus>=>{
  if(suspended.has(userId)||account.userId&&account.userId!==userId)return status('paused');
  const permission=deps.permission();
  if(permission==='unsupported')return status('unavailable','Browser ini belum mendukung push.');
  const intent=deps.read(userId);
  if(!account.enabled)return status('paused','Notifikasi akun dinonaktifkan.');
  if(permission!=='granted')return status('permission','Izinkan notifikasi melalui pengaturan HP.');
  if(intent?.enabled===false&&!explicit)return status('disabled');
  try{
   const registration=await deps.registration();let sub=await registration.pushManager.getSubscription();
   // Existing installations can be adopted only when the server confirms ownership.
   const existing=sub?await api(userId,{action:'device',endpoint:sub.endpoint}):null;
   if(!explicit&&!intent?.enabled&&!existing?.registered)return status('disabled');
   const previous=intent?.endpoint||sub?.endpoint;
   const currentKey=sub?.options.applicationServerKey;
   const keyChanged=!!(account.publicKey&&currentKey&&Array.from(new Uint8Array(currentKey)).join(',')!==Array.from(keyBytes(account.publicKey)).join(','));
   if(existing?.registered&&!explicit&&sub&&!keyChanged){
    deps.write(userId,{enabled:true,endpoint:sub.endpoint});
    return status('active',undefined,!!existing.showDetails);
   }
   // Never request a permission prompt or bind an unknown user's subscription during recovery.
   if(!explicit&&sub&&!existing?.registered&&intent?.endpoint!==sub.endpoint&&intent?.candidate!==sub.endpoint){
    return status('error','Perangkat perlu dihubungkan ulang. Tekan Aktifkan notifikasi HP.');
   }
   const {publicKey}=await api(userId,{action:'key'});const needed=keyBytes(publicKey);
   if(sub&&!existing?.registered&&intent?.endpoint===sub.endpoint&&intent?.candidate!==sub.endpoint&&!explicit){await sub.unsubscribe();sub=null}
   if(sub){const old=sub.options.applicationServerKey;if(old&&Array.from(new Uint8Array(old)).join(',')!==Array.from(needed).join(',')){await sub.unsubscribe();sub=null}}
   if(suspended.has(userId)||deps.read(userId)?.enabled===false)return status('paused');
   if(!sub)sub=await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:needed});
   if(suspended.has(userId)||deps.read(userId)?.enabled===false){await sub.unsubscribe();return status('paused')}
   // Store the candidate before the network call so transient failures can be retried.
   // Retain the old endpoint until replacement is confirmed (server device cap).
   deps.write(userId,{enabled:true,endpoint:previous,candidate:sub.endpoint});
   await api(userId,{action:'subscribe',endpoint:sub.endpoint,keys:sub.toJSON().keys,previousEndpoint:previous});
   if(suspended.has(userId)||deps.read(userId)?.enabled===false){try{await api(userId,{action:'unsubscribe',endpoint:sub.endpoint})}finally{await sub.unsubscribe()}return status('paused')}
   deps.write(userId,{enabled:true,endpoint:sub.endpoint});
   const device=await api(userId,{action:'device',endpoint:sub.endpoint});
   if(!device.registered)return status('error','Pendaftaran belum terkonfirmasi. Akan dicoba lagi.');
   return status('active',undefined,!!device.showDetails);
  }catch(e){return status('error',(e as Error).message||'Koneksi push belum siap. Akan dicoba lagi.')}
 };
 return {
  resume(userId:string){suspended.delete(userId)},
  reconcile(userId:string,account:AccountState){return serial(()=>repair(userId,account))},
  async enable(userId:string,account:AccountState):Promise<DeviceStatus>{
   if(!account.enabled)return status('paused','Aktifkan notifikasi akun dahulu.');
   if(deps.permission()==='unsupported')return status('unavailable','Browser ini belum mendukung push.');
   // Keep requestPermission in the originating user gesture, not the queued task.
   try{const permission=deps.permission()==='granted'?'granted':await deps.requestPermission();if(permission!=='granted')return status('permission','Izin notifikasi belum diberikan.')}
   catch(e){return status('error',(e as Error).message)}
   deps.write(userId,{enabled:true,endpoint:deps.read(userId)?.endpoint});
   return serial(()=>repair(userId,account,true));
  },
  async disable(userId:string){
   const old=deps.read(userId);deps.write(userId,{enabled:false,endpoint:old?.endpoint});
   return serial(async()=>{
    const registration=await deps.registration();const sub=await registration.pushManager.getSubscription();
    const owned=sub?await api(userId,{action:'device',endpoint:sub.endpoint}).catch(()=>null):null;
    const ours=!!sub&&(owned?.registered||old?.endpoint===sub.endpoint||old?.candidate===sub.endpoint);const endpoint=ours?sub?.endpoint:old?.endpoint;
    try{if(endpoint)await api(userId,{action:'unsubscribe',endpoint})}
    finally{if(ours&&sub)await sub.unsubscribe()}
    deps.write(userId,{enabled:false});return status('disabled');
   });
  },
  async detach(userId:string){
   // Preserve permission/intent on logout, but detach the endpoint before session removal.
   suspended.add(userId);
   return serial(async()=>{
    let endpoint=deps.read(userId)?.endpoint;
    try{const sub=await(await deps.registration()).pushManager.getSubscription();endpoint=sub?.endpoint||endpoint;
     if(sub){const intent=deps.read(userId);const owned=await api(userId,{action:'device',endpoint:sub.endpoint}).catch(()=>null);if(owned?.registered&&!intent)deps.write(userId,{enabled:true,endpoint:sub.endpoint});if(!owned?.registered&&intent?.endpoint!==sub.endpoint&&intent?.candidate!==sub.endpoint)return intent?.endpoint;}
     if(endpoint)try{await api(userId,{action:'unsubscribe',endpoint})}catch{}
     if(sub)await sub.unsubscribe();
    }catch{}
    return endpoint;
   });
  },
  renew(userId:string,account:AccountState){
   return serial(async()=>{
    if(!deps.read(userId)?.enabled||suspended.has(userId))return status('disabled');
    try{const sub=await(await deps.registration()).pushManager.getSubscription();if(sub)await sub.unsubscribe()}
    catch(e){return status('error',(e as Error).message)}
    return repair(userId,account);
   })
  }
 }
}
const prefix='finora-push-intent-v2:';
const memory=new Map<string,PushIntent>();
const read=(id:string):PushIntent|null=>{try{const raw=localStorage.getItem(prefix+id);if(raw){const value=JSON.parse(raw);if(typeof value.enabled==='boolean')return value}}catch{}return memory.get(id)||null};
const write=(id:string,value:PushIntent)=>{memory.set(id,value);try{localStorage.setItem(prefix+id,JSON.stringify(value))}catch{}};
export async function pushRegistration(){
 if(!supportsPush())throw new Error('Browser ini belum mendukung push. iPhone: pasang Finora ke Layar Utama.');
 const r=await navigator.serviceWorker.getRegistration();
 if(r?.active)return r;
 await navigator.serviceWorker.register('/sw.js');
 let timer:ReturnType<typeof setTimeout>|undefined;
 try{return await Promise.race([navigator.serviceWorker.ready,new Promise<never>((_,reject)=>{timer=setTimeout(()=>reject(new Error('Service worker belum siap. Akan dicoba lagi.')),8000)})])}
 finally{clearTimeout(timer)}
}
export const pushDevice=createDeviceController({permission:()=>supportsPush()?Notification.permission:'unsupported',requestPermission:()=>Notification.requestPermission(),registration:pushRegistration,read,write,api:notificationApi,lock:async fn=>typeof navigator!=='undefined'&&navigator.locks?await navigator.locks.request('finora-push-device-v2',fn):await fn()});
