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
