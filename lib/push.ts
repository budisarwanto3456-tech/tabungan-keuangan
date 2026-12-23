// VAPID (RFC 8292) and optional encrypted Web Push (RFC 8291).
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
export type PushMessage={title:string;body:string;tag:string};
export type PushDetail={p256dh:string;auth:string;message:PushMessage};
export function validPushKeys(value:any):value is {p256dh:string;auth:string}{
 return !!value&&typeof value.p256dh==='string'&&typeof value.auth==='string'&&/^[A-Za-z0-9_-]{87}$/.test(value.p256dh)&&/^[A-Za-z0-9_-]{22}$/.test(value.auth)&&bytes(value.p256dh)[0]===4;
}
const join=(...parts:Uint8Array[])=>{const result=new Uint8Array(parts.reduce((n,p)=>n+p.length,0));let i=0;for(const p of parts){result.set(p,i);i+=p.length}return result};
const utf8=(s:string)=>new TextEncoder().encode(s);
async function hkdf(input:BufferSource,salt:BufferSource,info:BufferSource,length:number){
 const key=await crypto.subtle.importKey('raw',input,'HKDF',false,['deriveBits']);
 return new Uint8Array(await crypto.subtle.deriveBits({name:'HKDF',hash:'SHA-256',salt,info},key,length*8));
}
export async function encryptPush(detail:PushDetail){
 if(!validPushKeys(detail))throw new Error('Invalid push subscription keys');
 const receiver=bytes(detail.p256dh),auth=bytes(detail.auth);
 const ua=await crypto.subtle.importKey('raw',receiver,{name:'ECDH',namedCurve:'P-256'},false,[]);
 const pair=await crypto.subtle.generateKey({name:'ECDH',namedCurve:'P-256'},true,['deriveBits']);
 const sender=new Uint8Array(await crypto.subtle.exportKey('raw',pair.publicKey));
 const shared=await crypto.subtle.deriveBits({name:'ECDH',public:ua},pair.privateKey,256);
 const ikm=await hkdf(shared,auth,join(utf8('WebPush: info\0'),receiver,sender),32);
 const salt=crypto.getRandomValues(new Uint8Array(16));
 const cek=await hkdf(ikm,salt,utf8('Content-Encoding: aes128gcm\0'),16);
 const nonce=await hkdf(ikm,salt,utf8('Content-Encoding: nonce\0'),12);
 const key=await crypto.subtle.importKey('raw',cek,'AES-GCM',false,['encrypt']);
 const m=detail.message;
 const plain=utf8(JSON.stringify({title:m.title.slice(0,100),body:m.body.slice(0,500),tag:m.tag.slice(0,200)}));
 if(plain.length>3993)throw new Error('Push content too large');
 const cipher=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv:nonce},key,join(plain,Uint8Array.of(2))));
 const header=new Uint8Array(5);new DataView(header.buffer).setUint32(0,4096);header[4]=sender.length;
 return join(salt,header,sender,cipher);
}
export async function sendPush(endpoint:string,keys:{public_key:string;private_key:string},origin:string,detail?:PushDetail){
 let authorization:string;
 try{authorization=await vapidAuthorization(endpoint,keys,origin)}catch{return {accepted:false,expired:false,status:0,reason:'key' as const}}
 // Workers before 2026-12-22 reject redirect:"error" before sending.
 // Manual mode never follows redirects or forwards VAPID credentials; any 3xx is a failure.
 let payload=new Uint8Array(0);
 if(detail){try{payload=await encryptPush(detail)}catch{return {accepted:false,expired:false,status:0,reason:'encryption' as const}}}
 try{
  const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),8000);
  try{const r=await fetch(endpoint,{method:'POST',headers:{Authorization:authorization,TTL:'3600',Urgency:'normal',...(detail?{'Content-Encoding':'aes128gcm','Content-Type':'application/octet-stream'}:{})},body:payload,redirect:'manual',signal:controller.signal});
   return {accepted:r.ok,expired:r.status===404||r.status===410,status:r.status,reason:r.ok?'accepted':'provider'};
  }finally{clearTimeout(timer)}
 }catch{return {accepted:false,expired:false,status:0,reason:'network' as const}}
}
