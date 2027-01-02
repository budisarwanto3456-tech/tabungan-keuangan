'use client';
import React,{useState,useEffect,useMemo,useRef} from 'react';
import UiDialog from './ui-dialog';
import HomeSummary,{homeGreeting,homeMonths} from './home-summary';
import EmptyState from './empty-state';
import dynamic from 'next/dynamic';
import {useMobile} from './use-mobile';
import {useFinoraTheme} from './theme-preference';
import {FeatureShortcut, type FeatureIconName} from './feature-icons';
import {summarizeMonth,pageOf} from '../lib/dashboard-summary';
import {csvCell,snapshotConfirmed,recoveryDraft,parseRecoveryDraft} from '../lib/release-data';
import {receiptExpense,type ResolvedReceipt} from '../lib/receipt';
import AuthScreen,{type AuthStage,type EmailChallenge} from './auth-screen';
import {MoneyLoader,SplashScreen} from './money-loader';

import {UserRound} from 'lucide-react';
import {balances, validateWorkspace,isFamilyMovement, canonical, mergeWorkspace, financialDay, transactionNotice, type ActionNotice} from '../lib/financial';

import {GoalArt,GoalPicker} from './goal-icons';
import {TransactionArt,AccountArt} from './transaction-art';
import {InstallApp} from './pwa';
import type {QuickDraft} from '../lib/quick-entry';
import {useNotificationBadge,disconnectNotificationDevice} from './notification-badge';
import {pushDevice} from './notification-device';
import {ScanLine} from 'lucide-react';
import {LayoutDashboard,ArrowDownLeft,ArrowUpRight,ArrowLeftRight,Wallet,Target,ChartPie,CalendarDays,Landmark,HandCoins,Settings,Menu,Plus,Search,Bell,ChevronDown,ChevronLeft,ChevronRight,Eye,EyeOff,Sparkles,TrendingUp,MoreHorizontal,ShoppingBag,Coffee,Car,Home,Briefcase,ShieldCheck,Calculator,Download,X,Check,Trash2,Pencil,ReceiptText,Mic,Sun,Moon,LogOut,Clock,AlertCircle,ChartNoAxesCombined,SlidersHorizontal,ArrowRight,Database,GitBranch,HeartPulse,Repeat,Info} from 'lucide-react';
const FeatureLoading=()=> <div className="card feature-loading"><MoneyLoader label="Memuat fitur…"/></div>;
const CashFlowChart=dynamic(()=>import('./cash-flow-chart'),{loading:FeatureLoading});
const InsightAnswer=dynamic(()=>import('./insight-answer'),{loading:FeatureLoading});
const NotificationCenter=dynamic(()=>import('./notification-center'),{loading:FeatureLoading});
const ReceiptScanner=dynamic(()=>import('./receipt-scanner'),{loading:FeatureLoading});
const VoiceEntry=dynamic(()=>import('./voice-entry'),{loading:FeatureLoading});
const AccountPage=dynamic(()=>import('./account-page'),{loading:FeatureLoading});
const WalletDeck=dynamic(()=>import('./wallet-deck'),{loading:FeatureLoading});
type Account={id:string;name:string;type:string;initial:number;color:string};
type Tx={id:string;name:string;detail?:string;type:'income'|'expense'|'transfer';amount:number;account:string;to?:string;category:string;date:string;time?:string;dateSource?:'receipt'|'scan';timeSource?:'receipt'|'scan'};
type Item={id:string;name:string;amount:number;target?:number;date?:string;category?:string};
type FamilyContext={id:string;name:string;owner:boolean};
type WorkspaceScope='personal'|'family';
// Only a mode preference (not financial records) is persisted, scoped to the signed-in account.
const modeKey=(userId:string)=>'finora-workspace-mode-v1:'+userId;
function savedFamily(userId:string):string|null{try{const v=localStorage.getItem(modeKey(userId));return v&&/^[0-9a-f-]{36}$/i.test(v)?v:null}catch{return null}}
function rememberMode(userId:string,familyId?:string){try{if(familyId)localStorage.setItem(modeKey(userId),familyId);else localStorage.removeItem(modeKey(userId))}catch{}}

type Data={accounts:Account[];tx:Tx[];goals:Item[];budgets:Item[];debts:Item[];assets:Item[];events:Item[];wish:Item[]};
const PENDING_NOTIFICATION='finora-notification-pending-v1';
function clearAppQuery(key:string){const url=new URL(window.location.href);url.searchParams.delete(key);history.replaceState(null,'','/app'+url.search+url.hash)}
function rememberNotification(){try{sessionStorage.setItem(PENDING_NOTIFICATION,'1')}catch{}}
function hasPendingNotification(){try{return sessionStorage.getItem(PENDING_NOTIFICATION)==='1'}catch{return false}}
function forgetNotification(){try{sessionStorage.removeItem(PENDING_NOTIFICATION)}catch{}}
const today=()=>financialDay(); const uid=()=>crypto.randomUUID();
const numberFormat=new Intl.NumberFormat('id-ID');
const shortDate=new Intl.DateTimeFormat('id-ID',{day:'numeric',month:'short'}),longDate=new Intl.DateTimeFormat('id-ID',{day:'numeric',month:'short',year:'numeric'});
const idr=(n:number)=>'Rp'+numberFormat.format(Math.round(n));
const categories=['Makanan & Minuman','Transportasi','Belanja','Tagihan','Kesehatan','Hiburan','Pendidikan','Lainnya'];
const monthCode=()=>today().slice(0,7);
const empty=():Data=>({accounts:[],tx:[],goals:[],budgets:[],debts:[],assets:[],events:[],wish:[]});
const nav=[['Overview','Ringkasan',LayoutDashboard],['Transaksi','Transaksi',ReceiptText],['Scan','Scan struk',ScanLine],['Rekening','Rekening',Wallet],['Anggaran','Anggaran',ChartPie],['Utang','Utang & piutang',HandCoins],['Aset','Aset & kekayaan',Landmark],['Kalender','Kalender',CalendarDays],['Laporan','Laporan',ChartNoAxesCombined],['Simulasi','Simulator',Calculator],['Insight','Smart insight',Sparkles],['Wishlist','Wishlist',ShoppingBag],['Tabungan','Tabungan',Target],['Akun','Akun',UserRound]] as const;
const quickPageIcons: Partial<Record<(typeof nav)[number][0], FeatureIconName>> = {
  Scan: 'scan', Rekening: 'wallet', Anggaran: 'budget', Utang: 'debt',
  Aset: 'assets', Kalender: 'calendar', Laporan: 'report', Simulasi: 'calculator',
  Insight: 'insight', Wishlist: 'wishlist', Tabungan: 'savings',
};
const quickTransactionIcons = [['Pemasukan','income'],['Pengeluaran','expense'],['Transfer','transfer']] as const;
const colors=['#a6f300','#d8ad56','#7b8fe1','#e58f79','#d5eea1','#a0a9b5','#64748b','#c2a3d3'];
function ActionFeedback({notice,onClose,money}:{notice:ActionNotice;onClose:()=>void;money:(amount:number)=>string}){
 const Icon=notice.kind==='error'?X:notice.kind==='deleted'?Trash2:notice.kind==='info'?Info:Check;
 return <div className="finora-release-notice-layer">
  <div className={'finora-release-notice tone-'+notice.kind} role={notice.kind==='error'?'alert':'status'} aria-live={notice.kind==='error'?'assertive':'polite'}>
   <button type="button" className="release-notice-close" aria-label="Tutup pemberitahuan" onClick={onClose}><X size={17}/></button>
   <span className="release-notice-icon" aria-hidden="true"><Icon size={27} strokeWidth={2.6}/></span>
   <div className="release-notice-copy"><strong>{notice.title}</strong>{notice.amount!==undefined&&<b>{money(notice.amount)}</b>}{notice.detail&&<p>{notice.detail}</p>}</div>
  </div>
 </div>;
}
const emptyModules={
 goals:{icon:'savings',title:'Belum ada target tabungan',description:'Tentukan impianmu dan sisihkan saldo untuk mencapainya.',label:'Buat target'},
 budgets:{icon:'budget',title:'Belum ada anggaran',description:'Atur batas pengeluaran per kategori agar lebih terarah.',label:'Buat anggaran'},
 debts:{icon:'debt',title:'Belum ada utang atau piutang',description:'Catat pinjaman dan tanggal jatuh temponya.',label:'Tambah catatan'},
 assets:{icon:'assets',title:'Belum ada aset',description:'Catat nilai aset yang kamu miliki untuk melihat kekayaan bersih.',label:'Tambah aset'},
 wish:{icon:'wishlist',title:'Wishlist masih kosong',description:'Simpan rencana pembelian dan pertimbangkan dana aman.',label:'Tambah wishlist'}
} as const;

