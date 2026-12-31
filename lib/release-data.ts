import {sameRecord} from './financial';
// CSV spreadsheet protection and account-bound recovery drafts. No automatic
// persistence of private financial data on the device.
export function csvCell(value:string|number):string {
 const raw=String(value);
 const safe=typeof value==='string'&&/^[\s\uFEFF]*[=+\-@\t\r\n]/u.test(raw)?"'"+raw:raw;
 return '"'+safe.replaceAll('"','""')+'"';
}
export function snapshotConfirmed(sent:string,current:unknown):boolean {
 return sent===JSON.stringify(current);
}
export function recoveryDraft<T>(accountId:string,base:T,local:T){
 return {version:2,kind:'finora-local-recovery',accountId,exportedAt:new Date().toISOString(),base,local};
}
export function parseRecoveryDraft(raw:string,accountId:string):{base:unknown;local:unknown}|null {
 if(raw.length>2_100_000)return null;
 try{
  const x=JSON.parse(raw);
  if(!x||x.version!==2||x.kind!=='finora-local-recovery'||x.accountId!==accountId||!x.base||!x.local)return null;
  return {base:x.base,local:x.local};
 }catch{return null}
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
