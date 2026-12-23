import assert from 'node:assert/strict';
import {build} from 'esbuild';
const {outputFiles}=await build({stdin:{contents:"export * from './lib/notifications'; export * from './lib/push';",resolveDir:process.cwd()},bundle:true,platform:'node',format:'esm',write:false});
const m=await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'));
const p={...m.defaults,daily:true,payday:true};
const ws={accounts:[{id:'a',initial:1000000}],tx:[{type:'expense',amount:850000,category:'Belanja',date:'2026-12-01'}],goals:[{id:'g',name:'Laptop',amount:75000,target:100000}],budgets:[{id:'b',name:'Belanja',amount:1000000}],events:[{id:'e',name:'Listrik',amount:100000,date:'2026-12-02'}],debts:[{id:'d',name:'Cicilan',amount:10000,date:'2026-12-01',category:'Utang'}]};
const result=m.notificationRules(ws,p,'2026-12-01');
for(const kind of ['due','debts','goals','budget','safe','monthly','payday'])assert(result.some(x=>x.kind===kind),kind);
assert(result.find(x=>x.kind==='goals').event_key.includes(':75'));
assert(!result.some(x=>x.kind==='daily'));
assert.equal(m.notificationRules(ws,{...p,due:false},'2026-12-01').some(x=>x.kind==='due'),false);
assert.equal(m.jakartaDay(new Date('2026-12-01T18:00:00Z')),'2026-12-02');
assert(!m.pushEndpoint('http://127.0.0.1/admin'));assert(!m.pushEndpoint('https://fcm.googleapis.com.evil.test/test'));assert(!m.pushEndpoint('https://abc@fcm.googleapis.com/x'));assert(m.pushEndpoint('https://fcm.googleapis.com/fcm/send/example'));
const pair=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify']);
const keys={public_key:m.b64url(await crypto.subtle.exportKey('raw',pair.publicKey)),private_key:m.b64url(await crypto.subtle.exportKey('pkcs8',pair.privateKey))};
const authorization=await m.vapidAuthorization('https://fcm.googleapis.com/fcm/send/example',keys,'https://finora.example');
const jwt=authorization.match(/t=([^,]+)/)[1];const [head,claims,sig]=jwt.split('.');
assert.equal(JSON.parse(Buffer.from(claims,'base64url')).aud,'https://fcm.googleapis.com');
assert(await crypto.subtle.verify({name:'ECDSA',hash:'SHA-256'},pair.publicKey,Buffer.from(sig,'base64url'),new TextEncoder().encode(head+'.'+claims)));
console.log('Passed: notification rules, Jakarta date, endpoint validation and VAPID signature');

const incoming={id:'new-income',name:'Gaji',amount:1000000,type:'income',date:'2026-12-23'};
const outgoing={id:'new-expense',name:'Belanja',amount:850000,type:'expense',date:'2026-12-23'};
const transfer={id:'transfer',name:'Pindah dana',amount:400000,type:'transfer',date:'2026-12-23'};
const next={tx:[incoming,outgoing,transfer]};
const changes=m.transactionNotifications({tx:[]},next,m.defaults);
assert.equal(changes.length,2);assert(changes.some(x=>x.kind==='income'));assert(changes.some(x=>x.kind==='expense'));
assert.equal(m.transactionNotifications(next,next,m.defaults).length,0);
assert.equal(m.transactionNotifications({tx:[incoming]},next,{...m.defaults,expense:false}).length,0);
assert(m.notificationRules(next,m.defaults,'2026-12-23').some(x=>x.event_key==='overspend:2026-12:80'));
assert(m.notificationRules({tx:[incoming,{...outgoing,amount:1000000}]},m.defaults,'2026-12-23').some(x=>x.event_key==='overspend:2026-12:100'));
assert(!m.notificationRules({tx:[outgoing]},m.defaults,'2026-12-23').some(x=>x.kind==='overspend'));
assert(!m.notificationRules(next,{...m.defaults,overspend:false},'2026-12-23').some(x=>x.kind==='overspend'));
const originalFetch=globalThis.fetch;
try{
 globalThis.fetch=async(url,options)=>{assert.equal(options.body.byteLength,0);assert.equal(options.redirect,'manual');assert(!Object.hasOwn(options.headers,'Content-Length'));return new Response(null,{status:201})};
 assert.equal((await m.sendPush('https://fcm.googleapis.com/fcm/send/example',keys,'https://finora.example')).accepted,true);
 globalThis.fetch=async()=>new Response(null,{status:302,headers:{Location:'https://example.invalid/'}});
 const redirect=await m.sendPush('https://fcm.googleapis.com/fcm/send/example',keys,'https://finora.example');
 assert.equal(redirect.accepted,false);assert.equal(redirect.expired,false);assert.equal(redirect.status,302);
 globalThis.fetch=async()=>new Response(null,{status:410});
 assert.equal((await m.sendPush('https://fcm.googleapis.com/fcm/send/example',keys,'https://finora.example')).expired,true);
 globalThis.fetch=async()=>{throw new Error('simulated network error')};
 assert.equal((await m.sendPush('https://fcm.googleapis.com/fcm/send/example',keys,'https://finora.example')).reason,'network');
}finally{globalThis.fetch=originalFetch;}
console.log('Passed: new transactions, transfer exclusion, overspending thresholds and push failure handling.');

