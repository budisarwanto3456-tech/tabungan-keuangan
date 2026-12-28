'use client';
import {useEffect,useState,useCallback,useRef} from 'react';
import {notificationApi as api,pushDevice,pushRegistration as reg,supportsPush as support,type DeviceStatus} from './notification-device';
import {Bell,BellRing,Check,CheckCheck,Clock,RefreshCw,ShieldCheck,Smartphone,AlertCircle,Settings2,ArrowDownLeft,ArrowUpRight,AlertTriangle} from 'lucide-react';
import {defaults,normalizePrefs,preferenceLabels,type Preferences,type NotificationItem,type PrefKey} from '../lib/notifications';
type State={userId?:string;configured:boolean;enabled:boolean;preferences:Preferences;items:NotificationItem[];devices:number;publicKey?:string};
const defaultState:State={configured:false,enabled:false,preferences:defaults,items:[],devices:0};
export async function disconnectNotificationDevice(userId:string){return pushDevice.detach(userId)}
export function useNotificationBadge(userId?:string){
 const [count,setCount]=useState(0);
 useEffect(()=>{
  if(!userId){setCount(0);return}
  pushDevice.resume(userId);let active=true,running=false,lastCheck=0;
  const refresh=async(force=false)=>{
   if(!active||running||document.visibilityState==='hidden')return;
   running=true;
   try{const state=await api();if(!active||state.userId&&state.userId!==userId)return;setCount(state.items.filter((n:NotificationItem)=>!n.read_at).length);
    if(force||Date.now()-lastCheck>60000){lastCheck=Date.now();await pushDevice.reconcile(userId,state)}
   }catch{/* Temporary failures do not clear the previous badge or opt-in. */}finally{running=false}
  };
  const fn=()=>void refresh(),online=()=>void refresh(true),changed=(e:MessageEvent)=>{if(e.data?.type==='finora-push-changed')online();else fn()};
  fn();window.addEventListener('focus',fn);window.addEventListener('online',online);window.addEventListener('finora-notifications-changed',fn);document.addEventListener('visibilitychange',fn);navigator.serviceWorker?.addEventListener('message',changed);
  const timer=setInterval(fn,5*60*1000);
  return()=>{active=false;clearInterval(timer);window.removeEventListener('focus',fn);window.removeEventListener('online',online);window.removeEventListener('finora-notifications-changed',fn);document.removeEventListener('visibilitychange',fn);navigator.serviceWorker?.removeEventListener('message',changed)}
 },[userId]);return count
}

function NotificationBody({item}:{item:NotificationItem}){
 if(item.kind!=='income'&&item.kind!=='expense')return <small>{item.body}</small>;
 const match=item.body.match(/^([\s\S]*) · (Rp[0-9.,]+) · ([\s\S]*)$/);
 if(!match)return <small className={'flow-amount flow-'+item.kind}>{item.body}</small>;
 return <small>{match[1]} · <span className={'flow-amount flow-'+item.kind}>{item.kind==='income'?'+':'−'}{match[2]}</span>{match[3]?' · '+match[3]:''}</small>;
}
function toneFor(kind:NotificationItem['kind']){
 return kind==='income'?'income':kind==='expense'?'expense':kind==='overspend'||kind==='budget'||kind==='safe'?'warning':'neutral';
}