function App(){
 const mobile=useMobile();
 const [txPage,setTxPage]=useState(0);
 const navFocus=useRef(false);const pageHeading=useRef<HTMLHeadingElement>(null);
 const [splashDone,setSplashDone]=useState(false);
 const [data,setData]=useState<Data>(empty),[ready,setReady]=useState(false),[page,setPage]=useState('Overview'),[hidden,setHidden]=useState(false),[dark,setDark]=useState(false),[menu,setMenu]=useState(false),[homeMonth,setHomeMonth]=useState(monthCode),[query,setQuery]=useState(''),[filter,setFilter]=useState('all'),[modal,setModal]=useState<string|null>(null),[edit,setEdit]=useState<any>(null),[form,setForm]=useState<any>({}),[err,setErr]=useState(''),[toast,setToast]=useState(''),[sim,setSim]=useState(0),[salary,setSalary]=useState(0),[alloc,setAlloc]=useState(25),[calOffset,setCalOffset]=useState(0);
 const day=today();
 // The home period affects dashboard summaries only; other financial tools retain the current month.
 const month=page==='Overview'?homeMonth:day.slice(0,7);
 const [cloudUser,setCloudUser]=useState<{id:string,email:string,displayName?:string|null}|null>(null),[cloudConfigured,setCloudConfigured]=useState(false),[cloudRev,setCloudRev]=useState(0),[cloudSaved,setCloudSaved]=useState(''),[cloudMsg,setCloudMsg]=useState(''),[cloudBusy,setCloudBusy]=useState(false),[email,setEmail]=useState(''),[password,setPassword]=useState(''),[register,setRegister]=useState(false);
 const [authStage,setAuthStage]=useState<AuthStage>('credentials'),[emailChallenge,setEmailChallenge]=useState<EmailChallenge|null>(null),[emailOtpReady,setEmailOtpReady]=useState(false);
 const [scope,setScope]=useState<WorkspaceScope>('personal'),[family,setFamily]=useState<FamilyContext|null>(null),[switching,setSwitching]=useState(false),[scopeBlocked,setScopeBlocked]=useState(false),[scopeMsg,setScopeMsg]=useState('');
 const scopeLock=useRef(false),scopeEpoch=useRef(0);const renderEpoch=scopeEpoch.current;
 const workspacePath=scope==='family'?'/api/family-workspace?familyId='+encodeURIComponent(family?.id||''):'/api/workspace';
 const recoveryId=cloudUser?(scope==='family'?cloudUser.id+':family:'+family?.id:cloudUser.id):undefined;
 const dataRef=useRef(data),saveLock=useRef(false),retryCount=useRef(0);dataRef.current=data;
 const recoveryContext=useRef({id:recoveryId,cloudSaved,cloudBusy});recoveryContext.current={id:recoveryId,cloudSaved,cloudBusy};
 const [feedback,setFeedback]=useState<ActionNotice|null>(null);
 const [recoveryMessage,setRecoveryMessage]=useState('');
 const recoveryInput=useRef<HTMLInputElement>(null);
 const [authChecked,setAuthChecked]=useState(false),[showLogin,setShowLogin]=useState(true),[onboard,setOnboard]=useState(false),[saveFailure,setSaveFailure]=useState('');
 const unreadNotifications=useNotificationBadge(cloudUser?.id,scope==='family'?family?.id:undefined);
 const [notificationBackPage,setNotificationBackPage]=useState<'Overview'|'Akun'>('Akun');
 const {theme}=useFinoraTheme();
 // The system launch matches the white motion; restore the chosen theme after startup.
 useEffect(()=>{document.querySelector('meta[name="theme-color"]')?.setAttribute('content',splashDone&&ready&&authChecked?(theme==='liquid-glass'?(dark&&!showLogin?'#121e24':'#e9f0ec'):(dark&&!showLogin?'#131315':'#fdfdfd')):'#fdfdfd')},[splashDone,ready,authChecked,showLogin,dark,theme]);
 useEffect(()=>{
  const params=new URLSearchParams(window.location.search);
  if(params.getAll('notifications').includes('1')){rememberNotification();setPage('Notifications');clearAppQuery('notifications')}
  else if(hasPendingNotification())setPage('Notifications');
  const handler=(event:MessageEvent)=>{if(event.data?.type==='finora-open-notifications'){rememberNotification();setNotificationBackPage('Akun');setPage('Notifications');window.scrollTo(0,0)}};
  navigator.serviceWorker?.addEventListener('message',handler);return()=>navigator.serviceWorker?.removeEventListener('message',handler)
 },[]);
 useEffect(()=>{if(cloudUser&&!showLogin&&authChecked)forgetNotification()},[cloudUser,showLogin,authChecked,page]);
 const [aiConfigured,setAiConfigured]=useState(false),[aiBusy,setAiBusy]=useState(false),[aiAnswer,setAiAnswer]=useState(''),[aiError,setAiError]=useState('');
 useEffect(()=>{if(page!=='Insight'||!cloudUser)return;let active=true;fetch('/api/ai',{cache:'no-store'}).then(r=>r.json()).then(j=>{if(active)setAiConfigured(!!j.configured)}).catch(()=>{if(active)setAiConfigured(false)});return()=>{active=false}},[page,cloudUser?.id]);
 const aiContext=useRef(0);
 useEffect(()=>{aiContext.current++;setAiAnswer('');setAiError('');setAiBusy(false)},[month,cloudUser?.id,data,scope,family?.id]);
 const serializedData=useMemo(()=>JSON.stringify(data),[data]);
 const dirty=!!cloudUser&&!showLogin&&!scopeBlocked&&serializedData!==cloudSaved;
 const syncContext=useRef({scope,familyId:family?.id,revision:cloudRev,saved:cloudSaved,busy:cloudBusy,modal,dirty,userId:cloudUser?.id});syncContext.current={scope,familyId:family?.id,revision:cloudRev,saved:cloudSaved,busy:cloudBusy,modal,dirty,userId:cloudUser?.id};
 useEffect(()=>{let active=true;const init=async()=>{try{const x=await cloudRequest('/api/auth');if(!active)return;setCloudConfigured(!!x.configured);setEmailOtpReady(!!x.emailOtpReady);if(x.user){setCloudUser(x.user);const result=new URLSearchParams(location.search).get('authResult');if(result&&result!=='signedin'){setPage('Akun');setCloudMsg(result==='linked'?'Akun berhasil dihubungkan.':result==='conflict'?'Akun provider sudah terhubung.':'Verifikasi tidak berhasil. Coba lagi.');clearAppQuery('authResult')}else if(result==='signedin'){clearAppQuery('authResult')}await restoreWorkspace(x.user.id,()=>active);if(!active)return;setShowLogin(false)}else{const result=new URLSearchParams(location.search).get('authResult');if(result){setCloudMsg(result==='existing-email'||result==='unlinked'?'Email sudah terdaftar. Masuk dengan metode sebelumnya, lalu hubungkan akun dari Pengaturan.':result==='email-required'?'Gunakan akun provider dengan email utama terverifikasi.':result==='registration-closed'?'Pendaftaran baru sedang ditutup.':result==='verify-email'?'Masuk sekali dengan email dan kata sandi untuk memverifikasi alamat email akunmu.':'Verifikasi tidak berhasil. Coba lagi dengan kata sandi.');clearAppQuery('authResult')}}}catch(e){if(active)setCloudMsg('Tidak dapat memuat akun. Periksa koneksi dan coba lagi.')}finally{if(active)setAuthChecked(true)}};setOnboard(localStorage.getItem('finora-onboarded-v1')!=='1');void init();return()=>{active=false}},[]);
 useEffect(()=>{if(!dirty)return;const warn=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue=''};window.addEventListener('beforeunload',warn);return()=>window.removeEventListener('beforeunload',warn)},[dirty]);
 const cloudRequest=async(path:string,method='GET',body?:unknown)=>{const r=await fetch(path,{method,cache:'no-store',signal:method==='GET'&&(path==='/api/auth'||path==='/api/workspace'||path.startsWith('/api/family-workspace'))&&typeof AbortSignal.timeout==='function'?AbortSignal.timeout(20000):undefined,headers:body?{'Content-Type':'application/json'}:undefined,body:body?JSON.stringify(body):undefined});const j=await r.json();if(!r.ok)throw Object.assign(new Error(j.error||'Koneksi gagal. Coba lagi.'),{status:r.status});return j};
 const applyCloud=(x:any)=>{retryCount.current=0;dataRef.current=x.data;setData(x.data);setCloudRev(x.revision);setCloudSaved(JSON.stringify(x.data));setSaveFailure('')};
 // Restore only after server authentication and re-check membership for the exact saved family.
 const restoreWorkspace=async(userId:string,isActive=()=>true)=>{
  const id=savedFamily(userId);
  if(id){
   try{
    const w=await cloudRequest('/api/family-workspace?familyId='+encodeURIComponent(id));
    if(!isActive())return;
    if(w.family?.id!==id)throw Object.assign(new Error('Akses keluarga berubah.'),{status:403});
    applyCloud(w);setScope('family');setFamily(w.family);setScopeBlocked(false);setScopeMsg('');return;
   }catch(e){
    if(!isActive())return;
    if((e as any).status===403){rememberMode(userId);setScopeMsg('Akses keluarga sudah berakhir. Kamu kembali ke mode pribadi.')}
    else setScopeMsg('Mode keluarga belum dapat dimuat. Kamu sementara berada di mode pribadi; pilih Keluarga di Akun untuk mencoba lagi.');
   }
  }else if(isActive())setScopeMsg('');
  const w=await cloudRequest('/api/workspace');if(!isActive())return;
  applyCloud(w);setScope('personal');setFamily(null);setScopeBlocked(false);
 };
 const cloudAction=async(action:string,extra:Record<string,unknown>={})=>{if(cloudBusy||scopeLock.current)return;setCloudBusy(true);setCloudMsg('');try{if(action==='logout'){if(dirty&&!confirm('Keluar tanpa menyimpan perubahan terakhir?'))return;const pushEndpoint=cloudUser?await disconnectNotificationDevice(cloudUser.id):undefined;await cloudRequest('/api/auth','POST',{action,pushEndpoint});forgetNotification();setFeedback(null);setRecoveryMessage('');scopeEpoch.current++;setScope('personal');setFamily(null);setScopeBlocked(false);setScopeMsg('');setCloudUser(null);setShowLogin(true);setData(empty());setCloudSaved('');setCloudRev(0);setSaveFailure('');setPage('Overview');setModal(null);setForm({});setEdit(null);setPassword('');setAuthStage('credentials');setEmailChallenge(null);setOnboard(false)}else{const j=await cloudRequest('/api/auth','POST',{action,email,password,...extra});setPassword('');if(j.challenge){setEmailChallenge(j.challenge);setAuthStage('otp');return}if(j.reset){setEmailChallenge(null);setRegister(false);setAuthStage('reset-done');return}if(!j.user)throw Error('Akun belum dapat dimuat.');setEmailChallenge(null);setAuthStage('credentials');setCloudUser(j.user);setCloudConfigured(true);await restoreWorkspace(j.user.id);setShowLogin(false);setPage(p=>p==='Notifications'?p:'Overview')}}catch(e){if(action==='logout'&&cloudUser)pushDevice.resume(cloudUser.id);setCloudMsg((e as Error).message)}finally{setCloudBusy(false)}};
 const revokeFamily=()=>{
  scopeEpoch.current++;if(cloudUser)rememberMode(cloudUser.id);setScopeBlocked(true);setScope('personal');setFamily(null);setScopeMsg('Akses keluarga sudah berakhir. Data keluarga tidak lagi tersedia.');
  const blank=empty();dataRef.current=blank;setData(blank);setCloudSaved(JSON.stringify(blank));setCloudRev(0);setModal(null);setEdit(null);setForm({});setFeedback(null);setRecoveryMessage('');
 };
 const switchScope=async(next:WorkspaceScope,force=false)=>{
  if(!cloudUser||scopeLock.current||saveLock.current||cloudBusy||(!force&&(dirty||modal||next===scope)))return;
  scopeLock.current=true;scopeEpoch.current++;setSwitching(true);setCloudBusy(true);setFeedback(null);setRecoveryMessage('');setToast('');setScopeMsg('');
  try{
   const result=await cloudRequest(next==='family'?'/api/family-workspace':'/api/workspace');
   if(next==='family'&&!result.family?.id)throw new Error('Ruang keluarga belum tersedia.');
   applyCloud(result);setScope(next);setFamily(next==='family'?result.family:null);rememberMode(cloudUser.id,next==='family'?result.family.id:undefined);setScopeBlocked(false);if(force)setScopeMsg('Akses keluarga berakhir. Kamu kembali ke keuangan pribadi.');
   setModal(null);setEdit(null);setForm({});setQuery('');setFilter('all');setTxPage(0);setMenu(false);setPage('Overview');window.scrollTo(0,0);
  }catch(e){
   if(next==='family'&&(e as any).status===403){setPage('Akun');setScopeMsg('Buat keluarga atau masukkan kode undangan di Pengaturan Keluarga.')}
   else setScopeMsg((e as Error).message);
  }finally{scopeLock.current=false;setCloudBusy(false);setSwitching(false)}
 };
 // If membership is revoked, erase the local shared snapshot before fetching personal data.
 const fallbackAttempted=useRef(false);useEffect(()=>{if(!scopeBlocked){fallbackAttempted.current=false;return}if(!fallbackAttempted.current&&!cloudBusy&&!switching){fallbackAttempted.current=true;void switchScope('personal',true)}},[scopeBlocked,cloudBusy,switching]);
 const membershipChanged=(next:FamilyContext|null)=>{if(scope==='family'&&(!next||next.id!==family?.id))revokeFamily()};
 const loadCloud=async()=>{if(cloudBusy||scopeLock.current||!cloudUser)return;if(dirty&&!confirm('Muat ulang dan buang perubahan yang belum disimpan?'))return;setCloudBusy(true);setCloudMsg('');try{applyCloud(await cloudRequest(workspacePath));setShowLogin(false);setToast('Data terbaru dimuat')}catch(e){if(scope==='family'&&(e as any).status===403)revokeFamily();else setCloudMsg((e as Error).message)}finally{setCloudBusy(false)}};
 // Family mode receives the same authoritative data on every member's device.
 // Never overwrite an unsaved draft or let a stale fetch cross a mode/account boundary.
 useEffect(()=>{
  if(scope!=='family'||!family?.id||!cloudUser?.id)return;
  let active=true,running=false;
  const refresh=async()=>{
   if(!active||running||document.visibilityState==='hidden'||scopeLock.current||saveLock.current||syncContext.current.busy)return;
   running=true;const captured=syncContext.current,epoch=scopeEpoch.current;
   try{
    const latest=await cloudRequest('/api/family-workspace?familyId='+encodeURIComponent(family.id));
    const now=syncContext.current;
    if(!active||scopeEpoch.current!==epoch||scopeLock.current||saveLock.current||now.busy||now.scope!=='family'||now.familyId!==family.id||now.userId!==captured.userId)return;
    if(latest.family?.id!==family.id){revokeFamily();return}
    if(!now.dirty&&!now.modal&&now.revision===captured.revision&&JSON.stringify(dataRef.current)===now.saved&&latest.revision>now.revision){applyCloud(latest);window.dispatchEvent(new Event('finora-notifications-changed'))}
   }catch(e){if(active&&scopeEpoch.current===epoch&&!scopeLock.current&&!saveLock.current&&(e as any).status===403)revokeFamily()}
   finally{running=false}
  };
  const fn=()=>void refresh();const timer=setInterval(fn,5000);
  window.addEventListener('focus',fn);window.addEventListener('online',fn);document.addEventListener('visibilitychange',fn);
  return()=>{active=false;clearInterval(timer);window.removeEventListener('focus',fn);window.removeEventListener('online',fn);document.removeEventListener('visibilitychange',fn)};
 },[scope,family?.id,cloudUser?.id]);
 useEffect(()=>{if(navFocus.current){navFocus.current=false;pageHeading.current?.focus({preventScroll:true})}},[page]);
 const finishOnboard=()=>{localStorage.setItem('finora-onboarded-v1','1');setOnboard(false)};
 const showConfirmedFeedback=(base:Data,saved:Data,allSaved:boolean)=>{
  const notice=transactionNotice(base.tx,saved.tx);
  // A transaction in this snapshot can be confirmed even if a newer edit is pending.
  if(notice||allSaved){setToast('');setFeedback(notice??{kind:'success',title:'Perubahan tersimpan',detail:'Data sudah dikonfirmasi server.'})}
 };
 const saveCloud=async()=>{
  if(!dirty||cloudBusy||scopeLock.current||scopeBlocked||saveLock.current||!cloudUser||showLogin)return;
  saveLock.current=true;setCloudBusy(true);setSaveFailure('');
  const snapshot=JSON.stringify(dataRef.current),base=JSON.parse(cloudSaved) as Data,sent=JSON.parse(snapshot) as Data;
  try{
   const x=await cloudRequest(workspacePath,'PUT',{data:sent,revision:cloudRev});
   if(!Number.isSafeInteger(x.revision)||x.revision<=cloudRev)throw Error('Konfirmasi penyimpanan belum valid. Coba lagi.');
   retryCount.current=0;setCloudRev(x.revision);setCloudSaved(snapshot);
   showConfirmedFeedback(base,sent,snapshotConfirmed(snapshot,dataRef.current));
   if(scope==='family'||x.notificationCount>0)window.dispatchEvent(new Event('finora-notifications-changed'));
  }catch(e){
   const status=(e as any).status;
   if(scope==='family'&&status===403){revokeFamily()}else if(status===409){
    try{
     const latest=await cloudRequest(workspacePath);
     const local=dataRef.current;
     // If a response was lost after the server committed, recognize identical records
     // and rebase any edits made in the meantime rather than duplicating them.
     const mergeBase=canonical(sent)===canonical(latest.data)?sent:base;
     const merged=mergeWorkspace(mergeBase,local,latest.data as Data);
     if(!merged)throw new Error('Konflik pada catatan yang sama. Unduh salinan perubahan lokal sebelum memuat ulang.');
     retryCount.current=0;
     setCloudRev(latest.revision);setCloudSaved(JSON.stringify(latest.data));dataRef.current=merged;setData(merged);
     if(canonical(merged)===canonical(latest.data)){setCloudSaved(JSON.stringify(merged));showConfirmedFeedback(base,local,true)}
     else setToast('Perubahan digabungkan, menunggu penyimpanan server');
    }catch(conflict){if(scope==='family'&&(conflict as any).status===403){revokeFamily();return}const message=(conflict as Error).message;setSaveFailure(message);setFeedback({kind:'error',title:'Perubahan belum tersimpan',detail:message})}
   }else if((!status||status>=500)&&retryCount.current<3){
    retryCount.current++;setSaveFailure('Koneksi terputus. Perubahan masih ada; mencoba kembali.');
   }else{const message=(e as Error).message;setSaveFailure(message);setFeedback({kind:'error',title:'Perubahan belum tersimpan',detail:message})}
  }finally{saveLock.current=false;setCloudBusy(false)}
 };
 useEffect(()=>{
  if(!dirty||cloudBusy||showLogin)return;
  if(saveFailure&&!(saveFailure.startsWith('Koneksi terputus.')&&retryCount.current<=3))return;
  const timer=setTimeout(()=>void saveCloud(),saveFailure?1000*2**retryCount.current:180);
  return()=>clearTimeout(timer);
 },[dirty,data,cloudBusy,saveFailure,showLogin,cloudRev,scope,scopeBlocked]);
 useEffect(()=>{try{localStorage.removeItem('finora-demo');localStorage.removeItem('finora-mode');sessionStorage.removeItem('finora-guest');setDark(localStorage.getItem('finora-dark')==='true');setHidden(localStorage.getItem('finora-hidden')==='true')}catch{}setReady(true)},[]);
 useEffect(()=>{if(ready){localStorage.setItem('finora-dark',String(dark));localStorage.setItem('finora-hidden',String(hidden))}},[ready,dark,hidden]);
 useEffect(()=>{if(toast){const t=setTimeout(()=>setToast(''),2500);return()=>clearTimeout(t)}},[toast]);
 useEffect(()=>{if(feedback&&!modal){const t=setTimeout(()=>setFeedback(null),4500);return()=>clearTimeout(t)}},[feedback,modal]);
 const money=(n:number)=>hidden?'Rp ••••••':idr(n);
 const periods=useMemo(()=>homeMonths(day.slice(0,7),data.tx.filter(t=>t.date<=day).map(t=>t.date)),[data.tx,day]);
 const accountBalances=useMemo(()=>balances(data,day),[data,day]);
 const balance=(a:Account)=>accountBalances.get(a.id)??a.initial;
 const postedTx=useMemo(()=>data.tx.filter(t=>t.date<=day),[data.tx,day]);
 const {income,expense,amounts}=useMemo(()=>summarizeMonth(postedTx,month,day),[postedTx,month,day]);
 const {total,saved,debt,receivable,assets,upcoming}=useMemo(()=>({
  total:data.accounts.reduce((s,a)=>s+(accountBalances.get(a.id)??a.initial),0),
  saved:data.goals.reduce((s,g)=>s+g.amount,0),
  debt:data.debts.filter(d=>d.category==='Utang').reduce((s,d)=>s+d.amount,0),
  receivable:data.debts.filter(d=>d.category==='Piutang').reduce((s,d)=>s+d.amount,0),
  assets:data.assets.reduce((s,a)=>s+a.amount,0),
  upcoming:data.events.filter(e=>e.date&&e.date>=day).reduce((s,e)=>s+e.amount,0)
 }),[data,accountBalances,day]);
 const safe=Math.max(0,total-saved-debt-upcoming),net=total+assets+receivable-debt;
 const allocationGap=Math.max(0,saved-Math.max(0,total));
 const breakdown=useMemo(()=>categories.map((name,i)=>({name,amount:amounts.get(name)||0,color:colors[i]})).filter(x=>x.amount>0).sort((a,b)=>b.amount-a.amount),[amounts]);
 const spent=(name:string)=>amounts.get(name)||0;
 const sortTx=useMemo(()=>[...data.tx].sort((a,b)=>{const left=a.date+(a.time||''),right=b.date+(b.time||'');return left<right?1:left>right?-1:0}),[data.tx]);
 const accountNames=useMemo(()=>new Map(data.accounts.map(a=>[a.id,a.name])),[data.accounts]);
 const accountById=useMemo(()=>new Map(data.accounts.map(a=>[a.id,a])),[data.accounts]);
 const filteredTx=useMemo(()=>{if(page!=='Transaksi')return [];const q=query.toLowerCase();return sortTx.filter(t=>(filter==='all'||filter===t.type)&&(t.name+' '+(t.detail||'')+' '+t.category).toLowerCase().includes(q))},[page,sortTx,filter,query]);
 const txWindow=useMemo(()=>pageOf(filteredTx,txPage),[filteredTx,txPage]);
 const navigate=(p:string)=>{if(p==='Notifications'&&p!==page)setNotificationBackPage(page==='Overview'?'Overview':'Akun');if(p!==page)navFocus.current=true;setPage(p);setMenu(false);setQuery('');setFilter('all');setTxPage(0);window.scrollTo({top:0,behavior:'instant'})};
 const open=(kind:string,item?:any,extra?:any)=>{if(scopeEpoch.current!==renderEpoch||scopeLock.current||scopeBlocked)return;if(kind==='tx'&&isFamilyMovement(item?.id)){setToast('Transaksi keluarga dikelola melalui Tabungan keluarga.');return;}if(kind==='tx'&&!data.accounts.length){navigate('Rekening');setToast('Tambahkan rekening untuk mulai mencatat transaksi.');return;}setModal(kind);setEdit(item||null);setErr('');setForm(item?{...item}:{name:'',amount:'',initial:'',type:kind==='tx'?'expense':'Bank',account:data.accounts[0]?.id||'',to:data.accounts[1]?.id||'',category:kind==='debts'?'Utang':kind==='tx'?categories[0]:kind==='events'?'Tagihan':kind==='goals'?'emergency':'',date:today(),target:'',...extra})};
 const change=(k:string,v:any)=>setForm((f:any)=>({...f,[k]:v}));
 const save=()=>{
  if(!modal||scopeEpoch.current!==renderEpoch||scopeLock.current||scopeBlocked)return;
  const k=modal as keyof Data;
  const obj:any={...form,name:typeof form.name==='string'?form.name.trim():'',id:edit?.id||uid(),amount:Number(form.amount),initial:Number(form.initial)||0,target:Number(form.target)||0,color:form.color||colors[data.accounts.length%colors.length]};
  // A new account's existing money is held in its opening balance exactly once.
  // Real new income is recorded separately; existing transaction history stays intact.
  if(k==='accounts'){
   obj.initial=Number(form.initial);delete obj.amount;delete obj.fundingMode;delete obj.fundingDate;
   if(!edit){delete obj.target;delete obj.account;delete obj.to;delete obj.category;delete obj.date;}
  }
  if(k==='tx'&&obj.type!=='transfer')delete obj.to;
  if(k==='tx'&&obj.type==='transfer')obj.category='Transfer';
  const current=dataRef.current;
  const next:Data={...current,[k]:edit?(current[k] as any[]).map(x=>x.id===edit.id?obj:x):[...current[k],obj]};
  if(edit&&!(current[k] as any[]).some(x=>x.id===edit.id)){setErr('Catatan telah berubah. Buka kembali formulir.');return}
  const error=validateWorkspace(next,current);
  if(error){setErr(error);setFeedback({kind:'error',title:'Perubahan belum dicatat',detail:error});return}
  dataRef.current=next;setData(next);setModal(null);setFeedback(null);
 };
 const remove=(k:keyof Data,id:string)=>{
  if(scopeEpoch.current!==renderEpoch||scopeLock.current||scopeBlocked)return;
  if(!confirm('Hapus data ini?'))return;
  const current=dataRef.current;
  const next={...current,[k]:current[k].filter(x=>x.id!==id)};
  const error=validateWorkspace(next,current);
  if(error){setFeedback({kind:'error',title:'Data tidak dapat dihapus',detail:error});if(modal)setErr(error);return}
  dataRef.current=next;setData(next);setModal(null);setFeedback(null);
 };
 const exportDraft=()=>{
  const url=URL.createObjectURL(new Blob([JSON.stringify(recoveryDraft(recoveryId!,JSON.parse(cloudSaved),dataRef.current))],{type:'application/json'}));
  const a=document.createElement('a');a.href=url;a.download='finora-perubahan-'+scope+'-'+today()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
 };
 const restoreDraft=async(file:File)=>{
  setRecoveryMessage('');
  if(!cloudUser||dirty||cloudBusy){setRecoveryMessage('Simpan perubahan saat ini terlebih dahulu.');return}
  if(file.size>8_400_000){setRecoveryMessage('File pemulihan terlalu besar.');return}
  try{
   const raw=await file.text();
   if(recoveryContext.current.id!==recoveryId||recoveryContext.current.cloudBusy||recoveryContext.current.cloudSaved!==cloudSaved||saveLock.current)return;
   const restored=parseRecoveryDraft(raw,recoveryId!);
   if(!restored)throw Error('File pemulihan tidak valid atau bukan milik akun ini.');
   const base=restored.base as Data,local=restored.local as Data;
   if(validateWorkspace(base,base)||validateWorkspace(local,base))throw Error('Isi file pemulihan tidak valid.');
   const remote=dataRef.current;
   if(JSON.stringify(remote)!==cloudSaved)throw Error('Data berubah saat membaca file. Coba kembali.');
   const merged=mergeWorkspace(base,local,remote);
   if(!merged)throw Error('Ada konflik dengan data terbaru. File tidak diterapkan.');
   if(canonical(merged)===canonical(remote)){setRecoveryMessage('Semua perubahan dalam file sudah tersimpan.');return}
   if(!confirm('Gabungkan perubahan dari file pemulihan ini dengan data saat ini?'))return;
   dataRef.current=merged;setData(merged);setSaveFailure('');setFeedback(null);setRecoveryMessage('Perubahan dipulihkan sebagai draft, menunggu penyimpanan server.');
  }catch(e){if(recoveryContext.current.id===recoveryId)setRecoveryMessage((e as Error).message)}
 };
 const exportCsv=()=>{const csv=['Tanggal,Nama,Jenis,Kategori,Nominal,Rekening,Tujuan,Rincian',...sortTx.map(t=>[t.date,t.name,t.type,t.category,t.amount,accountNames.get(t.account)||'',accountNames.get(t.to||'')||'',t.detail||''].map(csvCell).join(','))].join('\n');const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv'}));a.download='finora-transaksi-'+scope+'.csv';a.click();URL.revokeObjectURL(a.href)};
 const actions=(k:keyof Data,x:any)=>k==='tx'&&isFamilyMovement(x.id)?<small>Tabungan keluarga</small>:<div className="actions"><button type="button" aria-label={'Edit '+x.name} title={'Edit '+x.name} onClick={()=>open(k,x)}><Pencil size={15}/></button><button type="button" aria-label={'Hapus '+x.name} title={'Hapus '+x.name} onClick={()=>remove(k,x.id)}><Trash2 size={15}/></button></div>;
 const cardHead=(title:string,sub?:string,right?:React.ReactNode)=><div className="card-head"><div><h3>{title}</h3>{sub&&<p>{sub}</p>}</div>{right}</div>;
 const txList=(list:Tx[],full=false)=>!list.length?<EmptyState icon={full&&(query||filter!=='all')?'search':'scan'} title={full&&(query||filter!=='all')?'Tidak ada hasil':'Belum ada transaksi'} description={full&&(query||filter!=='all')?'Coba kata kunci atau jenis transaksi lain.':'Catat pemasukan atau pengeluaran pertamamu.'} compact={!full} action={full&&(query||filter!=='all')?{label:'Reset filter',run:()=>{setQuery('');setFilter('all');setTxPage(0)}}:{label:'Catat transaksi',run:()=>navigate('Scan')}}/>:!mobile?<div className="table-wrap desktop-tx"><table><thead><tr><th>Transaksi</th><th>Kategori</th><th>Rekening</th><th>Tanggal</th><th className="amount">Nominal</th>{full&&<th/>}</tr></thead><tbody>{list.length===0&&<tr><td colSpan={6} className="empty">Belum ada transaksi.</td></tr>}{list.map(t=>{return <tr key={t.id}><td><div className="tx-name"><TransactionArt type={t.type} category={t.category} name={t.name} account={accountById.get(t.account)}/><div><strong>{t.name}</strong>{t.detail&&<small style={{display:'block',whiteSpace:'normal',overflowWrap:'anywhere'}}>{t.detail}</small>}<small>{t.type==='income'?'Pemasukan':t.type==='expense'?'Pengeluaran':'Transfer'}{t.date>day?' · Belum dihitung dalam saldo':''}</small></div></div></td><td>{t.category||'Transfer'}</td><td>{accountNames.get(t.account)||'—'}{t.type==='transfer'?' → '+(accountNames.get(t.to||'')||'—'):''}</td><td>{shortDate.format(new Date(t.date+'T12:00:00'))}{t.time&&<small style={{display:'block'}}>{t.time}{t.timeSource==='scan'?' · scan':''}</small>}</td><td className={'amount flow-amount flow-'+t.type}>{t.type==='income'?'+':t.type==='expense'?'-':''}{money(t.amount)}</td>{full&&<td>{actions('tx',t)}</td>}</tr>})}</tbody></table></div>:<div className="mobile-tx">{!list.length&&<p className="empty">Belum ada transaksi.</p>}{list.map(t=><button key={t.id} className="tx-mobile-row" onClick={()=>open('tx',t)}><span className="finora-tx-mobile-name"><TransactionArt type={t.type} category={t.category} name={t.name} account={accountById.get(t.account)}/><span className="finora-tx-mobile-copy"><strong>{t.name}</strong>{t.detail&&<small style={{display:'block',whiteSpace:'normal',overflowWrap:'anywhere'}}>{t.detail}</small>}<small>{longDate.format(new Date(t.date+'T12:00:00'))}{t.date>day?' · Terjadwal':''}{t.time?' · '+t.time+(t.timeSource==='scan'?' (scan)':''):''}</small></span></span><b className={'flow-amount flow-'+t.type}>{t.type==='income'?'+':t.type==='expense'?'-':''}{money(t.amount)}</b></button>)}</div>;
 const goalRows=()=>data.goals.length?data.goals.map(g=><div className="goal" key={g.id}><div className="goal-top"><span className="goal-icon"><GoalArt value={g.category}/></span><div><strong>{g.name}</strong><small>{money(g.amount)} / {money(g.target||0)}</small></div><b>{Math.round(g.amount/(g.target||1)*100)}%</b></div><div className="progress"><div style={{width:Math.min(100,g.amount/(g.target||1)*100)+'%'}}/></div></div>):<div className="empty">Belum ada target tabungan.</div>;
 const monthLabel=new Date(month+'-01T12:00:00').toLocaleDateString('id-ID',{month:'long',year:'numeric'});
 let acc=0;const donut=breakdown.map(x=>{const st=acc;acc+=x.amount/(expense||1)*100;return x.color+' '+st+'% '+acc+'%'}).join(',');
 const score=Math.round(Math.min(100,Math.max(0,(income?Math.max(0,(income-expense)/income)*40:0)+(total?Math.min(1,saved/Math.max(1,total))*35:0)+Math.max(0,1-debt/Math.max(1,total))*25)));
 const runInsight=async()=>{if(aiBusy||!cloudUser||!aiConfigured)return;const requestContext=aiContext.current;setAiBusy(true);setAiAnswer('');setAiError('');try{const ratio=(a:number,b:number)=>Math.max(-1000,Math.min(1000,Math.round(a/b*100)));const res=await cloudRequest('/api/ai','POST',{action:'insight',consent:true,spendingRatio:income>0?ratio(expense,income):null,savingRatio:total>0?ratio(saved,total):null,score,topCategory:breakdown[0]?.name||null,overBudget:breakdown.filter(x=>data.budgets.some(b=>b.name===x.name&&x.amount>b.amount)).map(x=>x.name)});if(requestContext===aiContext.current)setAiAnswer(res.answer)}catch(e){if(requestContext===aiContext.current)setAiError((e as Error).message)}finally{if(requestContext===aiContext.current)setAiBusy(false)}};
 const recordReceipt=(draft:ResolvedReceipt,account:string,to?:string):string|null=>{
  if(scopeEpoch.current!==renderEpoch||scopeLock.current||scopeBlocked)return 'Mode keuangan berubah. Pindai kembali di mode aktif.';
  const current=dataRef.current;
  const result=receiptExpense(draft,account,uid(),current.tx,to);
  if('error' in result){const message=result.error??'Struk belum valid.';setFeedback({kind:'error',title:'Transaksi belum dicatat',detail:message});return message;}
  const next={...current,tx:[...current.tx,result.transaction]};
  const error=validateWorkspace(next,current);
  if(error){setFeedback({kind:'error',title:'Transaksi belum dicatat',detail:error});return error;}
  dataRef.current=next;setData(next);setFeedback(null);
  navigate('Transaksi');return null;
 };
 
 const recordVoice=(drafts:QuickDraft[],account:string):string|null=>{
  if(scopeEpoch.current!==renderEpoch||scopeLock.current||scopeBlocked)return 'Mode keuangan berubah. Rekam kembali di mode aktif.';
  const current=dataRef.current;
  if(!drafts.length||drafts.length>20||!account||!current.accounts.some(a=>a.id===account)||drafts.some(d=>d.reviewOnly||!Number.isSafeInteger(d.amount)||d.amount<=0))return 'Periksa nominal dan rekening transaksi terlebih dahulu.';
  const date=today(),time=new Date().toLocaleTimeString('en-GB',{hour12:false});
  if(drafts.some(d=>current.tx.some(t=>t.type===d.type&&t.amount===d.amount&&t.account===account&&t.date===date&&t.name.trim().toLowerCase()===d.name.trim().toLowerCase())))return 'Ada transaksi serupa hari ini. Belum ada item baru yang dicatat. Periksa atau gunakan catat manual.';
  const transactions:Tx[]=drafts.map(d=>({id:uid(),name:d.name,amount:d.amount,type:d.type,category:d.category,account,date,time}));
  const next={...current,tx:[...current.tx,...transactions]};const error=validateWorkspace(next,current);
  if(error)return error;
  dataRef.current=next;setData(next);setFeedback(null);
  navigate('Transaksi');return null;
 };
 const insightText=breakdown.length?('Pengeluaran terbesar bulan ini adalah '+breakdown[0].name+' ('+money(breakdown[0].amount)+'). Cek anggaran untuk menjaga arus kas.'): 'Tambahkan transaksi untuk mendapatkan analisis pengeluaran.';

 const info=(label:string,val:number,tone?:'income'|'expense'|'transfer')=> <div className="mini-metric"><span>{label}</span><strong className={tone?'flow-amount flow-'+tone:undefined}>{money(val)}</strong></div>;
 const calendarDate=new Date();calendarDate.setMonth(calendarDate.getMonth()+calOffset,1);const cmonth=calendarDate.getFullYear()+'-'+String(calendarDate.getMonth()+1).padStart(2,'0');const calDays=new Date(calendarDate.getFullYear(),calendarDate.getMonth()+1,0).getDate();
 if(!splashDone||!ready||!authChecked)return <SplashScreen ready={ready&&authChecked} onDone={setSplashDone}/>;
 if(showLogin||!cloudUser)return <AuthScreen onboard={onboard} finish={finishOnboard} email={email} setEmail={setEmail} password={password} setPassword={setPassword} register={register} setRegister={setRegister} busy={cloudBusy} configured={cloudConfigured} message={cloudMsg} stage={authStage} challenge={emailChallenge} otpReady={emailOtpReady} onForgot={()=>{setCloudMsg('');setPassword('');setAuthStage('forgot')}} onBack={()=>{setCloudMsg('');setPassword('');setEmailChallenge(null);setAuthStage('credentials')}} onRecovery={()=>cloudAction('forgot')} onOtp={(code,newPassword,confirmPassword)=>cloudAction('confirm-otp',{challengeId:emailChallenge?.id,code,newPassword,confirmPassword})} onResend={()=>cloudAction('resend-otp',{challengeId:emailChallenge?.id})} submit={()=>cloudAction(register?'register':'login')} replay={()=>setOnboard(true)} retry={cloudUser?loadCloud:undefined}/>;
 if(switching||scopeBlocked)return <div className={'app '+(dark?'dark':'')}><main><div className="content"><section className="card feature-loading">{switching?<MoneyLoader label="Memuat ruang keuangan…"/>:<><p role="alert">{scopeMsg||'Memulihkan keuangan pribadi.'}</p><button className="btn primary" onClick={()=>switchScope('personal',true)}>Muat keuangan pribadi</button></>}</section></div></main></div>;
 return <div className={'app '+(dark?'dark':'')+(page==='Overview'?' home-page':'')}>
 <aside className={'sidebar '+(menu?'open':'')}><div className="brand"><img className="logo" src="/brand/logo-192.png" alt="Finora" width={43} height={43}/><div>finora<span className="brand-dot">.</span><small>PERSONAL FINANCE</small></div></div><div className="workspace"><span className="workspace-icon"><Wallet size={17}/></span><div><strong>{scope==='family'?family?.name:'Keuangan pribadi'}</strong><small>{scope==='family'?'Ruang keluarga':'Akun pribadi'}</small></div><ChevronDown size={15}/></div><nav className="nav-scroll" aria-label="Menu Finora">{nav.map(([key,label,I],i)=><React.Fragment key={key}>{['Overview','Anggaran','Simulasi','Akun'].includes(key)&&<div className="nav-label">{key==='Overview'?'UTAMA':key==='Anggaran'?'PERENCANAAN':key==='Simulasi'?'ALAT CERDAS':'PREFERENSI'}</div>}<button type="button" title={label} aria-current={page===key?'page':undefined} onClick={()=>navigate(key)} className={'nav '+(page===key?'active':'')}><I size={19}/><span>{label}</span>{page===key&&<span className="active-dot"/>}</button></React.Fragment>)}</nav><div className="sidebar-foot"><div className="privacy-card"><ShieldCheck size={20}/><div><strong>{scope==='family'?'Keuangan bersama':'Akun pribadi'}</strong><small>{scope==='family'?'Data keluarga tersinkronisasi':'Data tersimpan dengan akunmu'}</small></div></div><button className="profile" onClick={()=>navigate('Akun')}><img className="avatar" src="/brand/logo-192.png" alt="" width={35} height={35}/><div><strong>{cloudUser.displayName||'Akun saya'}</strong><small className="profile-email">{cloudUser.email}</small></div><MoreHorizontal size={20}/></button></div></aside>
 {menu&&<div className="overlay" onClick={()=>setMenu(false)}/>}
 <main><header className="topbar"><div className="breadcrumb"><button className="mobile-menu" aria-label="Beranda Finora" onClick={()=>navigate('Overview')}><img src="/brand/logo-192.png" alt="Finora" width={35} height={35}/></button><span>{scope==='family'?'Keuangan keluarga':'Keuangan pribadi'}</span><ChevronRight size={15}/><b>{(page==='Notifications'?'Notifikasi':page==='Scan'?'Scan struk':nav.find(n=>n[0]===page)?.[1])}</b></div></header>
 <div className="content"><div className={'page-heading release-heading'+(page==='Overview'?' home-editorial-heading':'')}><div className="page-title-group">{page==='Overview'?<img className="mobile-page-logo" src="/brand/logo-192.png" alt="" width={38} height={38}/>:<button className="mobile-back" aria-label={page==='Notifications'&&notificationBackPage==='Akun'?'Kembali ke akun':'Kembali ke beranda'} onClick={()=>navigate(page==='Notifications'?notificationBackPage:'Overview')}><ChevronLeft size={23}/></button>}<div>{page==='Overview'&&<span className="home-greeting">{homeGreeting()} <span aria-hidden="true">👋</span></span>}<h1 ref={pageHeading} tabIndex={-1}>{page==='Overview'?(scope==='family'?'Keuangan keluarga':'Keuangan saya'):(page==='Notifications'?'Notifikasi':page==='Scan'?'Scan struk':nav.find(n=>n[0]===page)?.[1])}</h1></div></div>{page==='Overview'&&<button type="button" className="home-notification-button" aria-label={unreadNotifications>0?`Buka pusat notifikasi, ${unreadNotifications} belum dibaca`:'Buka pusat notifikasi'} onClick={()=>navigate('Notifications')}><Bell size={22} strokeWidth={2} aria-hidden="true"/>{unreadNotifications>0&&<span className="home-notification-count" aria-hidden="true">{unreadNotifications>99?'99+':unreadNotifications}</span>}</button>}</div>
 {scopeMsg&&<p className="note" role="status">{scopeMsg}</p>}
 {allocationGap>0&&['Overview','Tabungan','Simulasi','Rekening'].includes(page)&&<div className="save-indicator save-error" role="status"><AlertCircle size={16}/><span>Alokasi tabungan melebihi saldo tersedia sebesar {money(allocationGap)}. Periksa kembali target tabungan.</span><button className="btn" onClick={()=>navigate('Tabungan')}>Lihat tabungan</button></div>}
 {dirty&&<div className={'save-indicator '+(saveFailure?'save-error':'')} role="status">{saveFailure?<><AlertCircle size={16}/><span>{saveFailure}</span><button className="btn" onClick={exportDraft}>Unduh salinan</button><button className="btn" onClick={()=>{retryCount.current=0;void saveCloud()}} disabled={cloudBusy}>Coba lagi</button></>:<><MoneyLoader small label="Menyimpan perubahan"/>Menunggu konfirmasi penyimpanan server…<button className="btn" onClick={exportDraft}>Unduh draft</button></>}</div>}
 {page==='Overview'&&<><HomeSummary total={total} income={income} expense={expense} saved={saved} accounts={data.accounts.length} goals={data.goals.length} hidden={hidden} money={money} month={month} months={periods.includes(month)?periods:[month,...periods].sort().reverse()} onMonth={setHomeMonth} onHidden={()=>setHidden(value=>!value)} onAccounts={()=>navigate('Rekening')} onSavings={()=>navigate('Tabungan')}/>
 <section className="card quick-menu"><div className="card-head"><div><h3>Fitur lainnya</h3></div></div><div className="quick-actions">
   {quickTransactionIcons.map(([label,type])=><FeatureShortcut desktopOnly key={type} icon={type} label={label} onSelect={()=>open('tx',undefined,{type,category:type==='income'?'Gaji':type==='transfer'?'Transfer':categories[0]})}/>)}
   {nav.map(([key,label])=>{const icon=quickPageIcons[key];return icon?<FeatureShortcut desktopOnly={key==='Scan'||key==='Rekening'} key={key} icon={icon} label={label} onSelect={()=>navigate(key)}/>:null})}
 </div></section><div className="dashboard-grid"><CashFlowChart key={month} transactions={postedTx} month={month} money={money} hidden={hidden}/>
 {!mobile&&<><section className="card spending">{cardHead('Pengeluaran','Berdasarkan kategori',<button type="button" className="dots" aria-label="Lihat laporan pengeluaran" onClick={()=>navigate('Laporan')}><MoreHorizontal size={20}/></button>)}<div className="donut" style={{background:donut?'conic-gradient('+donut+')':'#d5d6d9'}}><div><small>Total pengeluaran</small><strong>{money(expense)}</strong></div></div><div className="category-list">{breakdown.slice(0,4).map(x=><div key={x.name}><span><i style={{background:x.color}}/>{x.name}</span><b>{Math.round(x.amount/(expense||1)*100)}%</b></div>)}</div></section>
 <section className="card safe-card"><div className="safe-top"><span className="safe-icon"><ShieldCheck size={23}/></span><span className="safe-pill">SAFE TO SPEND</span></div><p>Uang aman dibelanjakan</p><h2>{money(safe)}</h2><small>Saldo dikurangi target yang sudah dialokasikan, utang, dan tagihan mendatang.</small><button onClick={()=>navigate('Simulasi')}>Simulasikan pengeluaran <ArrowRight size={16}/></button></section>
 <section className="card health-card">{cardHead('Kesehatan keuangan','Skor indikator Finora',<HeartPulse size={21}/>)}<div className="health-inner"><div className="score-ring" style={{background:'conic-gradient(#a6f300 '+score+'%, #a4a5aa55 0)'}}><div><b>{score}</b><small>/100</small></div></div><div><strong>{score>=70?'Sehat':score>=45?'Perlu perhatian':'Mulai perencanaan'}</strong><p>Indikator dari arus kas, tabungan, dan beban utang.</p></div></div><button className="text-link" onClick={()=>navigate('Insight')}>Lihat analisis <ArrowRight size={16}/></button></section>
 <section className="card goal-card">{cardHead('Target tabungan','Sisihkan untuk tujuanmu',<button type="button" className="dots" aria-label="Lihat target tabungan" onClick={()=>navigate('Tabungan')}><ArrowRight size={20}/></button>)}{goalRows()}</section>
 <section className="card recent">{cardHead('Transaksi terakhir','Aktivitas keuangan terkini',<button className="text-link" onClick={()=>navigate('Transaksi')}>Lihat semua <ArrowRight size={15}/></button>)}{txList(sortTx.slice(0,5))}</section><section className="card accounts-card">{cardHead('Rekening saya',data.accounts.length+' rekening',<button type="button" className="dots" aria-label="Tambah rekening" onClick={()=>open('accounts')}><Plus size={20}/></button>)}{data.accounts.map(a=><div className="account-row" key={a.id}><AccountArt account={a}/><div><strong>{a.name}</strong><small>{a.type}</small></div><b>{money(balance(a))}</b></div>)}<button className="text-link" onClick={()=>navigate('Rekening')}>Kelola rekening <ArrowRight size={16}/></button></section></>}</div></>}
 {page==='Notifications'&&<NotificationCenter key={cloudUser.id+':'+scope} userId={cloudUser.id} familyId={scope==='family'?family?.id:undefined} onSettings={()=>navigate('Akun')}/>}
 {page==='Scan'&&<div className="module-grid scan-page"><ReceiptScanner key={"scan-"+cloudUser.id+':'+scope+':'+family?.id} onRecord={recordReceipt} accounts={data.accounts.map(a=>({id:a.id,name:a.name,type:a.type}))} today={today()}/><VoiceEntry key={"voice-"+cloudUser.id+':'+scope+':'+family?.id} accounts={data.accounts} onRecord={recordVoice} onDraft={(d,account)=>open('tx',undefined,{name:d.name,amount:d.amount,type:d.type,category:d.category,account:account||data.accounts[0]?.id||''})}/><section className="card scan-manual-card">{cardHead('Catat manual')}<div className="manual-actions"><button className="btn primary" onClick={()=>open('tx',undefined,{type:'income',category:'Gaji'})}><ArrowDownLeft size={17}/> Pemasukan</button><button className="btn" onClick={()=>open('tx')}><ArrowUpRight size={17}/> Pengeluaran</button><button className="btn" onClick={()=>open('tx',undefined,{type:'transfer',category:'Transfer'})}><ArrowLeftRight size={17}/> Transfer</button></div></section></div>}
 {page==='Transaksi'&&<><section className="card tx-history"><div className="toolbar"><div className="input-search"><Search size={18}/><input id="tx-search" aria-label="Cari transaksi" placeholder="Cari nama, kategori..." value={query} onChange={e=>{setQuery(e.target.value);setTxPage(0)}}/></div><select aria-label="Filter jenis transaksi" value={filter} onChange={e=>{setFilter(e.target.value);setTxPage(0)}}><option value="all">Semua jenis</option><option value="income">Pemasukan</option><option value="expense">Pengeluaran</option><option value="transfer">Transfer</option></select><button className="btn" disabled={!data.tx.length} onClick={exportCsv}><Download size={17}/> CSV</button></div>{txList(txWindow.rows,true)}{txWindow.pages>1&&<nav className="tx-pagination" aria-label="Halaman transaksi"><button className="btn" disabled={txWindow.page===0} onClick={()=>{setTxPage(txWindow.page-1);window.scrollTo(0,0)}}><ChevronLeft size={18}/> Sebelumnya</button><span>{txWindow.start}–{txWindow.end} / {txWindow.total}</span><button className="btn" disabled={txWindow.page>=txWindow.pages-1} onClick={()=>{setTxPage(txWindow.page+1);window.scrollTo(0,0)}}>Berikutnya <ChevronRight size={18}/></button></nav>}</section></>}
 {page==='Rekening'&&<><div className="section-top account-balance-heading"><div><small>Total saldo semua rekening</small><h2 className="account-total-amount">{money(total)}</h2></div><button className="btn primary" onClick={()=>open('accounts')}><Plus size={18}/> Rekening baru</button></div><WalletDeck accounts={data.accounts} money={money} balance={balance} actions={a=>actions('accounts',a)} onAddMoney={a=>open('tx',undefined,{type:'income',account:a.id,category:'Lainnya',name:'Uang masuk'})}/>{!data.accounts.length&&<section className="card"><EmptyState icon="wallet" title="Belum ada rekening" description="Tambahkan bank, dompet digital, atau uang tunai untuk mulai mencatat." action={{label:"Tambah rekening",run:()=>open("accounts")}}/></section>}</>}
 {(page==='Tabungan'||page==='Anggaran'||page==='Utang'||page==='Aset'||page==='Wishlist')&&(()=>{const k=({Tabungan:'goals',Anggaran:'budgets',Utang:'debts',Aset:'assets',Wishlist:'wish'} as Record<string,keyof Data>)[page];const emptyCopy=emptyModules[k as keyof typeof emptyModules];const totalVal=page==='Tabungan'?saved:page==='Aset'?assets:page==='Utang'?debt: data[k].reduce((s:any,x:any)=>s+x.amount,0);return <><div className="section-top"><h2>{page==='Utang'?'Total utang':page==='Anggaran'?'Total anggaran':'Total'}: {money(totalVal)}</h2><button className="btn primary" onClick={()=>open(k)}><Plus size={18}/> Tambah</button></div>{page==='Utang'&&<div className="card mini-grid">{info('Utang',debt)}{info('Piutang',receivable)}</div>}{page==='Aset'&&<div className="card mini-grid">{info('Nilai aset',assets)}{info('Kekayaan bersih',net)}</div>}<div className="module-grid item-grid">{(data[k] as Item[]).map(x=>{const progress=k==='goals'?x.amount/(x.target||1)*100:k==='budgets'?spent(x.name)/x.amount*100:0;return <section className="card item-card" key={x.id}><div className="bank-header"><span className="goal-icon">{<GoalArt value={k==='goals'?x.category:k==='wish'?'gift':k==='assets'?'house':k==='debts'?'business':'retirement'}/>}</span>{actions(k,x)}</div><h3>{x.name}</h3><p>{k==='budgets'?'Batas bulanan':k==='goals'?'Target tabungan':x.category||''}</p><h2>{money(x.amount)}</h2>{k==='goals'||k==='budgets'?<><div className="progress"><div style={{width:Math.min(100,progress)+'%',background:progress>100?'#d56b57':undefined}}/></div><small>{k==='goals'?'Target '+money(x.target||0):'Terpakai '+money(spent(x.name))} · {Math.round(progress)}%</small></>:<small>{x.date||''}</small>}{k==='wish'&&<p>{x.amount<=safe?'Dalam batas estimasi dana aman':'Melebihi estimasi dana aman'} · Sisa setelah pembelian: {money(safe-x.amount)}</p>}</section>})}</div>{data[k].length===0&&<section className="card"><EmptyState icon={emptyCopy.icon} title={emptyCopy.title} description={emptyCopy.description} action={{label:emptyCopy.label,run:()=>open(k)}}/></section>}{k==='goals'&&<p className="note">Tabungan adalah alokasi virtual dari saldo, bukan transfer uang ke bank.</p>}</>})()}
 {page==='Kalender'&&<div className="calendar-layout"><section className="card">{cardHead(calendarDate.toLocaleDateString('id-ID',{month:'long',year:'numeric'}),'Jadwal pembayaran dan pemasukan',<div className="actions"><button type="button" aria-label="Bulan sebelumnya" onClick={()=>setCalOffset(calOffset-1)}><ChevronLeft/></button><button type="button" aria-label="Bulan berikutnya" onClick={()=>setCalOffset(calOffset+1)}><ChevronRight/></button></div>)}<div className="calendar">{['Min','Sen','Sel','Rab','Kam','Jum','Sab'].map(d=><b key={d}>{d}</b>)}{Array.from({length:calendarDate.getDay()},(_,i)=><span key={'pad'+i}/>)}{Array.from({length:calDays},(_,i)=>{const day=cmonth+'-'+String(i+1).padStart(2,'0');return <button type="button" aria-label={longDate.format(new Date(day+"T12:00:00"))} aria-current={day===today()?"date":undefined} className={day===today()?'current-day':''} key={day} onClick={()=>open('events',undefined,{date:day})}>{i+1}{data.events.some(e=>e.date===day)&&<i/>}</button>})}</div></section><section className="card">{cardHead('Jadwal','Tagihan dan langganan',<button className="btn" onClick={()=>open('events')}><Plus size={17}/> Tambah</button>)}{!data.events.some(x=>x.date?.startsWith(cmonth))&&<EmptyState compact icon="calendar" title="Belum ada jadwal" description="Tambahkan tagihan atau langganan pada bulan ini." action={{label:'Tambah jadwal',run:()=>open('events',undefined,{date:cmonth+'-01'})}}/>}{data.events.filter(x=>x.date?.startsWith(cmonth)).map(x=><div className="event" key={x.id}><CalendarDays size={20}/><div><strong>{x.name}</strong><small>{x.date} · {x.category}</small></div><b>{money(x.amount)}</b>{actions('events',x)}</div>)}</section></div>}
 {page==='Laporan'&&<><div className="mini-grid card">{info('Pemasukan',income,'income')}{info('Pengeluaran',expense,'expense')}{info('Arus kas bersih',income-expense,income-expense>=0?'income':'expense')}{info('Kekayaan bersih',net)}</div><div className="module-grid"><section className="card">{cardHead('Ringkasan kategori',monthLabel)}{!breakdown.length&&<EmptyState compact icon="report" title="Belum ada pengeluaran" description="Ringkasan kategori akan muncul setelah ada pengeluaran dalam periode ini."/>}{breakdown.map(x=><div className="report-row" key={x.name}><div><span>{x.name}</span><b>{money(x.amount)}</b></div><div className="progress"><div style={{width:x.amount/(expense||1)*100+'%',background:x.color}}/></div></div>)}</section><section className="card">{cardHead('Ekspor laporan','Unduh seluruh transaksi')}<button className="btn primary" disabled={!data.tx.length} onClick={exportCsv}><Download size={17}/> Ekspor CSV</button><p className="note">CSV dapat dibuka dengan Excel atau Google Sheets.</p></section></div></>}
 {page==='Simulasi'&&<div className="module-grid"><section className="card">{cardHead('What-if simulator','Uji dampak pembelian terhadap saldo aman')}<label>Rencana pengeluaran<input type="number" min="0" value={sim} onChange={e=>setSim(Math.max(0,Number(e.target.value)))}/></label><input type="range" min="0" max={Math.max(10000000,safe)} step="100000" value={sim} onChange={e=>setSim(Number(e.target.value))}/><div className="mini-grid">{info('Dana aman saat ini',safe)}{info('Sisa dana aman',safe-sim)}</div><p className={'note '+(safe-sim<0?'warning':'')}>{safe-sim>=0?'Pembelian berada dalam batas estimasi dana aman.':'Pembelian melebihi estimasi dana aman.'} Ini simulasi, tidak memindahkan uang.</p></section><section className="card">{cardHead('Pembagian gaji','Alokasi tabungan dari pemasukan')}<label>Gaji bulanan<input type="number" min="0" value={salary} onChange={e=>setSalary(Math.max(0,+e.target.value))}/></label><label>Persentase tabungan: {alloc}%<input type="range" min="0" max="100" value={alloc} onChange={e=>setAlloc(+e.target.value)}/></label><div className="mini-grid">{info('Alokasi tabungan',salary*alloc/100)}{info('Sisa kebutuhan',salary*(100-alloc)/100)}</div><p className="note">Alokasi bersifat simulasi virtual.</p></section><section className="card">{cardHead('Proyeksi saldo 30 hari','Estimasi sederhana dengan pola bulan ini')}{info('Estimasi saldo',total+income-expense-upcoming)}<p className="note">Mengasumsikan arus kas bulan ini berulang dan jadwal mendatang dibayar; bukan prediksi pasti.</p></section><section className="card">{cardHead('Dana bertahan','Estimasi tanpa pemasukan')}<h2>{expense>0?(Math.max(0,total-debt)/expense).toFixed(1)+' bulan':'Belum tersedia'}</h2><p className="note">Berdasarkan pengeluaran periode dan saldo setelah utang.</p></section></div>}
 {page==='Insight'&&<div className="module-grid"><section className="card"><div className="insight-icon"><Sparkles size={25}/></div>{cardHead('Analisis otomatis','Berbasis aturan dan transaksi tercatat')}<p>{insightText}</p><p>Rasio tabungan terhadap saldo: {total>0?Math.round(saved/total*100):0}%.</p><p>Skor indikator: {score}/100 (bukan penilaian profesional).</p><h3>Money leak detector</h3>{breakdown.filter(x=>data.budgets.some(b=>b.name===x.name&&x.amount>b.amount)).map(x=><p className="warning" key={x.name}>{x.name} melebihi anggaran.</p>)}<hr className="ai-divider"/><h3><Sparkles size={17}/> Analisis cerdas Finora</h3><p className="note">Hanya kategori umum, rasio dalam persen, dan skor dikirim saat tombol ditekan. Nama, foto struk, email, rekening dan nominal asli tidak dikirim. Maksimal 5 analisis/akun/hari.</p>{!cloudUser?<button className="btn" onClick={()=>{setOnboard(false);setShowLogin(true)}}>Login untuk menggunakan AI</button>:<button className="btn primary" disabled={!aiConfigured||aiBusy} onClick={runInsight}><Sparkles size={17}/>{aiBusy?'Menganalisis...':'Kirim ringkasan & analisis AI'}</button>}{!aiConfigured&&<p className="note">Analisis cerdas belum tersedia saat ini. Ringkasan otomatis tetap tersedia.</p>}{aiError&&<p className="warning" role="alert">{aiError}</p>}{aiAnswer&&<div className="ai-answer" role="status"><InsightAnswer text={aiAnswer}/><p className="note">Saran AI dapat keliru. Periksa kembali sebelum bertindak.</p></div>}</section></div>}
 {page==='Akun'&&<><AccountPage key={cloudUser.id+':'+scope} scope={scope} familyName={family?.name} onSwitchScope={switchScope} modeDisabled={cloudBusy||dirty||!!modal||switching} onMembershipChange={membershipChanged} email={cloudUser.email} displayName={cloudUser.displayName} onNameChange={displayName=>setCloudUser(u=>u?{...u,displayName}:u)} dark={dark} hidden={hidden} onDark={()=>setDark(!dark)} onHidden={()=>setHidden(!hidden)} unread={unreadNotifications} onNotifications={()=>navigate('Notifications')} onLogout={()=>cloudAction('logout')} onReload={loadCloud} onSave={saveCloud} onExport={()=>{const url=URL.createObjectURL(new Blob([JSON.stringify({version:1,scope,familyId:family?.id,exportedAt:new Date().toISOString(),data},null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='finora-data-'+scope+'-'+today()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}} busy={cloudBusy} dirty={dirty} saveFailure={saveFailure} message={cloudMsg}/><section className="card account-panel"><h3>Pemulihan perubahan lokal</h3><p className="note">Gunakan file pemulihan yang diunduh saat terjadi kegagalan simpan. File berisi catatan mode aktif; simpan di tempat aman.</p><button type="button" className="btn" disabled={dirty||cloudBusy} onClick={()=>recoveryInput.current?.click()}><Download size={16}/> Pilih file pemulihan</button><input ref={recoveryInput} hidden type="file" accept=".json,application/json" disabled={dirty||cloudBusy} onChange={e=>{const file=e.target.files?.[0];e.target.value='';if(file)void restoreDraft(file)}}/>{recoveryMessage&&<p role="status">{recoveryMessage}</p>}</section></> }
 </div></main>
 <nav className="bottom-nav" aria-label="Navigasi utama">{([['Overview','Beranda',Home],['Transaksi','Transaksi',ReceiptText],['Scan','Scan',ScanLine],['Rekening','Rekening',Wallet],['Akun','Akun',UserRound]] as const).map(([key,label,I])=><button key={key} className={(page===key||(key===notificationBackPage&&page==='Notifications')?'active ':'')+(key==='Scan'?'scan-tab':'')} aria-current={page===key||(key===notificationBackPage&&page==='Notifications')?'page':undefined} onClick={()=>navigate(key)}><span><I size={key==='Scan'?29:22}/></span><small>{label}</small></button>)}</nav>
 {modal&&<UiDialog titleId="workspace-dialog-title" onClose={()=>setModal(null)}><div className="card-head"><div><h2 id="workspace-dialog-title">{edit?'Edit':'Tambah'} {({tx:'transaksi',accounts:'rekening',goals:'target tabungan',budgets:'anggaran',debts:'utang / piutang',assets:'aset',events:'jadwal',wish:'wishlist'} as any)[modal]}</h2><p>Lengkapi detail di bawah ini.</p></div><button type="button" className="icon-btn" aria-label="Tutup dialog" onClick={()=>setModal(null)}><X/></button></div><form onSubmit={e=>{e.preventDefault();save()}}>{modal==='tx'&&<div className="segmented">{['expense','income','transfer'].map(t=><button type="button" key={t} aria-pressed={form.type===t} className={form.type===t?'selected':''} onClick={()=>{change('type',t);change('category',t==='income'?'Gaji':t==='transfer'?'Transfer':categories[0])}}>{t==='expense'?'Pengeluaran':t==='income'?'Pemasukan':'Transfer'}</button>)}</div>}
 {modal==='budgets'?<label>Kategori<select value={form.name} onChange={e=>change('name',e.target.value)}><option value="">Pilih kategori</option>{categories.map(c=><option key={c}>{c}</option>)}</select></label>:<label>Nama<input required placeholder="Contoh: Belanja bulanan" value={form.name} onChange={e=>change('name',e.target.value)}/></label>}
 {modal==='accounts'?<><label>Jenis rekening<select aria-label="Jenis rekening" value={form.type} onChange={e=>change('type',e.target.value)}><option>Bank</option><option>E-wallet</option><option>Cash</option></select></label>{edit?<><div className="mini-metric account-current-balance"><span>Saldo rekening saat ini</span><strong>{money(balance(edit))}</strong></div><details className="account-opening-correction"><summary>Koreksi saldo awal</summary><label>Saldo awal (Rp)<input type="number" min="0" step="1" value={form.initial} onChange={e=>change('initial',e.target.value)}/></label><p className="note">Ubah hanya jika saldo saat rekening pertama kali dicatat keliru. Riwayat transaksi tidak diubah.</p></details></>:<><label>Saldo rekening saat ini (Rp)<input type="number" min="0" step="1" placeholder="0" value={form.initial} onChange={e=>change('initial',e.target.value)}/></label><p className="note">Saldo ini langsung menambah total saldo. Jika uangnya berasal dari rekening Finora lain, isi Rp0 lalu gunakan Transfer agar tidak dihitung dua kali.</p></>}</>:<label>{modal==='goals'?'Dana terkumpul':'Nominal (Rp)'}<input required type="number" min={modal==='goals'?0:1} value={form.amount} onChange={e=>change('amount',e.target.value)}/></label>}
 {modal==='tx'&&<><label>Rincian pembelian<textarea maxLength={500} rows={2} placeholder="Contoh: Tortilla, air mineral" value={form.detail||''} onChange={e=>change('detail',e.target.value)}/></label><label>Rekening<select aria-label="Rekening" value={form.account} onChange={e=>change('account',e.target.value)}><option value="">Pilih rekening</option>{data.accounts.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select></label>{form.type==='transfer'?<label>Rekening tujuan<select aria-label="Rekening tujuan" value={form.to} onChange={e=>change('to',e.target.value)}><option value="">Pilih tujuan</option>{data.accounts.filter(a=>a.id!==form.account).map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select></label>:<label>Kategori<select value={form.category} onChange={e=>change('category',e.target.value)}>{(form.type==='income'?['Gaji','Bonus','Freelance','Usaha','Lainnya']:categories).map(c=><option key={c}>{c}</option>)}</select></label>}</>}
 {modal==='goals'&&<><label>Target total (Rp)<input required type="number" min="1" value={form.target} onChange={e=>change('target',e.target.value)}/></label><GoalPicker value={form.category} onChange={v=>change('category',v)}/></>}
 {modal==='debts'&&<label>Jenis<select value={form.category} onChange={e=>change('category',e.target.value)}><option>Utang</option><option>Piutang</option></select></label>}
 {modal==='assets'&&<label>Jenis aset<input value={form.category} onChange={e=>change('category',e.target.value)} placeholder="Investasi, properti, kendaraan"/></label>}
 {modal==='events'&&<label>Jenis<select value={form.category} onChange={e=>change('category',e.target.value)}><option>Tagihan</option><option>Langganan</option></select></label>}
 {['tx','debts','events','wish'].includes(modal)&&<label>Tanggal<input required type="date" max={modal==='tx'?day:undefined} value={form.date} onChange={e=>change('date',e.target.value)}/></label>}
 {err&&<p className="warning" role="alert">{err}</p>}<div className="modal-actions">{modal==='tx'&&edit&&<button type="button" className="btn delete-tx" onClick={()=>remove('tx',edit.id)}><Trash2 size={15}/> Hapus</button>}<button type="button" className="btn" onClick={()=>setModal(null)}>Batal</button><button type="submit" className="btn primary"><Check size={17}/> Simpan</button></div></form></UiDialog>}
 {toast&&<div className="toast" role="status"><Check size={20}/>{toast}</div>}
 {feedback&&!modal&&<ActionFeedback notice={feedback} money={money} onClose={()=>setFeedback(null)}/>}
 </div>
}
export default App;








