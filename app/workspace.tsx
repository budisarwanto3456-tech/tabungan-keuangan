'use client';
import React,{useState,useEffect,useMemo,useRef} from 'react';
import dynamic from 'next/dynamic';
import {useMobile} from './use-mobile';
import {useFinoraTheme} from './theme-preference';
import CashFlowChart from './cash-flow-chart';
import {FeatureShortcut, type FeatureIconName} from './feature-icons';
import {summarizeMonth,pageOf} from '../lib/dashboard-summary';
import {csvCell,snapshotConfirmed,recoveryDraft,parseRecoveryDraft} from '../lib/release-data';
import {receiptExpense,type ResolvedReceipt} from '../lib/receipt';
import AuthScreen,{type AuthStage,type EmailChallenge} from './auth-screen';
import {MoneyLoader,SplashScreen} from './money-loader';

import {UserRound} from 'lucide-react';
import {balances, validateWorkspace, canonical, mergeWorkspace, fundAccount, financialDay} from '../lib/financial';

import {GoalArt,GoalPicker} from './goal-icons';
import {TransactionArt,AccountArt} from './transaction-art';
import {InstallApp} from './pwa';
import type {QuickDraft} from '../lib/quick-entry';
import InsightAnswer from './insight-answer';
import NotificationCenter,{useNotificationBadge,disconnectNotificationDevice} from './notification-center';
import {pushDevice} from './notification-device';
import {ScanLine} from 'lucide-react';
import {LayoutDashboard,ArrowDownLeft,ArrowUpRight,ArrowLeftRight,Wallet,Target,ChartPie,CalendarDays,Landmark,HandCoins,Settings,Menu,Plus,Search,Bell,ChevronDown,ChevronLeft,ChevronRight,Eye,EyeOff,Sparkles,TrendingUp,MoreHorizontal,ShoppingBag,Coffee,Car,Home,Briefcase,ShieldCheck,Calculator,Download,X,Check,Trash2,Pencil,ReceiptText,Mic,Sun,Moon,LogOut,Clock,AlertCircle,ChartNoAxesCombined,SlidersHorizontal,ArrowRight,Database,GitBranch,HeartPulse,Repeat,Info} from 'lucide-react';
const FeatureLoading=()=> <div className="card feature-loading"><MoneyLoader label="Memuat fitur…"/></div>;
const ReceiptScanner=dynamic(()=>import('./receipt-scanner'),{loading:FeatureLoading});
const VoiceEntry=dynamic(()=>import('./voice-entry'),{loading:FeatureLoading});
const AccountPage=dynamic(()=>import('./account-page'),{loading:FeatureLoading});
const WalletDeck=dynamic(()=>import('./wallet-deck'),{loading:FeatureLoading});
type Account={id:string;name:string;type:string;initial:number;color:string};
type Tx={id:string;name:string;detail?:string;type:'income'|'expense'|'transfer';amount:number;account:string;to?:string;category:string;date:string;time?:string;dateSource?:'receipt'|'scan';timeSource?:'receipt'|'scan'};
type Item={id:string;name:string;amount:number;target?:number;date?:string;category?:string};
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
type ActionNotice={kind:'success'|'error'|'deleted'|'info';title:string;detail?:string;amount?:string};
function ActionFeedback({notice}:{notice:ActionNotice}){
 const color=notice.kind==='error'?'#e53d4d':notice.kind==='deleted'?'#e08a28':notice.kind==='info'?'#2979e6':'#00b92b';
 return <div className="finora-action-feedback" role={notice.kind==='error'?'alert':'status'} aria-live={notice.kind==='error'?'assertive':'polite'}>
  <div className="finora-action-card">
   <div className="finora-action-symbol" style={{background:color}}>
    <svg viewBox="0 0 64 64" aria-hidden="true" fill="none" stroke="white" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round">
     {notice.kind==='error'?<><path className="finora-action-stroke" d="M21 21L43 43"/><path className="finora-action-stroke" d="M43 21L21 43"/></>:notice.kind==='deleted'?<><path className="finora-action-stroke" d="M18 22H46M25 22V15H39V22M22 22L24 49H40L42 22M29 30V41M35 30V41" strokeWidth="4.5"/></>:notice.kind==='info'?<><path className="finora-action-stroke" d="M32 29V45"/><circle cx="32" cy="19" r="3.5" fill="white" stroke="none"/></>:<path className="finora-action-stroke" d="M16 32L28 44L49 20"/>}
    </svg>
   </div>
   <div className="finora-action-copy"><strong>{notice.title}</strong>
   {notice.amount&&<div className="finora-action-amount">{notice.amount}</div>}
   {notice.detail&&<p>{notice.detail}</p>}</div>
  </div>
  <style>{`
   .finora-action-feedback{position:fixed;inset:0;display:grid;place-items:center;pointer-events:auto;z-index:10050;padding:16px;color:#19221a;background:rgba(19,30,22,.24);overscroll-behavior:contain}
   .finora-action-card{width:min(100%,220px);min-height:178px;max-height:80vh;overflow:auto;box-sizing:border-box;display:flex;align-items:center;justify-content:center;flex-direction:column;gap:12px;text-align:center;padding:19px 16px;background:rgba(249,252,249,.97);border:1px solid rgba(255,255,255,.85);border-radius:14px;box-shadow:0 10px 36px #14271730,inset 0 1px 0 #ffffffc9;animation:finora-feedback-enter .28s cubic-bezier(.2,.75,.3,1.15) both;overflow-wrap:anywhere}
   .finora-action-symbol{width:44px;height:44px;flex:0 0 44px;border-radius:50%;display:grid;place-items:center;box-shadow:inset 0 1px 3px #ffffff45;animation:finora-feedback-pop .4s cubic-bezier(.18,.8,.28,1.3) both}
   .finora-action-symbol svg{width:32px;height:32px}
   .finora-action-copy{width:100%;min-width:0;display:flex;flex-direction:column;align-items:center;gap:5px}
   .finora-action-stroke{stroke-dasharray:140;stroke-dashoffset:140;animation:finora-feedback-draw .45s .09s ease-out forwards}
   .finora-action-card strong{font-size:14px;line-height:1.35;font-weight:700}
   .finora-action-amount{font-size:19px;line-height:1.3;font-weight:750;font-variant-numeric:tabular-nums;max-width:100%;overflow-wrap:anywhere}
   .finora-action-card p{font-size:12px;line-height:1.45;margin:0;color:#4c5a50;max-width:100%;overflow-wrap:anywhere}
   .dark .finora-action-feedback{background:rgba(0,0,0,.36)}
   .dark .finora-action-card{background:rgba(29,42,35,.97);color:#f6fff6;border-color:#ffffff29;box-shadow:0 8px 28px #0005,inset 0 1px 0 #ffffff19}
   .dark .finora-action-card p{color:#d3e2d6}
   @supports ((-webkit-backdrop-filter:blur(9px)) or (backdrop-filter:blur(9px))){
    .finora-action-feedback{-webkit-backdrop-filter:blur(9px);backdrop-filter:blur(9px);background:rgba(19,30,22,.15)}
    .dark .finora-action-feedback{background:rgba(0,0,0,.28)}
    .finora-action-card{background:rgba(248,252,248,.92)}
    .dark .finora-action-card{background:rgba(29,42,35,.91)}
   }
   @media(max-width:760px){.finora-action-feedback{padding:16px 16px calc(16px + 18vh);padding-bottom:calc(16px + 18dvh)}}
   @keyframes finora-feedback-enter{from{opacity:0;transform:translateY(12px) scale(.94)}to{opacity:1;transform:translateY(0) scale(1)}}
   @keyframes finora-feedback-pop{0%{opacity:0;transform:scale(.55)}100%{opacity:1;transform:scale(1)}}
   @keyframes finora-feedback-draw{to{stroke-dashoffset:0}}
   @media(prefers-reduced-motion:reduce){.finora-action-card,.finora-action-symbol,.finora-action-stroke{animation:none;stroke-dashoffset:0}}
  `}</style>
 </div>
}

