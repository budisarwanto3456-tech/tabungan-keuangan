// Shared financial invariants for both UI and workspace API. No database dependency.
export const MODULE_KEYS=['accounts','tx','goals','budgets','debts','assets','events','wish'] as const;
export const EXPENSE_CATEGORIES=['Makanan & Minuman','Transportasi','Belanja','Tagihan','Kesehatan','Hiburan','Pendidikan','Lainnya'] as const;
const INCOME_CATEGORIES=['Gaji','Bonus','Freelance','Usaha','Lainnya'];
const LIMIT=100_000_000_000_000;
type Row=Record<string,any>;
type Workspace=Record<(typeof MODULE_KEYS)[number],Row[]>;
const object=(v:any):v is Row=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const str=(v:any,max=200)=>typeof v==='string'&&v.trim().length>0&&v.length<=max;
const money=(v:any,min=0)=>Number.isSafeInteger(v)&&v>=min&&v<=LIMIT;
export function validDate(v:any):boolean{
 if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v))return false;
 const d=new Date(v+'T00:00:00Z');
 return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===v;
}
export function canonical(v:any):string{
 if(v===null||typeof v!=='object')return JSON.stringify(v)??'null';
 if(Array.isArray(v))return '['+v.map(canonical).join(',')+']';
 return '{'+Object.keys(v).filter(k=>v[k]!==undefined).sort().map(k=>JSON.stringify(k)+':'+canonical(v[k])).join(',')+'}';
}
export const sameRecord=(a:any,b:any)=>canonical(a)===canonical(b);
export const financialDay=(now=new Date())=>new Date(now.getTime()+7*3600000).toISOString().slice(0,10);
export function balances(data:Workspace,asOf=financialDay()):Map<string,number>{
 const result=new Map<string,number>(data.accounts.map(a=>[a.id,a.initial]));
 for(const t of data.tx){
  if(t.date>asOf)continue;
  if(result.has(t.account))result.set(t.account,result.get(t.account)!+(t.type==='income'?t.amount:-t.amount));
  if(t.type==='transfer'&&result.has(t.to))result.set(t.to,result.get(t.to)!+t.amount);
 }
 return result;
}
/** Opening money is represented once: either opening balance, or an income record. */
export function fundAccount<T extends {id:string;name:string;initial:number}>(account:T,mode:'opening'|'income',transactionId:string,date:string){
 if(mode!=='income'||!money(account.initial,1))return {account,transaction:undefined};
 return {account:{...account,initial:0},transaction:{id:transactionId,name:('Dana awal '+account.name).slice(0,200),type:'income' as const,amount:account.initial,account:account.id,category:'Lainnya',date}};
}
export const isFamilyMovement=(id:unknown)=>typeof id==='string'&&id.startsWith('family:');
export function validateWorkspace(data:any,previous?:Workspace,asOf=financialDay(),allowFamilyMovement=false):string|null{
 if(!object(data))return 'Data tidak valid.';
 const ws=data as Workspace;
 const ids=new Map<string,Set<string>>();
 for(const k of MODULE_KEYS){
  const list=ws[k];if(!Array.isArray(list)||list.length>5000)return 'Jumlah catatan tidak valid.';
  const seen=new Set<string>();ids.set(k,seen);
  const old=new Map((previous?.[k]||[]).map(x=>[x.id,x]));
  let sum=0;
  for(const x of list){
   if(!object(x)||!str(x.id,128)||seen.has(x.id)||!str(x.name))return 'Nama atau ID catatan tidak valid.';
   seen.add(x.id);
   const unchanged=old.has(x.id)&&sameRecord(x,old.get(x.id));
   if(k==='tx'&&isFamilyMovement(x.id)&&!unchanged&&(old.has(x.id)||!allowFamilyMovement))return 'Transaksi keluarga hanya dapat dicatat melalui menu Tabungan keluarga.';
   // Existing legacy records may be left untouched while fixing other records.
   // New and changed records must meet the current validation contract.
   if(k==='accounts'){
    if(!money(x.initial)&&!unchanged)return 'Saldo awal harus berupa Rupiah bulat, minimal nol.';
    if(!unchanged&&(!['Bank','E-wallet','Cash'].includes(x.type)||!str(x.color,30)))return 'Jenis atau warna rekening tidak valid.';
    sum+=x.initial;
   }else{
    if(!money(x.amount,k==='goals'?0:1)&&!unchanged)return 'Nominal harus berupa Rupiah bulat dalam batas yang diizinkan.';
    sum+=x.amount;
   }
   if(unchanged)continue;
   if(k==='tx'){
    if(x.time!==undefined&&(typeof x.time!=='string'||!/^([01]\d|2[0-3]):[0-5]\d:[0-5]\d$/.test(x.time)))return 'Jam transaksi tidak valid.';
    if([x.dateSource,x.timeSource].some(v=>v!==undefined&&!['receipt','scan'].includes(v)))return 'Sumber waktu transaksi tidak valid.';
    if(x.detail!==undefined&&x.detail!==''&&!str(x.detail,500))return 'Rincian transaksi maksimal 500 karakter.';
    if(!['income','expense','transfer'].includes(x.type)||!validDate(x.date))return 'Jenis atau tanggal transaksi tidak valid.';
    if(x.date>asOf)return 'Tanggal transaksi tidak boleh melebihi hari ini (WIB). Gunakan Kalender untuk rencana pembayaran.';
    if(x.type==='expense'&&!EXPENSE_CATEGORIES.includes(x.category))return 'Kategori pengeluaran tidak valid.';
    if(x.type==='income'&&!INCOME_CATEGORIES.includes(x.category))return 'Kategori pemasukan tidak valid.';
    if(x.type==='transfer'&&x.category!=='Transfer')return 'Kategori transfer tidak valid.';
   }
   if(k==='goals'&&(!money(x.target,1)||x.target<x.amount))return 'Target tabungan harus minimal sebesar dana terkumpul.';
   if(k==='budgets'&&!EXPENSE_CATEGORIES.includes(x.name))return 'Kategori anggaran tidak valid.';
   if(k==='debts'&&!['Utang','Piutang'].includes(x.category))return 'Jenis utang atau piutang tidak valid.';
   if(k==='events'&&!['Tagihan','Langganan'].includes(x.category))return 'Jenis jadwal tidak valid.';
   if(['debts','events','wish'].includes(k)&&!validDate(x.date))return 'Tanggal catatan tidak valid.';
   if(x.category!==undefined&&x.category!==''&&!str(x.category))return 'Kategori tidak valid.';
  }
  if(k==='tx'&&[...old.keys()].some(id=>isFamilyMovement(id)&&!seen.has(id)))return 'Transaksi keluarga tidak dapat dihapus dari transaksi pribadi.';
  if(!Number.isFinite(sum)||Math.abs(sum)>LIMIT)return 'Jumlah nominal seluruh catatan melebihi batas.';
 }
 const accountIds=ids.get('accounts')!;
 if(ws.tx.some(t=>!accountIds.has(t.account)||(t.type==='transfer'&&(t.to===t.account||!accountIds.has(t.to)))))return 'Rekening transaksi atau tujuan transfer tidak valid.';
 const names=new Set<string>();
 for(const b of ws.budgets){if(names.has(b.name))return 'Kategori ini sudah memiliki anggaran.';names.add(b.name)}
 const next=balances(ws,asOf),before=previous?balances(previous,asOf):new Map<string,number>();
 for(const a of ws.accounts){
  const n=next.get(a.id)!;
  if(!Number.isFinite(n)||Math.abs(n)>LIMIT)return 'Saldo rekening melebihi batas.';
  // Existing deficits can be repaired without blocking unrelated operations; never worsen them.
  if(n<Math.min(0,before.get(a.id)||0))return 'Saldo rekening "'+a.name+'" tidak mencukupi setelah perubahan.';
 }
 const allocation=(d:Workspace)=>d.goals.reduce((s,x)=>s+x.amount,0);
 const total=[...next.values()].reduce((s,n)=>s+n,0);
 if(!Number.isFinite(total)||Math.abs(total)>LIMIT)return 'Total saldo melebihi batas.';
 if(allocation(ws)>(previous?allocation(previous):0)&&allocation(ws)>Math.max(0,total))return 'Alokasi tabungan melebihi total saldo.';
 return null;
}
// Merge only independent record-level edits. Any concurrent edit to the same
// record is a conflict, except identical outcomes. Preserve remote order first.
export function mergeWorkspace<T>(base:T,local:T,remote:T,asOf=financialDay()):T|null{
 const b=base as Workspace,l=local as Workspace,r=remote as Workspace;
 const merged:Row={};
 for(const k of MODULE_KEYS){
  const maps=[b,l,r].map(w=>new Map(w[k].map(x=>[x.id,x])));
  const [bm,lm,rm]=maps;
  const ordered=new Set([...rm.keys(),...lm.keys(),...bm.keys()]);
  const list:Row[]=[];
  for(const id of ordered){
   const before=bm.get(id),ours=lm.get(id),theirs=rm.get(id);
   const localChanged=!sameRecord(before,ours),remoteChanged=!sameRecord(before,theirs);
   if(localChanged&&remoteChanged&&!sameRecord(ours,theirs))return null;
   const chosen=localChanged?ours:theirs;
   if(chosen!==undefined)list.push(chosen);
  }
  merged[k]=list;
 }
 return validateWorkspace(merged,r,asOf)?null:merged as T;
}

