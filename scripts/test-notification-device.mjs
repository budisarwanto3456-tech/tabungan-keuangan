import assert from 'node:assert/strict';
import {build} from 'esbuild';
const {outputFiles}=await build({entryPoints:['app/notification-device.ts'],bundle:true,format:'esm',platform:'node',write:false});
const {createDeviceController}=await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'));
const publicKey='AQID', key=Uint8Array.from([1,2,3]).buffer;
function rig(){
 const records=new Map(),intents=new Map(),actions=[];let permission='granted',sub=null,sequence=0,requests=0,failSubscribe=false,unavailable=false;
 function make(endpoint){return {endpoint,options:{applicationServerKey:key},toJSON:()=>({keys:{p256dh:'dummy',auth:'dummy'}}),unsubscribe:async()=>{sub=null;return true}}}
 const registration={pushManager:{getSubscription:async()=>sub,subscribe:async()=>{requests++;return sub=make('endpoint-'+(++sequence))}}};
 const c=createDeviceController({permission:()=>permission,requestPermission:async()=>{actions.push('prompt');return permission},registration:async()=>{if(unavailable)throw Error('offline');return registration},read:id=>intents.get(id)||null,write:(id,v)=>intents.set(id,v),api:async b=>{
  actions.push(b.action);const r=records.get(b.endpoint);
  if(b.action==='device')return {registered:r?.id===b.userId,showDetails:r?.showDetails};
  if(b.action==='key')return {publicKey};
  if(b.action==='subscribe'){if(failSubscribe)throw Error('network');if(r&&r.id!==b.userId)throw Error('account conflict');records.set(b.endpoint,{id:b.userId,showDetails:!!r?.showDetails});if(b.previousEndpoint!==b.endpoint&&records.get(b.previousEndpoint)?.id===b.userId)records.delete(b.previousEndpoint);return {ok:true}}
  if(b.action==='unsubscribe'){if(r?.id===b.userId)records.delete(b.endpoint);return {ok:true}}
  throw Error('unexpected '+b.action)
 }});
 return {c,records,intents,actions, get sub(){return sub}, get requests(){return requests}, lose(){sub=null}, permission:v=>permission=v, fail:v=>failSubscribe=v, offline:v=>unavailable=v, existing:(id,endpoint,showDetails=false)=>{sub=make(endpoint);records.set(endpoint,{id,showDetails})}};
}
const account={enabled:true,userId:'alice',publicKey}, paused={...account,enabled:false};
let r=rig();
assert.equal((await r.c.reconcile('alice',account)).state,'disabled');
assert.equal(r.requests,0);
assert.equal((await r.c.enable('alice',account)).state,'active');
assert.equal(r.requests,1);assert.equal(r.intents.get('alice').enabled,true);
assert.equal((await r.c.reconcile('alice',account)).state,'active');assert.equal(r.requests,1);
const oldEndpoint=r.sub.endpoint;r.lose();
assert.equal((await r.c.reconcile('alice',account)).state,'active');
assert.equal(r.requests,2);assert(!r.records.has(oldEndpoint));assert.equal(r.records.size,1);
// Expired service-side endpoint with browser subscription still present.
const expired=r.sub.endpoint;r.records.delete(expired);
assert.equal((await r.c.reconcile('alice',account)).state,'active');
assert.notEqual(r.sub.endpoint,expired);assert.equal(r.requests,3);
// Temporary registration errors retain opt-in and retry same candidate.
r.lose();r.fail(true);
assert.equal((await r.c.reconcile('alice',account)).state,'error');
assert(r.intents.get('alice').enabled);const candidate=r.sub.endpoint;
r.fail(false);assert.equal((await r.c.reconcile('alice',account)).state,'active');
assert.equal(r.sub.endpoint,candidate);assert.equal(r.requests,4);assert.equal(r.records.size,1);
// Permission revocation and account off are distinct, no prompt or new subscription.
r.permission('denied');assert.equal((await r.c.reconcile('alice',account)).state,'permission');
assert.equal(r.actions.filter(x=>x==='prompt').length,0);r.permission('granted');
assert.equal((await r.c.reconcile('alice',paused)).state,'paused');
assert.equal((await r.c.reconcile('alice',account)).state,'active');
// Network/service worker failure cannot flip the saved intent.
r.offline(true);assert.equal((await r.c.reconcile('alice',account)).state,'error');assert(r.intents.get('alice').enabled);r.offline(false);
// Logout retains intent, detaches actual endpoint, prevents background repair.
const detached=await r.c.detach('alice');assert(detached);assert.equal(r.records.size,0);assert.equal(r.sub,null);assert(r.intents.get('alice').enabled);
assert.equal((await r.c.reconcile('alice',account)).state,'paused');r.c.resume('alice');
assert.equal((await r.c.reconcile('alice',account)).state,'active');
await r.c.disable('alice');assert.equal(r.intents.get('alice').enabled,false);assert.equal(r.records.size,0);
assert.equal((await r.c.reconcile('alice',account)).state,'disabled');assert.equal(r.sub,null);
// Legacy registered installation adopted without permission prompt.
r=rig();r.existing('alice','legacy',true);assert.equal((await r.c.reconcile('alice',account)).showDetails,true);assert(r.intents.get('alice').enabled);
assert.equal((await r.c.reconcile('bob',{enabled:true,userId:'bob'})).state,'disabled');
assert.equal((await r.c.reconcile('alice',{enabled:true,userId:'bob'})).state,'paused');
assert.equal(r.requests,0);assert.equal(r.records.get('legacy').id,'alice');
// Concurrent foreground checks remain serialized, single registration.
r=rig();r.intents.set('alice',{enabled:true});await Promise.all([r.c.reconcile('alice',account),r.c.reconcile('alice',account),r.c.reconcile('alice',account)]);
assert.equal(r.requests,1);assert.equal(r.records.size,1);
assert.equal((await r.c.renew('alice',account)).state,'active');assert.equal(r.requests,2);
console.log('PASS: opt-in, lost/expired endpoints, retry, permission, account pause, network, logout/login, explicit disable, legacy, account isolation, and concurrency');