function App(){
 const mobile=useMobile();
 const [txPage,setTxPage]=useState(0);
 const [splashDone,setSplashDone]=useState(false);
 const [data,setData]=useState<Data>(empty),[ready,setReady]=useState(false),[page,setPage]=useState('Overview'),[hidden,setHidden]=useState(false),[dark,setDark]=useState(false),[menu,setMenu]=useState(false),[month,setMonth]=useState(monthCode),[query,setQuery]=useState(''),[filter,setFilter]=useState('all'),[modal,setModal]=useState<string|null>(null),[edit,setEdit]=useState<any>(null),[form,setForm]=useState<any>({}),[err,setErr]=useState(''),[toast,setToast]=useState(''),[sim,setSim]=useState(0),[salary,setSalary]=useState(0),[alloc,setAlloc]=useState(25),[calOffset,setCalOffset]=useState(0);
 const [cloudUser,setCloudUser]=useState<{id:string,email:string,displayName?:string|null}|null>(null),[cloudConfigured,setCloudConfigured]=useState(false),[cloudRev,setCloudRev]=useState(0),[cloudSaved,setCloudSaved]=useState(''),[cloudMsg,setCloudMsg]=useState(''),[cloudBusy,setCloudBusy]=useState(false),[email,setEmail]=useState(''),[password,setPassword]=useState(''),[register,setRegister]=useState(false);
 const [authStage,setAuthStage]=useState<AuthStage>('credentials'),[emailChallenge,setEmailChallenge]=useState<EmailChallenge|null>(null),[emailOtpReady,setEmailOtpReady]=useState(false);
 const dataRef=useRef(data),saveLock=useRef(false),retryCount=useRef(0);dataRef.current=data;
 const recoveryContext=useRef({id:cloudUser?.id,cloudSaved,cloudBusy});recoveryContext.current={id:cloudUser?.id,cloudSaved,cloudBusy};
 const [feedback,setFeedback]=useState<ActionNotice|null>(null);
 const [recoveryMessage,setRecoveryMessage]=useState('');
 const recoveryInput=useRef<HTMLInputElement>(null);
 const [authChecked,setAuthChecked]=useState(false),[showLogin,setShowLogin]=useState(true),[onboard,setOnboard]=useState(false),[saveFailure,setSaveFailure]=useState('');
 const unreadNotifications=useNotificationBadge(cloudUser?.id);
 const {theme}=useFinoraTheme();
 // The system launch matches the white motion; restore the chosen theme after startup.
 useEffect(()=>{document.querySelector('meta[name="theme-color"]')?.setAttribute('content',splashDone&&ready&&authChecked?(theme==='liquid-glass'?(dark&&!showLogin?'#121e24':'#e9f0ec'):(dark&&!showLogin?'#131315':'#fdfdfd')):'#fdfdfd')},[splashDone,ready,authChecked,showLogin,dark,theme]);
 useEffect(()=>{
  const params=new URLSearchParams(window.location.search);
  if(params.getAll('notifications').includes('1')){rememberNotification();setPage('Notifications');clearAppQuery('notifications')}
  else if(hasPendingNotification())setPage('Notifications');
  const handler=(event:MessageEvent)=>{if(event.data?.type==='finora-open-notifications'){rememberNotification();setPage('Notifications');window.scrollTo(0,0)}};
  navigator.serviceWorker?.addEventListener('message',handler);return()=>navigator.serviceWorker?.removeEventListener('message',handler)
 },[]);
 useEffect(()=>{if(cloudUser&&!showLogin&&authChecked)forgetNotification()},[cloudUser,showLogin,authChecked,page]);
 const [aiConfigured,setAiConfigured]=useState(false),[aiBusy,setAiBusy]=useState(false),[aiAnswer,setAiAnswer]=useState(''),[aiError,setAiError]=useState('');
 useEffect(()=>{if(page!=='Insight'||!cloudUser)return;let active=true;fetch('/api/ai',{cache:'no-store'}).then(r=>r.json()).then(j=>{if(active)setAiConfigured(!!j.configured)}).catch(()=>{if(active)setAiConfigured(false)});return()=>{active=false}},[page,cloudUser?.id]);
 const aiContext=useRef(0);
 useEffect(()=>{aiContext.current++;setAiAnswer('');setAiError('');setAiBusy(false)},[month,cloudUser?.id,data]);
 const serializedData=useMemo(()=>JSON.stringify(data),[data]);
 const dirty=!!cloudUser&&!showLogin&&serializedData!==cloudSaved;
 useEffect(()=>{let active=true;const init=async()=>{try{const x=await cloudRequest('/api/auth');if(!active)return;setCloudConfigured(!!x.configured);setEmailOtpReady(!!x.emailOtpReady);if(x.user){setCloudUser(x.user);const result=new URLSearchParams(location.search).get('authResult');if(result&&result!=='signedin'){setPage('Akun');setCloudMsg(result==='linked'?'Akun berhasil dihubungkan.':result==='conflict'?'Akun provider sudah terhubung.':'Verifikasi tidak berhasil. Coba lagi.');clearAppQuery('authResult')}else if(result==='signedin'){clearAppQuery('authResult')}const w=await cloudRequest('/api/workspace');if(!active)return;applyCloud(w);setShowLogin(false)}else{const result=new URLSearchParams(location.search).get('authResult');if(result){setCloudMsg(result==='existing-email'||result==='unlinked'?'Email sudah terdaftar. Masuk dengan metode sebelumnya, lalu hubungkan akun dari Pengaturan.':result==='email-required'?'Gunakan akun provider dengan email utama terverifikasi.':result==='registration-closed'?'Pendaftaran baru sedang ditutup.':result==='verify-email'?'Masuk sekali dengan email dan kata sandi untuk memverifikasi alamat email akunmu.':'Verifikasi tidak berhasil. Coba lagi dengan kata sandi.');clearAppQuery('authResult')}}}catch(e){if(active)setCloudMsg('Tidak dapat memuat akun. Periksa koneksi dan coba lagi.')}finally{if(active)setAuthChecked(true)}};setOnboard(localStorage.getItem('finora-onboarded-v1')!=='1');void init();return()=>{active=false}},[]);
 useEffect(()=>{if(!dirty)return;const warn=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue=''};window.addEventListener('beforeunload',warn);return()=>window.removeEventListener('beforeunload',warn)},[dirty]);
 const cloudRequest=async(path:string,method='GET',body?:unknown)=>{const r=await fetch(path,{method,cache:'no-store',headers:body?{'Content-Type':'application/json'}:undefined,body:body?JSON.stringify(body):undefined});const j=await r.json();if(!r.ok)throw Object.assign(new Error(j.error||'Koneksi gagal. Coba lagi.'),{status:r.status});return j};
 const applyCloud=(x:any)=>{retryCount.current=0;setData(x.data);setCloudRev(x.revision);setCloudSaved(JSON.stringify(x.data));setSaveFailure('')};
 const cloudAction=async(action:string,extra:Record<string,unknown>={})=>{if(cloudBusy)return;setCloudBusy(true);setCloudMsg('');try{if(action==='logout'){if(dirty&&!confirm('Keluar tanpa menyimpan perubahan terakhir?'))return;const pushEndpoint=cloudUser?await disconnectNotificationDevice(cloudUser.id):undefined;await cloudRequest('/api/auth','POST',{action,pushEndpoint});forgetNotification();setFeedback(null);setRecoveryMessage('');setCloudUser(null);setShowLogin(true);setData(empty());setCloudSaved('');setCloudRev(0);setSaveFailure('');setPage('Overview');setModal(null);setForm({});setEdit(null);setPassword('');setAuthStage('credentials');setEmailChallenge(null);setOnboard(false)}else{const j=await cloudRequest('/api/auth','POST',{action,email,password,...extra});setPassword('');if(j.challenge){setEmailChallenge(j.challenge);setAuthStage('otp');return}if(j.reset){setEmailChallenge(null);setRegister(false);setAuthStage('reset-done');return}if(!j.user)throw Error('Akun belum dapat dimuat.');setEmailChallenge(null);setAuthStage('credentials');setCloudUser(j.user);setCloudConfigured(true);applyCloud(await cloudRequest('/api/workspace'));setShowLogin(false);setPage(p=>p==='Notifications'?p:'Overview')}}catch(e){if(action==='logout'&&cloudUser)pushDevice.resume(cloudUser.id);setCloudMsg((e as Error).message)}finally{setCloudBusy(false)}};
 const loadCloud=async()=>{if(cloudBusy||!cloudUser)return;if(dirty&&!confirm('Muat ulang dan buang perubahan yang belum disimpan?'))return;setCloudBusy(true);setCloudMsg('');try{applyCloud(await cloudRequest('/api/workspace'));setShowLogin(false);setToast('Data terbaru dimuat')}catch(e){setCloudMsg((e as Error).message)}finally{setCloudBusy(false)}};
 const finishOnboard=()=>{localStorage.setItem('finora-onboarded-v1','1');setOnboard(false)};
 const saveCloud=async()=>{
  if(!dirty||cloudBusy||saveLock.current||!cloudUser||showLogin)return;
  saveLock.current=true;setCloudBusy(true);setSaveFailure('');
  const snapshot=JSON.stringify(dataRef.current),base=JSON.parse(cloudSaved) as Data;
  try{
   const x=await cloudRequest('/api/workspace','PUT',{data:JSON.parse(snapshot),revision:cloudRev});
   if(!Number.isSafeInteger(x.revision)||x.revision<=cloudRev)throw Error('Konfirmasi penyimpanan belum valid. Coba lagi.');
   retryCount.current=0;setCloudRev(x.revision);setCloudSaved(snapshot);
   if(snapshotConfirmed(snapshot,dataRef.current)){setToast('');setFeedback({kind:'success',title:'Perubahan tersimpan',detail:'Data sudah dikonfirmasi server.'})}
   if(x.notificationCount>0)window.dispatchEvent(new Event('finora-notifications-changed'));
  }catch(e){
   const status=(e as any).status;
   if(status===409){
    try{
     const latest=await cloudRequest('/api/workspace');
     const local=dataRef.current;
     // If a response was lost after the server committed, recognize identical records
     // and rebase any edits made in the meantime rather than duplicating them.
     const sent=JSON.parse(snapshot) as Data;
     const mergeBase=canonical(sent)===canonical(latest.data)?sent:base;
     const merged=mergeWorkspace(mergeBase,local,latest.data as Data);
     if(!merged)throw new Error('Konflik pada catatan yang sama. Unduh salinan perubahan lokal sebelum memuat ulang.');
     retryCount.current=0;
     setCloudRev(latest.revision);setCloudSaved(JSON.stringify(latest.data));dataRef.current=merged;setData(merged);
     if(canonical(merged)===canonical(latest.data)){setCloudSaved(JSON.stringify(merged));setFeedback({kind:'success',title:'Perubahan tersimpan',detail:'Data sudah dikonfirmasi server.'})}
     else setToast('Perubahan digabungkan, menunggu penyimpanan server');
    }catch(conflict){setSaveFailure((conflict as Error).message)}
   }else if((!status||status>=500)&&retryCount.current<3){
    retryCount.current++;setSaveFailure('Koneksi terputus. Perubahan masih ada; mencoba kembali.');
   }else{setSaveFailure((e as Error).message)}
  }finally{saveLock.current=false;setCloudBusy(false)}
 };
 useEffect(()=>{
  if(!dirty||cloudBusy||showLogin)return;
  if(saveFailure&&!(saveFailure.startsWith('Koneksi terputus.')&&retryCount.current<=3))return;
  const timer=setTimeout(()=>void saveCloud(),saveFailure?1000*2**retryCount.current:180);
  return()=>clearTimeout(timer);
 },[dirty,data,cloudBusy,saveFailure,showLogin,cloudRev]);
 useEffect(()=>{try{localStorage.removeItem('finora-demo');localStorage.removeItem('finora-mode');sessionStorage.removeItem('finora-guest');setDark(localStorage.getItem('finora-dark')==='true');setHidden(localStorage.getItem('finora-hidden')==='true')}catch{}setReady(true)},[]);
 useEffect(()=>{if(ready){localStorage.setItem('finora-dark',String(dark));localStorage.setItem('finora-hidden',String(hidden))}},[ready,dark,hidden]);
 useEffect(()=>{if(toast){const t=setTimeout(()=>setToast(''),2500);return()=>clearTimeout(t)}},[toast]);
 useEffect(()=>{if(feedback){const t=setTimeout(()=>setFeedback(null),4500);return()=>clearTimeout(t)}},[feedback]);
 const money=(n:number)=>hidden?'Rp ••••••':idr(n);
 const day=today();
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
 const sortTx=useMemo(()=>[...data.tx].sort((a,b)=>(b.date+(b.time||'')).localeCompare(a.date+(a.time||''))),[data.tx]);
 const accountNames=useMemo(()=>new Map(data.accounts.map(a=>[a.id,a.name])),[data.accounts]);
 const accountById=useMemo(()=>new Map(data.accounts.map(a=>[a.id,a])),[data.accounts]);
 const filteredTx=useMemo(()=>{if(page!=='Transaksi')return [];const q=query.toLowerCase();return sortTx.filter(t=>(filter==='all'||filter===t.type)&&(t.name+' '+(t.detail||'')+' '+t.category).toLowerCase().includes(q))},[page,sortTx,filter,query]);
 const txWindow=useMemo(()=>pageOf(filteredTx,txPage),[filteredTx,txPage]);
 const navigate=(p:string)=>{setPage(p);setMenu(false);setQuery('');setFilter('all');setTxPage(0);window.scrollTo({top:0,behavior:'instant'})};
 const open=(kind:string,item?:any,extra?:any)=>{if(kind==='tx'&&!data.accounts.length){navigate('Rekening');setToast('Tambahkan rekening untuk mulai mencatat transaksi.');return;}setModal(kind);setEdit(item||null);setErr('');setForm(item?{...item,...(kind==='accounts'?{fundingMode:'opening',fundingDate:today()}:{} )}:{name:'',amount:'',initial:'',fundingMode:kind==='accounts'?'income':undefined,fundingDate:kind==='accounts'?today():undefined,type:kind==='tx'?'expense':'Bank',account:data.accounts[0]?.id||'',to:data.accounts[1]?.id||'',category:kind==='debts'?'Utang':kind==='tx'?categories[0]:kind==='events'?'Tagihan':kind==='goals'?'emergency':'',date:today(),target:'',...extra})};
 const change=(k:string,v:any)=>setForm((f:any)=>({...f,[k]:v}));
 const save=()=>{
  if(!modal)return;
  const k=modal as keyof Data;
  const obj:any={...form,name:typeof form.name==='string'?form.name.trim():'',id:edit?.id||uid(),amount:Number(form.amount),initial:Number(form.initial)||0,target:Number(form.target)||0,color:form.color||colors[data.accounts.length%colors.length]};
  let fundingTx:Tx|undefined;
  if(k==='accounts'){
   obj.initial=Number(form.initial);delete obj.amount;delete obj.fundingMode;delete obj.fundingDate;
   const funding=fundAccount(obj,form.fundingMode==='income'?'income':'opening',uid(),form.fundingDate||today());
   Object.assign(obj,funding.account);fundingTx=funding.transaction;
  }
  delete obj.fundingMode;delete obj.fundingDate;
  if(k==='tx'&&obj.type!=='transfer')delete obj.to;
  if(k==='tx'&&obj.type==='transfer')obj.category='Transfer';
  const current=dataRef.current;
  const next:Data={...current,[k]:edit?(current[k] as any[]).map(x=>x.id===edit.id?obj:x):[...current[k],obj]};
  if(fundingTx)next.tx=[...current.tx,fundingTx];
  if(edit&&!(current[k] as any[]).some(x=>x.id===edit.id)){setErr('Catatan telah berubah. Buka kembali formulir.');return}
  const error=validateWorkspace(next,current);
  if(error){setErr(error);setFeedback({kind:'error',title:'Perubahan belum dicatat',detail:error});return}
  dataRef.current=next;setData(next);setModal(null);setFeedback(null);
 };
 const remove=(k:keyof Data,id:string)=>{
  if(!confirm('Hapus data ini?'))return;
  const current=dataRef.current;
  const next={...current,[k]:current[k].filter(x=>x.id!==id)};
  const error=validateWorkspace(next,current);
  if(error){setFeedback({kind:'error',title:'Data tidak dapat dihapus',detail:error});if(modal)setErr(error);return}
  dataRef.current=next;setData(next);setModal(null);setFeedback(null);
 };
 const exportDraft=()=>{
  const url=URL.createObjectURL(new Blob([JSON.stringify(recoveryDraft(cloudUser!.id,JSON.parse(cloudSaved),dataRef.current))],{type:'application/json'}));
  const a=document.createElement('a');a.href=url;a.download='finora-perubahan-lokal-'+today()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
 };
 const restoreDraft=async(file:File)=>{
  setRecoveryMessage('');
  if(!cloudUser||dirty||cloudBusy){setRecoveryMessage('Simpan perubahan saat ini terlebih dahulu.');return}
  if(file.size>8_400_000){setRecoveryMessage('File pemulihan terlalu besar.');return}
  try{
   const raw=await file.text();
   if(recoveryContext.current.id!==cloudUser.id||recoveryContext.current.cloudBusy||recoveryContext.current.cloudSaved!==cloudSaved||saveLock.current)return;
   const restored=parseRecoveryDraft(raw,cloudUser.id);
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
  }catch(e){if(recoveryContext.current.id===cloudUser.id)setRecoveryMessage((e as Error).message)}
 };
 const exportCsv=()=>{const csv=['Tanggal,Nama,Jenis,Kategori,Nominal,Rekening,Tujuan,Rincian',...sortTx.map(t=>[t.date,t.name,t.type,t.category,t.amount,accountNames.get(t.account)||'',accountNames.get(t.to||'')||'',t.detail||''].map(csvCell).join(','))].join('\n');const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv'}));a.download='finora-transaksi.csv';a.click();URL.revokeObjectURL(a.href)};
 const actions=(k:keyof Data,x:any)=><div className="actions"><button aria-label="Edit" onClick={()=>open(k,x)}><Pencil size={15}/></button><button aria-label="Hapus" onClick={()=>remove(k,x.id)}><Trash2 size={15}/></button></div>;
 const cardHead=(title:string,sub?:string,right?:React.ReactNode)=><div className="card-head"><div><h3>{title}</h3>{sub&&<p>{sub}</p>}</div>{right}</div>;
 const txList=(list:Tx[],full=false)=>!mobile?<div className="table-wrap desktop-tx"><table><thead><tr><th>Transaksi</th><th>Kategori</th><th>Rekening</th><th>Tanggal</th><th className="amount">Nominal</th>{full&&<th/>}</tr></thead><tbody>{list.length===0&&<tr><td colSpan={6} className="empty">Belum ada transaksi.</td></tr>}{list.map(t=>{return <tr key={t.id}><td><div className="tx-name"><TransactionArt type={t.type} category={t.category} name={t.name} account={accountById.get(t.account)}/><div><strong>{t.name}</strong>{t.detail&&<small style={{display:'block',whiteSpace:'normal',overflowWrap:'anywhere'}}>{t.detail}</small>}<small>{t.type==='income'?'Pemasukan':t.type==='expense'?'Pengeluaran':'Transfer'}{t.date>day?' · Belum dihitung dalam saldo':''}</small></div></div></td><td>{t.category||'Transfer'}</td><td>{accountNames.get(t.account)||'—'}{t.type==='transfer'?' → '+(accountNames.get(t.to||'')||'—'):''}</td><td>{shortDate.format(new Date(t.date+'T12:00:00'))}{t.time&&<small style={{display:'block'}}>{t.time}{t.timeSource==='scan'?' · scan':''}</small>}</td><td className={'amount flow-amount flow-'+t.type}>{t.type==='income'?'+':t.type==='expense'?'-':''}{money(t.amount)}</td>{full&&<td>{actions('tx',t)}</td>}</tr>})}</tbody></table></div>:<div className="mobile-tx">{!list.length&&<p className="empty">Belum ada transaksi.</p>}{list.map(t=><button key={t.id} className="tx-mobile-row" onClick={()=>open('tx',t)}><span className="finora-tx-mobile-name"><TransactionArt type={t.type} category={t.category} name={t.name} account={accountById.get(t.account)}/><span className="finora-tx-mobile-copy"><strong>{t.name}</strong>{t.detail&&<small style={{display:'block',whiteSpace:'normal',overflowWrap:'anywhere'}}>{t.detail}</small>}<small>{longDate.format(new Date(t.date+'T12:00:00'))}{t.date>day?' · Terjadwal':''}{t.time?' · '+t.time+(t.timeSource==='scan'?' (scan)':''):''}</small></span></span><b className={'flow-amount flow-'+t.type}>{t.type==='income'?'+':t.type==='expense'?'-':''}{money(t.amount)}</b></button>)}</div>;
 const goalRows=()=>data.goals.length?data.goals.map(g=><div className="goal" key={g.id}><div className="goal-top"><span className="goal-icon"><GoalArt value={g.category}/></span><div><strong>{g.name}</strong><small>{money(g.amount)} / {money(g.target||0)}</small></div><b>{Math.round(g.amount/(g.target||1)*100)}%</b></div><div className="progress"><div style={{width:Math.min(100,g.amount/(g.target||1)*100)+'%'}}/></div></div>):<div className="empty">Belum ada target tabungan.</div>;
 const monthLabel=new Date(month+'-01T12:00:00').toLocaleDateString('id-ID',{month:'long',year:'numeric'});
 let acc=0;const donut=breakdown.map(x=>{const st=acc;acc+=x.amount/(expense||1)*100;return x.color+' '+st+'% '+acc+'%'}).join(',');
 const score=Math.round(Math.min(100,Math.max(0,(income?Math.max(0,(income-expense)/income)*40:0)+(total?Math.min(1,saved/Math.max(1,total))*35:0)+Math.max(0,1-debt/Math.max(1,total))*25)));
 const runInsight=async()=>{if(aiBusy||!cloudUser||!aiConfigured)return;const requestContext=aiContext.current;setAiBusy(true);setAiAnswer('');setAiError('');try{const ratio=(a:number,b:number)=>Math.max(-1000,Math.min(1000,Math.round(a/b*100)));const res=await cloudRequest('/api/ai','POST',{action:'insight',consent:true,spendingRatio:income>0?ratio(expense,income):null,savingRatio:total>0?ratio(saved,total):null,score,topCategory:breakdown[0]?.name||null,overBudget:breakdown.filter(x=>data.budgets.some(b=>b.name===x.name&&x.amount>b.amount)).map(x=>x.name)});if(requestContext===aiContext.current)setAiAnswer(res.answer)}catch(e){if(requestContext===aiContext.current)setAiError((e as Error).message)}finally{if(requestContext===aiContext.current)setAiBusy(false)}};
 const recordReceipt=(draft:ResolvedReceipt,account:string,to?:string):string|null=>{
  const current=dataRef.current;
  const result=receiptExpense(draft,account,uid(),current.tx,to);
  if('error' in result){const message=result.error??'Struk belum valid.';setFeedback({kind:'error',title:'Transaksi belum dicatat',detail:message});return message;}
  const next={...current,tx:[...current.tx,result.transaction]};
  const error=validateWorkspace(next,current);
  if(error){setFeedback({kind:'error',title:'Transaksi belum dicatat',detail:error});return error;}
  dataRef.current=next;setData(next);setFeedback(null);
  navigate('Transaksi');return null;
 };
 
 const recordVoice=(draft:QuickDraft,account:string):string|null=>{
  const current=dataRef.current;
  if(draft.reviewOnly||!account||!current.accounts.some(a=>a.id===account)||!Number.isSafeInteger(draft.amount)||draft.amount<=0)return 'Periksa nominal dan rekening transaksi terlebih dahulu.';
  const date=today();
  if(current.tx.some(t=>t.type===draft.type&&t.amount===draft.amount&&t.account===account&&t.date===date&&t.name.trim().toLowerCase()===draft.name.trim().toLowerCase()))return 'Transaksi serupa sudah tercatat hari ini. Jika memang transaksi baru, catat manual.';
  const transaction:Tx={id:uid(),name:draft.name,amount:draft.amount,type:draft.type,category:draft.category,account,date};
  const next={...current,tx:[...current.tx,transaction]};const error=validateWorkspace(next,current);
  if(error)return error;
  dataRef.current=next;setData(next);setFeedback(null);
  navigate('Transaksi');return null;
 };
 const insightText=breakdown.length?('Pengeluaran terbesar bulan ini adalah '+breakdown[0].name+' ('+money(breakdown[0].amount)+'). Cek anggaran untuk menjaga arus kas.'): 'Tambahkan transaksi untuk mendapatkan analisis pengeluaran.';
 const stats=[{title:'Total saldo',value:total,icon:Wallet,caption:data.accounts.length+' rekening aktif',cls:'primary-stat'},{title:'Pemasukan',value:income,icon:ArrowDownLeft,caption:'Periode '+monthLabel,cls:'income-stat'},{title:'Pengeluaran',value:expense,icon:ArrowUpRight,caption:'Periode '+monthLabel,cls:'expense-stat'},{title:'Tabungan',value:saved,icon:Target,caption:data.goals.length+' target tabungan',cls:'saving-stat'}];
 const info=(label:string,val:number,tone?:'income'|'expense'|'transfer')=> <div className="mini-metric"><span>{label}</span><strong className={tone?'flow-amount flow-'+tone:undefined}>{money(val)}</strong></div>;
 const calendarDate=new Date();calendarDate.setMonth(calendarDate.getMonth()+calOffset,1);const cmonth=calendarDate.getFullYear()+'-'+String(calendarDate.getMonth()+1).padStart(2,'0');const calDays=new Date(calendarDate.getFullYear(),calendarDate.getMonth()+1,0).getDate();
 if(!splashDone||!ready||!authChecked)return <SplashScreen ready={ready&&authChecked} onDone={setSplashDone}/>;
 if(showLogin||!cloudUser)return <AuthScreen onboard={onboard} finish={finishOnboard} email={email} setEmail={setEmail} password={password} setPassword={setPassword} register={register} setRegister={setRegister} busy={cloudBusy} configured={cloudConfigured} message={cloudMsg} stage={authStage} challenge={emailChallenge} otpReady={emailOtpReady} onForgot={()=>{setCloudMsg('');setPassword('');setAuthStage('forgot')}} onBack={()=>{setCloudMsg('');setPassword('');setEmailChallenge(null);setAuthStage('credentials')}} onRecovery={()=>cloudAction('forgot')} onOtp={(code,newPassword,confirmPassword)=>cloudAction('confirm-otp',{challengeId:emailChallenge?.id,code,newPassword,confirmPassword})} onResend={()=>cloudAction('resend-otp',{challengeId:emailChallenge?.id})} submit={()=>cloudAction(register?'register':'login')} replay={()=>setOnboard(true)} retry={cloudUser?loadCloud:undefined}/>;
 return <div className={'app '+(dark?'dark':'')+(page==='Overview'?' home-page':'')}>
 <aside className={'sidebar '+(menu?'open':'')}><div className="brand"><img className="logo" src="/brand/logo-192.png" alt="Finora" width={43} height={43}/><div>finora<span className="brand-dot">.</span><small>PERSONAL FINANCE</small></div></div><div className="workspace"><span className="workspace-icon"><Wallet size={17}/></span><div><strong>Keuangan pribadi</strong><small>Akun pribadi</small></div><ChevronDown size={15}/></div><div className="nav-scroll">{nav.map(([key,label,I],i)=><React.Fragment key={key}>{['Overview','Anggaran','Simulasi','Akun'].includes(key)&&<div className="nav-label">{key==='Overview'?'UTAMA':key==='Anggaran'?'PERENCANAAN':key==='Simulasi'?'ALAT CERDAS':'PREFERENSI'}</div>}<button onClick={()=>navigate(key)} className={'nav '+(page===key?'active':'')}><I size={19}/><span>{label}</span>{page===key&&<span className="active-dot"/>}</button></React.Fragment>)}</div><div className="sidebar-foot"><div className="privacy-card"><ShieldCheck size={20}/><div><strong>Akun pribadi</strong><small>Data tersimpan dengan akunmu</small></div></div><button className="profile" onClick={()=>navigate('Akun')}><img className="avatar" src="/brand/logo-192.png" alt="" width={35} height={35}/><div><strong>{cloudUser.displayName||'Akun saya'}</strong><small className="profile-email">{cloudUser.email}</small></div><MoreHorizontal size={20}/></button></div></aside>
 {menu&&<div className="overlay" onClick={()=>setMenu(false)}/>}
 <main><header className="topbar"><div className="breadcrumb"><button className="mobile-menu" aria-label="Beranda Finora" onClick={()=>navigate('Overview')}><img src="/brand/logo-192.png" alt="Finora" width={35} height={35}/></button><span>Keuangan pribadi</span><ChevronRight size={15}/><b>{(page==='Notifications'?'Notifikasi':page==='Scan'?'Scan struk':nav.find(n=>n[0]===page)?.[1])}</b></div></header>
 <div className="content"><div className="page-heading release-heading"><div className="page-title-group">{page==='Overview'?<img className="mobile-page-logo" src="/brand/logo-192.png" alt="" width={38} height={38}/>:<button className="mobile-back" aria-label={page==='Notifications'?'Kembali ke akun':'Kembali ke beranda'} onClick={()=>navigate(page==='Notifications'?'Akun':'Overview')}><ChevronLeft size={23}/></button>}<div><h1>{page==='Overview'?'Beranda':(page==='Notifications'?'Notifikasi':page==='Scan'?'Scan struk':nav.find(n=>n[0]===page)?.[1])}</h1>{page==='Overview'&&<p>Keuangan pribadi</p>}</div></div>{page==='Overview'&&<button className="mobile-profile" aria-label="Buka pengaturan akun" onClick={()=>navigate('Akun')}><span>{(cloudUser.displayName||cloudUser.email).slice(0,1).toUpperCase()}</span></button>}</div>
 {allocationGap>0&&['Overview','Tabungan','Simulasi','Rekening'].includes(page)&&<div className="save-indicator save-error" role="status"><AlertCircle size={16}/><span>Alokasi tabungan melebihi saldo tersedia sebesar {money(allocationGap)}. Periksa kembali target tabungan.</span><button className="btn" onClick={()=>navigate('Tabungan')}>Lihat tabungan</button></div>}
 {dirty&&<div className={'save-indicator '+(saveFailure?'save-error':'')} role="status">{saveFailure?<><AlertCircle size={16}/><span>{saveFailure}</span><button className="btn" onClick={exportDraft}>Unduh salinan</button><button className="btn" onClick={()=>{retryCount.current=0;void saveCloud()}} disabled={cloudBusy}>Coba lagi</button></>:<><MoneyLoader small label="Menyimpan perubahan"/>Menunggu konfirmasi penyimpanan server…<button className="btn" onClick={exportDraft}>Unduh draft</button></>}</div>}
 {page==='Overview'&&<><div className="stats-grid">{stats.filter(s=>!mobile||s.cls!=='saving-stat').map(s=><div className={'stat '+s.cls} key={s.title}><div className="stat-top"><span>{s.title}</span><span className="stat-icon"><s.icon size={21}/></span></div><h2>{money(s.value)}</h2><div className="stat-caption">{s.cls==='income-stat'?<TrendingUp size={14}/>:s.cls==='expense-stat'?<ArrowUpRight size={14}/>:<span className="tiny-dot"/>}{s.caption}</div></div>)}</div>
 <section className="card quick-menu"><div className="card-head"><div><h3>Fitur lainnya</h3></div></div><div className="quick-actions">
   {quickTransactionIcons.map(([label,type])=><FeatureShortcut desktopOnly key={type} icon={type} label={label} onSelect={()=>open('tx',undefined,{type,category:type==='income'?'Gaji':type==='transfer'?'Transfer':categories[0]})}/>)}
   {nav.map(([key,label])=>{const icon=quickPageIcons[key];return icon?<FeatureShortcut desktopOnly={key==='Scan'||key==='Rekening'} key={key} icon={icon} label={label} onSelect={()=>navigate(key)}/>:null})}
 </div></section><div className="dashboard-grid"><CashFlowChart transactions={postedTx} month={month} money={money} hidden={hidden}/>
 {!mobile&&<><section className="card spending">{cardHead('Pengeluaran','Berdasarkan kategori',<button className="dots" onClick={()=>navigate('Laporan')}><MoreHorizontal size={20}/></button>)}<div className="donut" style={{background:donut?'conic-gradient('+donut+')':'#d5d6d9'}}><div><small>Total pengeluaran</small><strong>{money(expense)}</strong></div></div><div className="category-list">{breakdown.slice(0,4).map(x=><div key={x.name}><span><i style={{background:x.color}}/>{x.name}</span><b>{Math.round(x.amount/(expense||1)*100)}%</b></div>)}</div></section>
 <section className="card safe-card"><div className="safe-top"><span className="safe-icon"><ShieldCheck size={23}/></span><span className="safe-pill">SAFE TO SPEND</span></div><p>Uang aman dibelanjakan</p><h2>{money(safe)}</h2><small>Saldo dikurangi target yang sudah dialokasikan, utang, dan tagihan mendatang.</small><button onClick={()=>navigate('Simulasi')}>Simulasikan pengeluaran <ArrowRight size={16}/></button></section>
 <section className="card health-card">{cardHead('Kesehatan keuangan','Skor indikator Finora',<HeartPulse size={21}/>)}<div className="health-inner"><div className="score-ring" style={{background:'conic-gradient(#a6f300 '+score+'%, #a4a5aa55 0)'}}><div><b>{score}</b><small>/100</small></div></div><div><strong>{score>=70?'Sehat':score>=45?'Perlu perhatian':'Mulai perencanaan'}</strong><p>Indikator dari arus kas, tabungan, dan beban utang.</p></div></div><button className="text-link" onClick={()=>navigate('Insight')}>Lihat analisis <ArrowRight size={16}/></button></section>
 <section className="card goal-card">{cardHead('Target tabungan','Sisihkan untuk tujuanmu',<button className="dots" onClick={()=>navigate('Tabungan')}><ArrowRight size={20}/></button>)}{goalRows()}</section>
 <section className="card recent">{cardHead('Transaksi terakhir','Aktivitas keuangan terkini',<button className="text-link" onClick={()=>navigate('Transaksi')}>Lihat semua <ArrowRight size={15}/></button>)}{txList(sortTx.slice(0,5))}</section><section className="card accounts-card">{cardHead('Rekening saya',data.accounts.length+' rekening',<button className="dots" onClick={()=>open('accounts')}><Plus size={20}/></button>)}{data.accounts.map(a=><div className="account-row" key={a.id}><AccountArt account={a}/><div><strong>{a.name}</strong><small>{a.type}</small></div><b>{money(balance(a))}</b></div>)}<button className="text-link" onClick={()=>navigate('Rekening')}>Kelola rekening <ArrowRight size={16}/></button></section></>}</div></>}
 {page==='Notifications'&&<NotificationCenter key={cloudUser.id} userId={cloudUser.id} onSettings={()=>navigate('Akun')}/>}
 {page==='Scan'&&<div className="module-grid scan-page"><ReceiptScanner key={"scan-"+cloudUser.id} onRecord={recordReceipt} accounts={data.accounts.map(a=>({id:a.id,name:a.name,type:a.type}))} today={today()}/><VoiceEntry key={"voice-"+cloudUser.id} accounts={data.accounts} onRecord={recordVoice} onDraft={(d,account)=>open('tx',undefined,{name:d.name,amount:d.amount,type:d.type,category:d.category,account:account||data.accounts[0]?.id||''})}/><section className="card scan-manual-card">{cardHead('Catat manual')}<div className="manual-actions"><button className="btn primary" onClick={()=>open('tx',undefined,{type:'income',category:'Gaji'})}><ArrowDownLeft size={17}/> Pemasukan</button><button className="btn" onClick={()=>open('tx')}><ArrowUpRight size={17}/> Pengeluaran</button><button className="btn" onClick={()=>open('tx',undefined,{type:'transfer',category:'Transfer'})}><ArrowLeftRight size={17}/> Transfer</button></div></section></div>}
 {page==='Transaksi'&&<><section className="card tx-history"><div className="toolbar"><div className="input-search"><Search size={18}/><input id="tx-search" placeholder="Cari nama, kategori..." value={query} onChange={e=>{setQuery(e.target.value);setTxPage(0)}}/></div><select value={filter} onChange={e=>{setFilter(e.target.value);setTxPage(0)}}><option value="all">Semua jenis</option><option value="income">Pemasukan</option><option value="expense">Pengeluaran</option><option value="transfer">Transfer</option></select><button className="btn" onClick={exportCsv}><Download size={17}/> CSV</button></div>{txList(txWindow.rows,true)}{txWindow.pages>1&&<nav className="tx-pagination" aria-label="Halaman transaksi"><button className="btn" disabled={txWindow.page===0} onClick={()=>{setTxPage(txWindow.page-1);window.scrollTo(0,0)}}><ChevronLeft size={18}/> Sebelumnya</button><span>{txWindow.start}–{txWindow.end} / {txWindow.total}</span><button className="btn" disabled={txWindow.page>=txWindow.pages-1} onClick={()=>{setTxPage(txWindow.page+1);window.scrollTo(0,0)}}>Berikutnya <ChevronRight size={18}/></button></nav>}</section></>}
 {page==='Rekening'&&<><div className="section-top"><h2>Total: {money(total)}</h2><button className="btn primary" onClick={()=>open('accounts')}><Plus size={18}/> Rekening baru</button></div><WalletDeck accounts={data.accounts} money={money} balance={balance} actions={a=>actions('accounts',a)}/>{!data.accounts.length&&<div className="card empty"><Wallet size={29}/><h3>Belum ada rekening</h3><p>Tambahkan rekening bank, dompet digital, atau uang tunai.</p></div>}</>}
 {(page==='Tabungan'||page==='Anggaran'||page==='Utang'||page==='Aset'||page==='Wishlist')&&(()=>{const k=({Tabungan:'goals',Anggaran:'budgets',Utang:'debts',Aset:'assets',Wishlist:'wish'} as Record<string,keyof Data>)[page];const totalVal=page==='Tabungan'?saved:page==='Aset'?assets:page==='Utang'?debt: data[k].reduce((s:any,x:any)=>s+x.amount,0);return <><div className="section-top"><h2>{page==='Utang'?'Total utang':page==='Anggaran'?'Total anggaran':'Total'}: {money(totalVal)}</h2><button className="btn primary" onClick={()=>open(k)}><Plus size={18}/> Tambah</button></div>{page==='Utang'&&<div className="card mini-grid">{info('Utang',debt)}{info('Piutang',receivable)}</div>}{page==='Aset'&&<div className="card mini-grid">{info('Nilai aset',assets)}{info('Kekayaan bersih',net)}</div>}<div className="module-grid item-grid">{(data[k] as Item[]).map(x=>{const progress=k==='goals'?x.amount/(x.target||1)*100:k==='budgets'?spent(x.name)/x.amount*100:0;return <section className="card item-card" key={x.id}><div className="bank-header"><span className="goal-icon">{<GoalArt value={k==='goals'?x.category:k==='wish'?'gift':k==='assets'?'house':k==='debts'?'business':'retirement'}/>}</span>{actions(k,x)}</div><h3>{x.name}</h3><p>{k==='budgets'?'Batas bulanan':k==='goals'?'Target tabungan':x.category||''}</p><h2>{money(x.amount)}</h2>{k==='goals'||k==='budgets'?<><div className="progress"><div style={{width:Math.min(100,progress)+'%',background:progress>100?'#d56b57':undefined}}/></div><small>{k==='goals'?'Target '+money(x.target||0):'Terpakai '+money(spent(x.name))} · {Math.round(progress)}%</small></>:<small>{x.date||''}</small>}{k==='wish'&&<p>{x.amount<=safe?'Dalam batas estimasi dana aman':'Melebihi estimasi dana aman'} · Sisa setelah pembelian: {money(safe-x.amount)}</p>}</section>})}</div>{data[k].length===0&&<div className="card empty"><GoalArt value={k==='goals'?'emergency':k==='assets'?'house':'business'}/><h3>Belum ada catatan</h3><p>Gunakan tombol Tambah untuk memulai.</p></div>}{k==='goals'&&<p className="note">Tabungan adalah alokasi virtual dari saldo, bukan transfer uang ke bank.</p>}</>})()}
 {page==='Kalender'&&<div className="calendar-layout"><section className="card">{cardHead(calendarDate.toLocaleDateString('id-ID',{month:'long',year:'numeric'}),'Jadwal pembayaran dan pemasukan',<div className="actions"><button onClick={()=>setCalOffset(calOffset-1)}><ChevronLeft/></button><button onClick={()=>setCalOffset(calOffset+1)}><ChevronRight/></button></div>)}<div className="calendar">{['Min','Sen','Sel','Rab','Kam','Jum','Sab'].map(d=><b key={d}>{d}</b>)}{Array.from({length:calendarDate.getDay()},(_,i)=><span key={'pad'+i}/>)}{Array.from({length:calDays},(_,i)=>{const day=cmonth+'-'+String(i+1).padStart(2,'0');return <button className={day===today()?'current-day':''} key={day} onClick={()=>open('events',undefined,{date:day})}>{i+1}{data.events.some(e=>e.date===day)&&<i/>}</button>})}</div></section><section className="card">{cardHead('Jadwal','Tagihan dan langganan',<button className="btn" onClick={()=>open('events')}><Plus size={17}/> Tambah</button>)}{data.events.filter(x=>x.date?.startsWith(cmonth)).map(x=><div className="event" key={x.id}><CalendarDays size={20}/><div><strong>{x.name}</strong><small>{x.date} · {x.category}</small></div><b>{money(x.amount)}</b>{actions('events',x)}</div>)}</section></div>}
 {page==='Laporan'&&<><div className="mini-grid card">{info('Pemasukan',income,'income')}{info('Pengeluaran',expense,'expense')}{info('Arus kas bersih',income-expense,income-expense>=0?'income':'expense')}{info('Kekayaan bersih',net)}</div><div className="module-grid"><section className="card">{cardHead('Ringkasan kategori',monthLabel)}{breakdown.map(x=><div className="report-row" key={x.name}><div><span>{x.name}</span><b>{money(x.amount)}</b></div><div className="progress"><div style={{width:x.amount/(expense||1)*100+'%',background:x.color}}/></div></div>)}</section><section className="card">{cardHead('Ekspor laporan','Unduh seluruh transaksi')}<button className="btn primary" onClick={exportCsv}><Download size={17}/> Ekspor CSV</button><p className="note">CSV dapat dibuka dengan Excel atau Google Sheets.</p></section></div></>}
 {page==='Simulasi'&&<div className="module-grid"><section className="card">{cardHead('What-if simulator','Uji dampak pembelian terhadap saldo aman')}<label>Rencana pengeluaran<input type="number" min="0" value={sim} onChange={e=>setSim(Math.max(0,Number(e.target.value)))}/></label><input type="range" min="0" max={Math.max(10000000,safe)} step="100000" value={sim} onChange={e=>setSim(Number(e.target.value))}/><div className="mini-grid">{info('Dana aman saat ini',safe)}{info('Sisa dana aman',safe-sim)}</div><p className={'note '+(safe-sim<0?'warning':'')}>{safe-sim>=0?'Pembelian berada dalam batas estimasi dana aman.':'Pembelian melebihi estimasi dana aman.'} Ini simulasi, tidak memindahkan uang.</p></section><section className="card">{cardHead('Pembagian gaji','Alokasi tabungan dari pemasukan')}<label>Gaji bulanan<input type="number" min="0" value={salary} onChange={e=>setSalary(Math.max(0,+e.target.value))}/></label><label>Persentase tabungan: {alloc}%<input type="range" min="0" max="100" value={alloc} onChange={e=>setAlloc(+e.target.value)}/></label><div className="mini-grid">{info('Alokasi tabungan',salary*alloc/100)}{info('Sisa kebutuhan',salary*(100-alloc)/100)}</div><p className="note">Alokasi bersifat simulasi virtual.</p></section><section className="card">{cardHead('Proyeksi saldo 30 hari','Estimasi sederhana dengan pola bulan ini')}{info('Estimasi saldo',total+income-expense-upcoming)}<p className="note">Mengasumsikan arus kas bulan ini berulang dan jadwal mendatang dibayar; bukan prediksi pasti.</p></section><section className="card">{cardHead('Dana bertahan','Estimasi tanpa pemasukan')}<h2>{expense>0?(Math.max(0,total-debt)/expense).toFixed(1)+' bulan':'Belum tersedia'}</h2><p className="note">Berdasarkan pengeluaran periode dan saldo setelah utang.</p></section></div>}
 {page==='Insight'&&<div className="module-grid"><section className="card"><div className="insight-icon"><Sparkles size={25}/></div>{cardHead('Analisis otomatis','Berbasis aturan dan transaksi tercatat')}<p>{insightText}</p><p>Rasio tabungan terhadap saldo: {total>0?Math.round(saved/total*100):0}%.</p><p>Skor indikator: {score}/100 (bukan penilaian profesional).</p><h3>Money leak detector</h3>{breakdown.filter(x=>data.budgets.some(b=>b.name===x.name&&x.amount>b.amount)).map(x=><p className="warning" key={x.name}>{x.name} melebihi anggaran.</p>)}<hr className="ai-divider"/><h3><Sparkles size={17}/> Analisis cerdas Finora</h3><p className="note">Hanya kategori umum, rasio dalam persen, dan skor dikirim saat tombol ditekan. Nama, foto struk, email, rekening dan nominal asli tidak dikirim. Maksimal 5 analisis/akun/hari.</p>{!cloudUser?<button className="btn" onClick={()=>{setOnboard(false);setShowLogin(true)}}>Login untuk menggunakan AI</button>:<button className="btn primary" disabled={!aiConfigured||aiBusy} onClick={runInsight}><Sparkles size={17}/>{aiBusy?'Menganalisis...':'Kirim ringkasan & analisis AI'}</button>}{!aiConfigured&&<p className="note">Analisis cerdas belum tersedia saat ini. Ringkasan otomatis tetap tersedia.</p>}{aiError&&<p className="warning" role="alert">{aiError}</p>}{aiAnswer&&<div className="ai-answer" role="status"><InsightAnswer text={aiAnswer}/><p className="note">Saran AI dapat keliru. Periksa kembali sebelum bertindak.</p></div>}</section></div>}
 {page==='Akun'&&<><AccountPage key={cloudUser.id} email={cloudUser.email} displayName={cloudUser.displayName} onNameChange={displayName=>setCloudUser(u=>u?{...u,displayName}:u)} dark={dark} hidden={hidden} onDark={()=>setDark(!dark)} onHidden={()=>setHidden(!hidden)} unread={unreadNotifications} onNotifications={()=>navigate('Notifications')} onLogout={()=>cloudAction('logout')} onReload={loadCloud} onSave={saveCloud} onExport={()=>{const url=URL.createObjectURL(new Blob([JSON.stringify({version:1,exportedAt:new Date().toISOString(),data},null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='finora-data-'+today()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}} busy={cloudBusy} dirty={dirty} saveFailure={saveFailure} message={cloudMsg}/><section className="card account-panel"><h3>Pemulihan perubahan lokal</h3><p className="note">Gunakan file pemulihan yang diunduh saat terjadi kegagalan simpan. File berisi catatan pribadi; simpan di tempat aman.</p><button type="button" className="btn" disabled={dirty||cloudBusy} onClick={()=>recoveryInput.current?.click()}><Download size={16}/> Pilih file pemulihan</button><input ref={recoveryInput} hidden type="file" accept=".json,application/json" disabled={dirty||cloudBusy} onChange={e=>{const file=e.target.files?.[0];e.target.value='';if(file)void restoreDraft(file)}}/>{recoveryMessage&&<p role="status">{recoveryMessage}</p>}</section></> }
 </div></main>
 <nav className="bottom-nav" aria-label="Navigasi utama">{([['Overview','Beranda',Home],['Transaksi','Transaksi',ReceiptText],['Scan','Scan',ScanLine],['Rekening','Rekening',Wallet],['Akun','Akun',UserRound]] as const).map(([key,label,I])=><button key={key} className={(page===key||(key==='Akun'&&page==='Notifications')?'active ':'')+(key==='Scan'?'scan-tab':'')} aria-current={page===key||(key==='Akun'&&page==='Notifications')?'page':undefined} onClick={()=>navigate(key)}><span><I size={key==='Scan'?29:22}/></span><small>{label}</small></button>)}</nav>
 {modal&&<div className="modal-backdrop" onClick={()=>setModal(null)}><div className="modal" onClick={e=>e.stopPropagation()}><div className="card-head"><div><h2>{edit?'Edit':'Tambah'} {({tx:'transaksi',accounts:'rekening',goals:'target tabungan',budgets:'anggaran',debts:'utang / piutang',assets:'aset',events:'jadwal',wish:'wishlist'} as any)[modal]}</h2><p>Lengkapi detail di bawah ini.</p></div><button className="icon-btn" onClick={()=>setModal(null)}><X/></button></div><form onSubmit={e=>{e.preventDefault();save()}}>{modal==='tx'&&<div className="segmented">{['expense','income','transfer'].map(t=><button type="button" key={t} className={form.type===t?'selected':''} onClick={()=>{change('type',t);change('category',t==='income'?'Gaji':t==='transfer'?'Transfer':categories[0])}}>{t==='expense'?'Pengeluaran':t==='income'?'Pemasukan':'Transfer'}</button>)}</div>}
 {modal==='budgets'?<label>Kategori<select value={form.name} onChange={e=>change('name',e.target.value)}><option value="">Pilih kategori</option>{categories.map(c=><option key={c}>{c}</option>)}</select></label>:<label>Nama<input required placeholder="Contoh: Belanja bulanan" value={form.name} onChange={e=>change('name',e.target.value)}/></label>}
 {modal==='accounts'?<><label>Jenis rekening<select value={form.type} onChange={e=>change('type',e.target.value)}><option>Bank</option><option>E-wallet</option><option>Cash</option></select></label><label>{edit?'Saldo sebelum transaksi (Rp)':'Dana awal rekening (Rp)'}<input type="number" min="0" step="1" value={form.initial} onChange={e=>change('initial',e.target.value)}/></label>{Number(form.initial)>0&&<><label>Catat dana awal sebagai<select value={form.fundingMode||'opening'} onChange={e=>change('fundingMode',e.target.value)}><option value="income">Pemasukan (uang baru masuk)</option><option value="opening">Saldo awal (uang sudah dimiliki)</option></select></label>{form.fundingMode==='income'?<><label>Tanggal pemasukan<input required type="date" value={form.fundingDate||today()} max={day} onChange={e=>change('fundingDate',e.target.value)}/></label><p className="note">Nominal ini masuk ke riwayat transaksi dan laporan pemasukan pada tanggal terpilih. Saldo rekening hanya bertambah sekali.</p></>:<p className="note">Saldo awal menambah total saldo saja, bukan pemasukan. Jika uang berasal dari rekening Finora lain, gunakan fitur Transfer.</p>}</>}{edit&&<p className="note">Untuk mencatat uang baru setelah rekening dibuat, gunakan Transaksi. Pengubahan saldo sebelum transaksi tidak mengubah transaksi lama.</p>}</>:<label>{modal==='goals'?'Dana terkumpul':'Nominal (Rp)'}<input required type="number" min={modal==='goals'?0:1} value={form.amount} onChange={e=>change('amount',e.target.value)}/></label>}
 {modal==='tx'&&<><label>Rincian pembelian<textarea maxLength={500} rows={2} placeholder="Contoh: Tortilla, air mineral" value={form.detail||''} onChange={e=>change('detail',e.target.value)}/></label><label>Rekening<select value={form.account} onChange={e=>change('account',e.target.value)}><option value="">Pilih rekening</option>{data.accounts.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select></label>{form.type==='transfer'?<label>Rekening tujuan<select value={form.to} onChange={e=>change('to',e.target.value)}><option value="">Pilih tujuan</option>{data.accounts.filter(a=>a.id!==form.account).map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select></label>:<label>Kategori<select value={form.category} onChange={e=>change('category',e.target.value)}>{(form.type==='income'?['Gaji','Bonus','Freelance','Usaha','Lainnya']:categories).map(c=><option key={c}>{c}</option>)}</select></label>}</>}
 {modal==='goals'&&<><label>Target total (Rp)<input required type="number" min="1" value={form.target} onChange={e=>change('target',e.target.value)}/></label><GoalPicker value={form.category} onChange={v=>change('category',v)}/></>}
 {modal==='debts'&&<label>Jenis<select value={form.category} onChange={e=>change('category',e.target.value)}><option>Utang</option><option>Piutang</option></select></label>}
 {modal==='assets'&&<label>Jenis aset<input value={form.category} onChange={e=>change('category',e.target.value)} placeholder="Investasi, properti, kendaraan"/></label>}
 {modal==='events'&&<label>Jenis<select value={form.category} onChange={e=>change('category',e.target.value)}><option>Tagihan</option><option>Langganan</option></select></label>}
 {['tx','debts','events','wish'].includes(modal)&&<label>Tanggal<input required type="date" max={modal==='tx'?day:undefined} value={form.date} onChange={e=>change('date',e.target.value)}/></label>}
 {err&&<p className="warning">{err}</p>}<div className="modal-actions">{modal==='tx'&&edit&&<button type="button" className="btn delete-tx" onClick={()=>remove('tx',edit.id)}><Trash2 size={15}/> Hapus</button>}<button type="button" className="btn" onClick={()=>setModal(null)}>Batal</button><button type="submit" className="btn primary"><Check size={17}/> Simpan</button></div></form></div></div>}
 {toast&&<div className="toast"><Check size={20}/>{toast}</div>}
 {feedback&&<ActionFeedback notice={feedback}/>}
 </div>
}
export default App;





