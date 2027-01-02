export async function familyNotificationApi(familyId:string,body?:{action:'read';all?:boolean;key?:string}){
 const r=await fetch('/api/family-notifications?familyId='+encodeURIComponent(familyId),{method:body?'POST':'GET',cache:'no-store',headers:body?{'Content-Type':'application/json'}:undefined,body:body?JSON.stringify(body):undefined});
 const x=await r.json();if(!r.ok)throw new Error(x.error||'Notifikasi keluarga tidak tersedia.');return x;
}
