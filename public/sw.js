// Cache no financial data, API calls, authenticated pages or receipt images.
const CACHE='finora-brand-v1';
self.addEventListener('install',event=>{event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(['/brand/logo-192.png','/brand/logo-512.png','/offline.html'])));self.skipWaiting()});
self.addEventListener('activate',event=>event.waitUntil(Promise.all([self.clients.claim(),caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('finora-brand-')&&k!==CACHE).map(k=>caches.delete(k))))])));
self.addEventListener('fetch',event=>{const url=new URL(event.request.url);if(event.request.method!=='GET'||url.origin!==self.location.origin)return;if(event.request.mode==='navigate'){event.respondWith(fetch(event.request,{cache:'no-store'}).catch(()=>caches.match('/offline.html')));return}if(url.pathname.startsWith('/brand/'))event.respondWith(caches.match(event.request).then(hit=>hit||fetch(event.request)))});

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
