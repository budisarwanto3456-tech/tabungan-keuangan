import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';

const origin='https://finoraa.invalid';
const normalize=r=>new URL(typeof r==='string'?r:r.url,origin).href;
const buckets=new Map();
let offline=false,network=0,quota=false;
class MemoryCache{
 entries=new Map();
 async addAll(files){for(const f of files)this.entries.set(normalize(f),new Response('public:'+f))}
 async match(req){return this.entries.get(normalize(req))?.clone()}
 async put(req,res){if(quota)throw Error('Quota exceeded');this.entries.set(normalize(req),res.clone())}
 async keys(){return Array.from(this.entries.keys()).map(url=>({url}))}
 async delete(req){return this.entries.delete(normalize(req))}
}
const caches={async open(name){if(!buckets.has(name))buckets.set(name,new MemoryCache());return buckets.get(name)},async keys(){return [...buckets.keys()]},async delete(name){return buckets.delete(name)}};
const listeners={};
const self={location:{origin},addEventListener:(kind,fn)=>listeners[kind]=fn,skipWaiting:async()=>{},clients:{claim:async()=>{}}};
const fetch=async req=>{
 network++;
 if(offline)throw Error('offline');
 const response=new Response('network:'+normalize(req),{headers:{'cache-control':req.cacheControl||'public, max-age=31536000, immutable','content-type':req.contentType||'application/javascript'}});
 Object.defineProperty(response,'type',{value:'basic'});
 return response;
};
vm.runInNewContext(await readFile(new URL('../public/sw.js',import.meta.url),'utf8'),{self,caches,fetch,URL,Response,Promise});
async function phase(name){const promises=[];listeners[name]({waitUntil:p=>promises.push(p)});await Promise.all(promises)}
async function request(path,options={}){
 const req={url:new URL(path,origin).href,method:'GET',mode:'cors',headers:new Headers(),...options};
 const promises=[];let response;listeners.fetch({request:req,respondWith:p=>{response=p},waitUntil:p=>promises.push(p)});
 if(!response)return {handled:false};
 const body=await response;await Promise.all(promises);
 return {handled:true,text:await body.text(),status:body.status};
}
await caches.open('finora-brand-v1');await caches.open('finora-static-old');await caches.open('unrelated');
await phase('install');await phase('activate');
assert(!buckets.has('finora-brand-v1'));assert(!buckets.has('finora-static-old'));assert(buckets.has('unrelated'));
const chunk='/_next/static/chunks/app/page-1234567890abcdef.js';
assert.equal((await request(chunk)).handled,true);const before=network;
assert.equal((await request(chunk)).text,'network:'+origin+chunk);assert.equal(network,before);
for(const path of ['/api/workspace','/api/auth','/api/notifications','/app?_rsc=xyz','/ocr/worker.min.js','/receipt.jpg','/motion/finora-splash-white-v1.mp4','/_next/static/chunks/unhashed.js',chunk+'?private=1','https://external.invalid/_next/static/chunks/page-12345678.js']){
 assert.equal((await request(path)).handled,false,path);
}
assert.equal((await request(chunk,{method:'POST'})).handled,false);
assert.equal((await request(chunk,{headers:new Headers({'Range':'bytes=0-10'})})).handled,false);
assert.equal((await request(chunk,{headers:new Headers({'RSC':'1'})})).handled,false);
await request('/app',{mode:'navigate'});assert.equal((await caches.open('finora-static-v1')).entries.size,1);
offline=true;assert.equal((await request(chunk)).status,200);assert.equal((await request('/app',{mode:'navigate'})).text,'public:/offline.html');offline=false;
const privateChunk='/_next/static/chunks/private-87654321.js';
await request(privateChunk,{cacheControl:'private, immutable'});assert.equal(await (await caches.open('finora-static-v1')).match(privateChunk),undefined);
const htmlChunk='/_next/static/chunks/html-87654321.js';
await request(htmlChunk,{contentType:'text/html'});assert.equal(await (await caches.open('finora-static-v1')).match(htmlChunk),undefined);
quota=true;assert.equal((await request('/_next/static/chunks/quota-12345678.js')).status,200);quota=false;
for(let i=0;i<90;i++)await request('/_next/static/chunks/asset-'+i.toString(16).padStart(8,'0')+'.js');
assert.equal((await caches.open('finora-static-v1')).entries.size,80);
console.log('P3 PWA cache: immutable assets, offline fallback, private/API exclusion, quota and bounded storage PASS');
