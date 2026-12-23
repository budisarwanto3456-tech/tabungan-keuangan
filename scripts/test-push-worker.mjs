// Reproduce the actual compatibility issue in the same Workers runtime/date.
// No real subscriptions, credentials, or external requests are used.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {build} from 'esbuild';
import {Miniflare,convertV4MiniflareOptions} from 'miniflare';
const config=JSON.parse(await readFile('wrangler.jsonc','utf8'));
const {outputFiles}=await build({stdin:{contents:`
import {b64url,sendPush} from './lib/push';
export default {async fetch(){
 const endpoint='https://fcm.googleapis.com/fcm/send/example';
 let oldModeRejected=false;
 try{new Request(endpoint,{method:'POST',redirect:'error'})}catch{oldModeRejected=true}
 const pair=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify']);
 const keys={public_key:b64url(await crypto.subtle.exportKey('raw',pair.publicKey)),private_key:b64url(await crypto.subtle.exportKey('pkcs8',pair.privateKey))};
 const actualFetch=globalThis.fetch;
 let method='',mode='',calls=0,status=201,encoding='',size=0;
 try{
  globalThis.fetch=async (url,options)=>{const request=new Request(url,options);method=request.method;mode=request.redirect;calls++;encoding=request.headers.get('Content-Encoding')||'';size=(await request.arrayBuffer()).byteLength;return new Response(null,{status,headers:status===302?{Location:'https://example.invalid/'}:{}})};
  const accepted=await sendPush(endpoint,keys,'https://finora.example');
  status=302;const redirect=await sendPush(endpoint,keys,'https://finora.example');
  const receiver=await crypto.subtle.generateKey({name:'ECDH',namedCurve:'P-256'},true,['deriveBits']);status=201;const detailed=await sendPush(endpoint,keys,'https://finora.example',{p256dh:b64url(await crypto.subtle.exportKey('raw',receiver.publicKey)),auth:b64url(crypto.getRandomValues(new Uint8Array(16))),message:{title:'Tes',body:'Rp32.000',tag:'sample'}});
  return Response.json({oldModeRejected,method,mode,calls,accepted,redirect,detailed,encoding,size});
 }finally{globalThis.fetch=actualFetch}
}};`,resolveDir:process.cwd()},bundle:true,platform:'node',format:'esm',write:false});
const mf=new Miniflare(convertV4MiniflareOptions({modules:true,compatibilityDate:config.compatibility_date,compatibilityFlags:config.compatibility_flags,script:outputFiles[0].text}));
try{
 const result=await (await mf.dispatchFetch('http://localhost/')).json();
 assert.equal(result.oldModeRejected,true,'old runtime must reproduce error');
 assert.equal(result.method,'POST');assert.equal(result.mode,'manual');assert.equal(result.calls,3);assert.equal(result.detailed.accepted,true);assert.equal(result.encoding,'aes128gcm');assert(result.size>86);
 assert.equal(result.accepted.accepted,true);
 assert.equal(result.redirect.accepted,false);assert.equal(result.redirect.status,302);
 console.log('PASS: real Workers compatibility date reproduces failure; corrected sender reaches mock provider, never follows redirects.');
}finally{await mf.dispose()}