export default function NotificationCenter({userId,onSettings}:{userId?:string;onSettings:()=>void}){
 const [state,setState]=useState<State>(defaultState),[prefs,setPrefs]=useState<Preferences>(defaults),[enabled,setEnabled]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[error,setError]=useState(''),[device,setDevice]=useState<DeviceStatus>({state:'checking',permission:'default',showDetails:false}),[tab,setTab]=useState<'inbox'|'settings'>('inbox');
 const [loaded,setLoaded]=useState(false),[saving,setSaving]=useState(false),[unsaved,setUnsaved]=useState(false);
 const desired=useRef({enabled:false,preferences:defaults}),revision=useRef(0),pending=useRef(false),saveRunning=useRef(false),alive=useRef(true),loading=useRef(false);
 const registered=device.state==='active',permission=device.permission,showDetails=device.showDetails;
 const load=useCallback(async()=>{
  if(!userId||loading.current)return;loading.current=true;const version=revision.current;
  try{const x=await api();if(!alive.current||x.userId&&x.userId!==userId)return;
   setState(s=>pending.current||version!==revision.current?{...x,enabled:s.enabled,preferences:s.preferences}:x);setLoaded(true);
   if(!pending.current&&version===revision.current){desired.current={enabled:x.enabled,preferences:normalizePrefs(x.preferences)};setEnabled(x.enabled);setPrefs(desired.current.preferences)}
   const result=await pushDevice.reconcile(userId,x);if(alive.current)setDevice(result);
  }catch(e){if(alive.current)setError((e as Error).message)}finally{loading.current=false}
 },[userId]);
 useEffect(()=>{alive.current=true;void load();const fn=()=>void load();window.addEventListener('focus',fn);window.addEventListener('online',fn);window.addEventListener('finora-notifications-changed',fn);document.addEventListener('visibilitychange',fn);navigator.serviceWorker?.addEventListener('message',fn);return()=>{alive.current=false;window.removeEventListener('focus',fn);window.removeEventListener('online',fn);window.removeEventListener('finora-notifications-changed',fn);document.removeEventListener('visibilitychange',fn);navigator.serviceWorker?.removeEventListener('message',fn)}},[load]);
 const perform=async(fn:()=>Promise<void>)=>{if(busy||saveRunning.current)return;setBusy(true);setError('');setMessage('');try{await fn();await load();window.dispatchEvent(new Event('finora-notifications-changed'))}catch(e){setError((e as Error).message)}finally{setBusy(false)}};
 const flushSettings=async()=>{
  if(!userId||saveRunning.current)return;saveRunning.current=true;setSaving(true);setError('');
  try{while(pending.current){const version=revision.current, value=desired.current;await api({action:'settings',userId,...value});if(version===revision.current){pending.current=false;if(alive.current){setUnsaved(false);setState(s=>({...s,...value}));setMessage('Pengaturan tersimpan otomatis.')}}}}
  catch(e){if(alive.current)setError('Pengaturan belum tersimpan. '+(e as Error).message)}
  finally{saveRunning.current=false;if(alive.current){setSaving(false);if(!pending.current){void load();window.dispatchEvent(new Event('finora-notifications-changed'))}}}
 };
 const flushRef=useRef(flushSettings);flushRef.current=flushSettings;
 useEffect(()=>{const retry=()=>{if(pending.current&&!saveRunning.current)void flushRef.current()};window.addEventListener('online',retry);return()=>window.removeEventListener('online',retry)},[]);
 const updateSettings=(patch:Partial<typeof desired.current>)=>{desired.current={...desired.current,...patch};revision.current++;pending.current=true;setUnsaved(true);setEnabled(desired.current.enabled);setPrefs(desired.current.preferences);void flushSettings()};
 const enableDevice=()=>perform(async()=>{if(!userId)return;const result=await pushDevice.enable(userId,state);setDevice(result);if(result.state!=='active')throw Error(result.message||'Perangkat belum terhubung.');setMessage('Notifikasi HP aktif. Koneksi akan dipulihkan otomatis.')});
 const toggleDetails=(value:boolean)=>perform(async()=>{const sub=await(await reg()).pushManager.getSubscription();if(!sub)throw new Error('Aktifkan notifikasi HP dulu.');await api({action:'device-details',userId,endpoint:sub.endpoint,showDetails:value,keys:sub.toJSON().keys});setDevice(d=>({...d,showDetails:value}));setMessage(value?'Detail transaksi di panel HP diaktifkan.':'Detail keuangan disembunyikan pada panel HP.')});
 const disableDevice=()=>perform(async()=>{if(!userId)return;setDevice(await pushDevice.disable(userId));setMessage('Push perangkat ini dinonaktifkan.')});
 const testDevice=()=>perform(async()=>{const sub=await(await reg()).pushManager.getSubscription();if(!sub)throw new Error('Aktifkan perangkat terlebih dahulu.');try{await api({action:'test',userId,endpoint:sub.endpoint})}catch(e){if((e as {code?:string}).code==='expired'&&userId){const result=await pushDevice.renew(userId,state);setDevice(result);if(result.state==='active'){setMessage('Koneksi push dipulihkan. Kirim tes kembali.');return}}throw e}setMessage('Layanan push menerima pesan tes. Periksa bar notifikasi HP.')});
 const localTest=()=>perform(async()=>{if(!support()||Notification.permission!=='granted')throw new Error('Izinkan notifikasi HP terlebih dahulu.');const r=await reg();await r.showNotification('Finora · Tes perangkat',{body:'Notifikasi lokal berhasil ditampilkan. Ini bukan tes pengiriman dari server.',icon:'/brand/logo-192.png',tag:'finora-local-test'});setMessage('Tes lokal berhasil. Untuk tes saat aplikasi ditutup, gunakan Kirim tes push.')});
 const deviceLabel:Record<DeviceStatus['state'],string>={checking:'Memeriksa perangkat…',active:'Perangkat ini terhubung',disabled:'Perangkat ini belum diaktifkan',paused:'Dijeda — notifikasi akun nonaktif',permission:'Izin HP belum diberikan',repairing:'Memulihkan koneksi…',unavailable:'Push tidak didukung browser',error:'Koneksi belum siap — tidak otomatis OFF'};
 const unread=state.items.filter(n=>!n.read_at).length;
 if(!userId)return <section className="card notification-empty"><span className="notification-big"><BellRing size={30}/></span><h2>Pusat Notifikasi</h2><p>Masuk ke akun Finora untuk mengatur pengingat keuangan.</p><button className="btn primary" onClick={onSettings}>Login akun Finora</button></section>;
 return <div className="notification-layout"><section className="card notification-hero"><div className="notification-hero-top"><span className="notification-big"><BellRing size={28}/></span><div><h2>Pusat Notifikasi</h2><p>{unread} belum dibaca · {state.devices} perangkat terdaftar</p></div></div><div className="notification-tabs"><button className={tab==='inbox'?'active':''} onClick={()=>setTab('inbox')}><Bell size={17}/> Kotak masuk</button><button className={tab==='settings'?'active':''} onClick={()=>setTab('settings')}><Settings2 size={17}/> Pengaturan</button></div></section>
 {error&&<div className="notification-alert warning" role="alert"><AlertCircle size={18}/>{error}</div>}{message&&<div className="notification-alert" role="status"><Check size={18}/>{message}</div>}
 {tab==='inbox'?<section className="card"><div className="card-head"><div><h3>Kotak masuk</h3><p>Pengingat keuangan kamu</p></div><button className="btn" disabled={busy} onClick={()=>perform(async()=>{await api({action:'sync'});setMessage('Kotak masuk diperbarui.')})}><RefreshCw size={17}/> Muat ulang</button></div>{!state.enabled&&<p className="note">Aktifkan pengingat melalui Pengaturan notifikasi.</p>}<div className="notification-inbox-actions"><button className="btn" disabled={busy||!unread} onClick={()=>perform(async()=>{await api({action:'read',all:true})})}><CheckCheck size={17}/> Tandai semua dibaca</button></div>{state.items.length===0?<div className="notification-empty"><span className="notification-big"><Bell size={27}/></span><h3>Belum ada notifikasi</h3><p className="note">Pengingat baru akan muncul setelah preferensi diaktifkan.</p></div>:state.items.map(n=>{const tone=toneFor(n.kind);const Icon=tone==='income'?ArrowDownLeft:tone==='expense'?ArrowUpRight:tone==='warning'?AlertTriangle:Bell;return <button className={'notification-row notification-tone-'+tone+' '+(!n.read_at?'unread':'')} key={n.event_key} disabled={busy} onClick={()=>perform(async()=>{await api({action:'read',key:n.event_key})})}><span className="notification-icon"><Icon size={19}/></span><span><strong className={tone==='neutral'?undefined:'notification-title-tone'}>{n.title}</strong><NotificationBody item={n}/><small className="notification-time">{n.created_at?new Date(n.created_at).toLocaleString('id-ID',{timeZone:'Asia/Jakarta'}):''}</small></span>{!n.read_at&&<i/>}</button>})}</section>:<><section className="card"><div className="card-head"><div><h3>Preferensi pengingat</h3><p>Transaksi baru langsung setelah tersimpan; pengingat rutin sekitar 08.00 WIB.</p></div><Clock size={20}/></div><label className="notification-toggle"><span><strong>Notifikasi akun</strong><small>Aktifkan pengingat menggunakan data Cloud yang tersimpan</small></span><input type="checkbox" checked={enabled} disabled={!loaded||busy} onChange={e=>updateSettings({enabled:e.target.checked})}/></label>{Object.entries(preferenceLabels).map(([key,label])=><label className="notification-toggle" key={key}><span>{label}</span><input type="checkbox" checked={prefs[key as PrefKey]} disabled={!loaded||busy} onChange={e=>updateSettings({preferences:{...desired.current.preferences,[key]:e.target.checked}})}/></label>)}<p className="note">Peringatan pengeluaran pada 80% dan 100% pemasukan bulan berjalan, serta batas anggaran per kategori. Transfer antar rekening bukan pemasukan atau pengeluaran.</p><p className="notification-save-status" role="status">{!loaded?'Memuat pengaturan…':saving?'Menyimpan otomatis…':unsaved?'Belum tersimpan':'Pengaturan tersimpan otomatis'}</p>{unsaved&&!saving&&<button className="btn primary" onClick={()=>void flushSettings()}><RefreshCw size={17}/> Coba simpan lagi</button>}</section>
 <section className="card"><div className="card-head"><div><h3>Notifikasi HP</h3><p>{deviceLabel[device.state]} · Izin HP: {permission==='granted'?'diizinkan':permission==='denied'?'ditolak':permission==='unsupported'?'tidak didukung':'belum diberikan'}</p></div><Smartphone size={22}/></div><p className="note">Android: gunakan browser yang mendukung push. iPhone: pasang Finora di Layar Utama melalui Safari, lalu buka aplikasinya dan aktifkan izin.</p>{device.message&&<p className="note" role="status">{device.message}</p>}<div className="notification-device-actions">{registered?<button className="btn primary" disabled={busy||saving||!loaded||!state.enabled} onClick={testDevice}><BellRing size={17}/> Kirim tes push</button>:<button className="btn primary" disabled={busy||saving||!loaded||!state.enabled} onClick={enableDevice}><Bell size={17}/> Aktifkan notifikasi HP</button>}{permission==='granted'&&<button className="btn notification-local-test" disabled={busy} onClick={localTest}><Smartphone size={17}/> Tes tampil di HP (lokal)</button>}{(registered||device.state==='error')&&<button className="btn notification-device-disable" disabled={busy} onClick={disableDevice}>Nonaktifkan perangkat</button>}</div>{registered&&<label className="notification-toggle"><span><strong>Tampilkan detail keuangan di HP</strong><small>Nama transaksi, nominal, rekening dan pengingat sesuai kotak masuk.</small></span><input type="checkbox" checked={showDetails} disabled={busy} onChange={e=>toggleDetails(e.target.checked)}/></label>}<p className="note"><ShieldCheck size={16}/> {showDetails?'Detail dikirim terenkripsi, tetapi dapat terbaca di layar terkunci. Gunakan hanya pada perangkat pribadi.':'Panel HP menampilkan pesan umum sampai kamu mengaktifkan detail pada perangkat ini.'}</p></section></>}
 </div>
}