// Independent receiver implementation, with synthetic transaction data only.
const {createECDH,randomBytes,hkdfSync,createDecipheriv}=await import('node:crypto');
const receiver=createECDH('prime256v1');const ua=receiver.generateKeys();const auth=randomBytes(16);
const message={title:'Pengeluaran baru',body:'Kopi Kenangan · Rp32.000 · Dari BCA',tag:'expense:synthetic'};
const detail={p256dh:ua.toString('base64url'),auth:auth.toString('base64url'),message};
function decrypt(payload){
 const b=Buffer.from(payload),salt=b.subarray(0,16),rs=b.readUInt32BE(16),len=b[20],sender=b.subarray(21,21+len),cipher=b.subarray(21+len);
 assert.equal(rs,4096);assert.equal(len,65);
 const shared=receiver.computeSecret(sender);
 const ikm=hkdfSync('sha256',shared,auth,Buffer.concat([Buffer.from('WebPush: info\0'),ua,sender]),32);
 const key=hkdfSync('sha256',ikm,salt,Buffer.from('Content-Encoding: aes128gcm\0'),16);
 const nonce=hkdfSync('sha256',ikm,salt,Buffer.from('Content-Encoding: nonce\0'),12);
 const decipher=createDecipheriv('aes-128-gcm',key,nonce);decipher.setAuthTag(cipher.subarray(-16));
 const plain=Buffer.concat([decipher.update(cipher.subarray(0,-16)),decipher.final()]);
 assert.equal(plain.at(-1),2);return JSON.parse(plain.subarray(0,-1).toString());
}
const first=await m.encryptPush(detail),second=await m.encryptPush(detail);
assert.deepEqual(decrypt(first),message);assert.notDeepEqual(first,second);
assert(!Buffer.from(first).includes(Buffer.from('Kopi Kenangan')));
try{
 globalThis.fetch=async(url,options)=>{assert.equal(options.headers['Content-Encoding'],'aes128gcm');assert.deepEqual(decrypt(options.body),message);return new Response(null,{status:201})};
 assert((await m.sendPush('https://fcm.googleapis.com/fcm/send/example',keys,'https://finora.example',detail)).accepted);
}finally{globalThis.fetch=originalFetch}
const detailed=m.transactionNotifications({tx:[]},{accounts:[{id:'bca',name:'BCA'}],tx:[{...incoming,account:'bca'},{...outgoing,account:'bca'}]},m.defaults);
assert(detailed[0].body.includes('Ke BCA'));assert(detailed[1].body.includes('Dari BCA'));
console.log('PASS: encrypted Web Push decrypts with independent RFC 8291 receiver; correct account labels.');
