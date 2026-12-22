// Cache no financial data, API calls, authenticated pages or receipt images.
const CACHE='finora-brand-v1';
self.addEventListener('install',event=>{event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(['/brand/logo-192.png','/brand/logo-512.png','/offline.html'])));self.skipWaiting()});
self.addEventListener('activate',event=>event.waitUntil(Promise.all([self.clients.claim(),caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('finora-brand-')&&k!==CACHE).map(k=>caches.delete(k))))])));
self.addEventListener('fetch',event=>{const url=new URL(event.request.url);if(event.request.method!=='GET'||url.origin!==self.location.origin)return;if(event.request.mode==='navigate'){event.respondWith(fetch(event.request).catch(()=>caches.match('/offline.html')));return}if(url.pathname.startsWith('/brand/'))event.respondWith(caches.match(event.request).then(hit=>hit||fetch(event.request)))});

// Payload-free Web Push deliberately keeps sensitive amounts off the lock screen.
self.addEventListener('push',event=>{
 event.waitUntil(Promise.all([
 self.registration.showNotification('Finora · Pengingat keuangan',{body:'Ada notifikasi baru. Buka Finora untuk membaca detail.',icon:'/brand/logo-192.png',badge:'/brand/favicon.png',tag:'finora-inbox',renotify:true,data:{url:'/?notifications=1'}}),
 self.clients.matchAll({type:'window',includeUncontrolled:true}).then(clients=>clients.forEach(client=>client.postMessage({type:'finora-notification'})))
 ]))
});
self.addEventListener('notificationclick',event=>{
 event.notification.close();
 event.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(async clients=>{
 const client=clients.find(c=>new URL(c.url).origin===self.location.origin);
 if(client){await client.focus();client.postMessage({type:'finora-open-notifications'});return}
 await self.clients.openWindow('/?notifications=1')
 }))
});