// A confirmation describes only transactions in the acknowledged save, not a
// later local draft or unrelated changes from another device.
export type ActionNotice={kind:'success'|'error'|'deleted'|'info';title:string;detail?:string;amount?:number};
type NoticeTransaction={id:string;name:string;type:'income'|'expense'|'transfer';amount:number};
export function transactionNotice(previous:readonly NoticeTransaction[],saved:readonly NoticeTransaction[]):ActionNotice|null{
 const before=new Map(previous.map(t=>[t.id,t]));
 const after=new Map(saved.map(t=>[t.id,t]));
 const added=saved.filter(t=>!before.has(t.id));
 const edited=saved.filter(t=>before.has(t.id)&&!sameRecord(before.get(t.id),t));
 const removed=previous.filter(t=>!after.has(t.id));
 const count=added.length+edited.length+removed.length;
 if(!count)return null;
 if(count>1)return {kind:'success',title:'Transaksi berhasil disimpan',detail:count+' perubahan transaksi dikonfirmasi server.'};
 if(removed.length)return {kind:'deleted',title:'Transaksi berhasil dihapus',detail:removed[0].name};
 const t=added[0]??edited[0];
 const title=edited.length?'Transaksi berhasil diperbarui':t.type==='income'?'Pemasukan berhasil dicatat':t.type==='transfer'?'Transfer berhasil dicatat':'Pengeluaran berhasil dicatat';
 return {kind:'success',title,amount:t.amount,detail:t.name};
}

