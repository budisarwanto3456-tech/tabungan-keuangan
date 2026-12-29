export const preferenceLabels={
 due:'Tagihan & langganan',debts:'Utang & piutang',goals:'Target tabungan',budget:'Peringatan anggaran',
 safe:'Safe to Spend',income:'Pemasukan baru',expense:'Pengeluaran baru',overspend:'Pengeluaran berlebihan',daily:'Pengingat pencatatan',weekly:'Ringkasan mingguan',monthly:'Laporan bulanan',payday:'Pengingat gajian'
} as const;
export type PrefKey=keyof typeof preferenceLabels;
export type Preferences=Record<PrefKey,boolean>;
export const defaults:Preferences={due:true,debts:true,goals:true,budget:true,safe:true,income:true,expense:true,overspend:true,daily:false,weekly:true,monthly:true,payday:false};
export function normalizePrefs(value:unknown):Preferences {const v=value&&typeof value==='object'?value as Record<string,unknown>:{};return Object.fromEntries(Object.keys(defaults).map(k=>[k,typeof v[k]==='boolean'?v[k]:defaults[k as PrefKey]])) as Preferences}
export type NotificationItem={event_key:string;kind:PrefKey|'test';title:string;body:string;created_at?:string;read_at?:string|null};
type RecordItem={id:string;name:string;amount:number;initial?:number;target?:number;category?:string;date?:string;type?:string;account?:string;to?:string};
type Workspace=Record<string,RecordItem[]>;
export const jakartaDay=(now=new Date())=>new Date(now.getTime()+7*3600000).toISOString().slice(0,10);
const dayDiff=(a:string,b:string)=>(Date.parse(a+'T00:00:00Z')-Date.parse(b+'T00:00:00Z'))/86400000;
const rp=(n:number)=>'Rp'+Math.round(n).toLocaleString('id-ID');
const amount=(r:RecordItem)=>Number.isFinite(r.amount)?r.amount:0;
export function notificationRules(workspace:Workspace,preferences:Preferences,day:string):NotificationItem[]{
 const out:NotificationItem[]=[];const get=(k:string)=>workspace[k]||[];const month=day.slice(0,7);const posted=get('tx').filter(t=>!t.date||t.date<=day);const current=posted.filter(t=>t.date?.startsWith(month));const expense=current.filter(t=>t.type==='expense').reduce((s,t)=>s+amount(t),0);const income=current.filter(t=>t.type==='income').reduce((s,t)=>s+amount(t),0);
 const push=(kind:PrefKey,key:string,title:string,body:string)=>{if(preferences[kind])out.push({event_key:kind+':'+key,kind,title,body})};
 for(const [module,kind] of [['events','due'],['debts','debts']] as const){for(const r of get(module)){if(!r.date||!/^\d{4}-\d{2}-\d{2}$/.test(r.date))continue;const d=dayDiff(r.date,day);if([0,1,3,7].includes(d))push(kind,r.id+':'+r.date+':'+d,d===0?'Jatuh tempo hari ini':'Pengingat H-'+d,r.name+' · '+rp(amount(r))+' · '+r.date)}}
 for(const r of get('goals')){if(!r.target||r.target<=0)continue;const p=amount(r)/r.target*100;const tier=[100,75,50,25].find(n=>p>=n);if(tier)push('goals',r.id+':'+r.target+':'+tier,'Target tabungan '+tier+'% tercapai',r.name+' · '+rp(amount(r))+' dari '+rp(r.target))}
 for(const r of get('budgets')){const spent=current.filter(t=>t.type==='expense'&&t.category===r.name).reduce((s,t)=>s+amount(t),0);if(r.amount>0&&spent>=r.amount*.8){const tier=spent>=r.amount?100:80;push('budget',r.id+':'+month+':'+tier,tier===100?'Batas anggaran terlampaui':'Anggaran mencapai 80%',r.name+' · '+rp(spent)+' dari '+rp(r.amount))}}
 if(income>0&&expense>=income*.8){const tier=expense>=income?100:80;push('overspend',month+':'+tier,tier===100?'Pengeluaran mencapai atau melebihi pemasukan':'Pengeluaran mencapai 80% pemasukan','Bulan ini: '+rp(expense)+' keluar dari '+rp(income)+' pemasukan tercatat.') }
 const balance=get('accounts').reduce((s,r)=>s+(r.initial||0),0)+posted.reduce((s,t)=>s+(t.type==='income'?amount(t):t.type==='expense'?-amount(t):0),0);
 const reserved=get('goals').reduce((s,r)=>s+amount(r),0)+get('debts').filter(r=>r.category==='Utang').reduce((s,r)=>s+amount(r),0)+get('events').filter(r=>r.date&&r.date>=day).reduce((s,r)=>s+amount(r),0);
 const safe=Math.max(0,balance-reserved);
 if(get('accounts').length&&safe<=Math.max(0,balance*.1))push('safe',day,'Dana aman menipis','Estimasi Safe to Spend: '+rp(safe)+'. Periksa tagihan dan target.');
 if(!get('tx').some(t=>t.date===day))push('daily',day,'Sudah catat keuangan hari ini?','Catat transaksi terbaru agar ringkasan tetap akurat.');
 const weekday=new Date(day+'T00:00:00Z').getUTCDay();
 if(weekday===1){const start=new Date(Date.parse(day+'T00:00:00Z')-7*86400000).toISOString().slice(0,10);const end=new Date(Date.parse(day+'T00:00:00Z')-86400000).toISOString().slice(0,10);const week=posted.filter(t=>t.date&&t.date>=start&&t.date<=end);const inc=week.filter(t=>t.type==='income').reduce((s,t)=>s+amount(t),0);const out=week.filter(t=>t.type==='expense').reduce((s,t)=>s+amount(t),0);push('weekly',day,'Ringkasan minggu lalu',start+' – '+end+' · Pemasukan '+rp(inc)+' · pengeluaran '+rp(out)+'. Buka laporan untuk detail.')}
 if(day.endsWith('-01')){push('monthly',month,'Bulan baru, rencana baru','Tinjau laporan bulan sebelumnya dan anggaran bulan ini.');push('payday',month,'Pengingat gajian','Jika sudah menerima gaji, catat pemasukan dan alokasikan tabungan.')}
 return out.slice(0,50)
}

/** New IDs only: no flood on enable, edits, or transfers. Database PK deduplicates retries. */
export function transactionNotifications(previous:Workspace,next:Workspace,prefs:Preferences):NotificationItem[]{
 const before=new Set((previous.tx||[]).map(t=>t.id));
 const accounts=new Map((next.accounts||[]).map(a=>[a.id,a.name]));
 return (next.tx||[]).filter(t=>!before.has(t.id)&&t.amount>0&&(t.type==='income'||t.type==='expense')&&prefs[t.type]).map(t=>({event_key:t.type+':'+t.id,kind:t.type as 'income'|'expense',title:t.type==='income'?'Pemasukan baru':'Pengeluaran baru',body:t.name+' · '+rp(t.amount)+' · '+(t.type==='income'?'Ke ':'Dari ')+(accounts.get(t.account||'')||'rekening')+(t.date?' · '+t.date:'')}));
}

