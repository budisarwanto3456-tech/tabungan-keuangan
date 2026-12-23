// VAPID-only, payload-less Web Push (RFC 8292). The OS message is intentionally
// generic; private finance information remains in the authenticated inbox.
type Query = (sql:string,params?:any[])=>Promise<any[]>;
export const b64url=(b:ArrayBuffer|ArrayBufferView)=>Buffer.from(b instanceof ArrayBuffer?new Uint8Array(b):new Uint8Array(b.buffer,b.byteOffset,b.byteLength)).toString('base64url');
const bytes=(s:string)=>new Uint8Array(Buffer.from(s,'base64url'));
export function pushEndpoint(value:unknown):value is string{
 if(typeof value!=='string'||value.length>2048)return false;
 try{const u=new URL(value);const h=u.hostname;return u.protocol==='https:'&&(!u.port||u.port==='443')&&!u.username&&!u.password&&!u.hash&&(
 h==='fcm.googleapis.com'||h==='android.googleapis.com'||h==='updates.push.services.mozilla.com'||h==='web.push.apple.com'||h.endsWith('.push.apple.com')||h==='wns.windows.com'||h.endsWith('.notify.windows.com'))&&u.pathname.length>1}catch{return false}
}
export async function vapidKeys(query:Query,create=false){
 let [keys]=await query('SELECT public_key, private_key FROM finora_push_keys WHERE id=1');
 if(!keys&&create){
  const pair=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify']);
  const pub=b64url(await crypto.subtle.exportKey('raw',pair.publicKey)),priv=b64url(await crypto.subtle.exportKey('pkcs8',pair.privateKey));
  await query('INSERT INTO finora_push_keys(id,public_key,private_key) VALUES(1,$1,$2) ON CONFLICT(id) DO NOTHING',[pub,priv]);
  [keys]=await query('SELECT public_key, private_key FROM finora_push_keys WHERE id=1');
 }
 return keys as {public_key:string;private_key:string}|undefined;
}
export async function vapidAuthorization(endpoint:string,keys:{public_key:string;private_key:string},origin:string){
 if(!pushEndpoint(endpoint))throw new Error('Endpoint push tidak didukung');
 const part=(x:unknown)=>Buffer.from(JSON.stringify(x)).toString('base64url');
 const token=part({typ:'JWT',alg:'ES256'})+'.'+part({aud:new URL(endpoint).origin,exp:Math.floor(Date.now()/1000)+3600,sub:origin});
 const key=await crypto.subtle.importKey('pkcs8',bytes(keys.private_key),{name:'ECDSA',namedCurve:'P-256'},false,['sign']);
 const sig=await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},key,new TextEncoder().encode(token));
 return 'vapid t='+token+'.'+b64url(sig)+', k='+keys.public_key;
}
export async function sendPush(endpoint:string,keys:{public_key:string;private_key:string},origin:string){
 let authorization:string;
 try{authorization=await vapidAuthorization(endpoint,keys,origin)}catch{return {accepted:false,expired:false,status:0,reason:'key' as const}}
 // Workers before 2026-12-22 reject redirect:"error" before sending.
 // Manual mode never follows redirects or forwards VAPID credentials; any 3xx is a failure.
 // Fixed-length empty body lets the Worker set Content-Length.
 try{
  const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),8000);
  try{const r=await fetch(endpoint,{method:'POST',headers:{Authorization:authorization,TTL:'3600',Urgency:'normal'},body:new Uint8Array(0),redirect:'manual',signal:controller.signal});
   return {accepted:r.ok,expired:r.status===404||r.status===410,status:r.status,reason:r.ok?'accepted':'provider'};
  }finally{clearTimeout(timer)}
 }catch{return {accepted:false,expired:false,status:0,reason:'network' as const}}
}
