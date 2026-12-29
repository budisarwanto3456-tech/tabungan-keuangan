// Only public, immutable build assets are cached. No accounts, API, HTML,
 // RSC responses, uploads, receipts, OCR workers or private financial data.
const BRAND='finora-brand-v2';
const STATIC='finora-static-v1';
const MAX_STATIC=80;
const BRAND_FILES=['/brand/logo-192.png','/brand/logo-512.png','/offline.html'];
const immutableAsset=url=>!url.search&&/^\/_next\/static\/(?:chunks|css|media)\/(?:[^/]+\/)*[^/]*[a-f0-9]{8,}[^/]*\.(?:js|css|woff2?|ttf|otf)$/i.test(url.pathname);
const storable=r=>r.status===200&&r.type==='basic'&&!r.redirected&&/\bimmutable\b/i.test(r.headers.get('cache-control')||'')&&!/\b(?:private|no-store|no-cache)\b/i.test(r.headers.get('cache-control')||'')&&/^(?:text\/css|(?:application|text)\/(?:javascript|x-javascript)|font\/|application\/(?:font-woff|octet-stream))/i.test(r.headers.get('content-type')||'');
let trimQueue=Promise.resolve();
async function remember(cache,req,response){
 try{
  await cache.put(req,response);
  trimQueue=trimQueue.catch(()=>{}).then(async()=>{const keys=await cache.keys();for(const key of keys.slice(0,Math.max(0,keys.length-MAX_STATIC)))await cache.delete(key)});
  await trimQueue;
 }catch{/* Quota or unavailable cache must never prevent rendering. */}
}
self.addEventListener('install',event=>{event.waitUntil(caches.open(BRAND).then(cache=>cache.addAll(BRAND_FILES)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',event=>event.waitUntil(Promise.all([self.clients.claim(),caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('finora-brand-')&&k!==BRAND||k.startsWith('finora-static-')&&k!==STATIC).map(k=>caches.delete(k))))])));
self.addEventListener('fetch',event=>{
 const req=event.request,url=new URL(req.url);
 if(req.method!=='GET'||url.origin!==self.location.origin||req.headers.has('range')||req.headers.has('RSC'))return;
 if(req.mode==='navigate'){
  event.respondWith(fetch(req,{cache:'no-store'}).catch(async()=>{try{const offline=await (await caches.open(BRAND)).match('/offline.html');if(offline)return offline}catch{}return new Response('Finora memerlukan koneksi internet.',{status:503,headers:{'Content-Type':'text/plain; charset=utf-8'}})}));
  return;
 }
 if(BRAND_FILES.includes(url.pathname)&&!url.search){
  event.respondWith((async()=>{try{const hit=await (await caches.open(BRAND)).match(req);if(hit)return hit}catch{}return fetch(req)})());return;
 }
 if(!immutableAsset(url))return;
 // Register a lifetime promise synchronously; do not block the response on
 // storing the copy, and continue network-only if Cache Storage is unavailable.
 let finish;event.waitUntil(new Promise(resolve=>{finish=resolve}));
 event.respondWith((async()=>{
  let saving=false;
  try{
   let cache;try{cache=await caches.open(STATIC);const hit=await cache.match(req);if(hit)return hit}catch{}
   const response=await fetch(req);
   if(cache&&storable(response)){const copy=response.clone();saving=true;void remember(cache,req,copy).finally(finish)}
   return response;
  }finally{if(!saving)finish()}
 })());
});

// Details are delivered only to devices that opted in; the browser decrypts Web Push.
self.addEventListener('push',event=>{
 let message;try{const m=event.data?.json();if(m&&typeof m.title==='string'&&typeof m.body==='string'&&typeof m.tag==='string')message=m}catch{}
 event.waitUntil(Promise.all([
 self.registration.showNotification(message?'Finora · '+message.title:'Finora · Pengingat keuangan',{body:message?message.body:'Ada notifikasi baru. Buka Finora untuk membaca detail.',icon:'/brand/logo-192.png',badge:'/brand/favicon.png',tag:message?'finora-'+message.tag:'finora-inbox',renotify:!message,data:{url:'/app?notifications=1'}}),
 self.clients.matchAll({type:'window',includeUncontrolled:true}).then(clients=>clients.forEach(client=>client.postMessage({type:'finora-notification'})))
 ]))
});
self.addEventListener('notificationclick',event=>{
 event.notification.close();
 event.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(async clients=>{
 const client=clients.find(c=>{const url=new URL(c.url);return url.origin===self.location.origin&&(url.pathname==='/app'||url.pathname==='/app/') });
 if(client){await client.focus();client.postMessage({type:'finora-open-notifications'});return}
 await self.clients.openWindow('/app?notifications=1')
 }))
});


// Recovery runs only in an authenticated app window, never silently for a logged-out user.
self.addEventListener('pushsubscriptionchange',event=>{event.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(clients=>clients.forEach(client=>client.postMessage({type:'finora-push-changed'}))))});

