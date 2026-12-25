import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash,generateKeyPairSync,randomBytes,sign} from 'node:crypto';
import {encodeCBOR} from '@levischuck/tiny-cbor';
import {generateRegistrationOptions,verifyRegistrationResponse,generateAuthenticationOptions,verifyAuthenticationResponse} from '@simplewebauthn/server';
import {authOrigin,token,pkce,authorizationUrl,providerIdentity,exchangeIdentity,githubVerifiedEmail} from '../lib/auth-methods.ts';

const origin='https://finora.example',rpID='finora.example';
test('HTTPS and exact configured origin',()=>{
 assert.equal(authOrigin(origin,origin,true),origin);
 assert.equal(authOrigin('https://evil.example',origin,true),null);
 assert.equal(authOrigin('http://finora.example',undefined,true),null);
 assert.equal(authOrigin('ftp://localhost',undefined,false),null);
 assert.equal(authOrigin('http://localhost:3000',undefined,false),'http://localhost:3000');
});
test('PKCE and unguessable state',()=>{
 const a=token(),b=token();assert.match(a,/^[a-zA-Z0-9_-]{43}$/);assert.notEqual(a,b);
 const url=new URL(authorizationUrl('github',{id:'test',secret:'not-real',authorize:'https://github.com/login/oauth/authorize',scope:'',exchange:'',profile:''},origin,a,b));
 assert.equal(url.searchParams.get('state'),a);assert.equal(url.searchParams.get('code_challenge'),pkce(b));
 assert.equal(url.searchParams.get('redirect_uri'),origin+'/api/auth-methods');
 assert.equal(url.searchParams.has('client_secret'),false);assert.equal(url.searchParams.has('scope'),false);
});
test('immutable identity, verified Google email, reject malformed profiles',()=>{
 assert.deepEqual(providerIdentity('google',{sub:'123',email:'dummy@example.com',email_verified:true}),{subject:'123',label:'dummy@example.com',email:'dummy@example.com'});
 assert.equal(providerIdentity('google',{sub:'123',email:'dummy@example.com',email_verified:false}),null);
 assert.deepEqual(providerIdentity('github',{id:42,login:'dummy'}),{subject:'42',label:'dummy'});
 assert.equal(providerIdentity('github',{id:'42',login:'dummy'}),null);
});
test('OAuth token exchange and profile lookup, mock only',async()=>{
 const original=globalThis.fetch;process.env.GITHUB_CLIENT_ID='test-client';process.env.GITHUB_CLIENT_SECRET='test-only';
 let calls=0;globalThis.fetch=async(url,options)=>{
  calls++;
  if(calls===1){assert.equal(url,'https://github.com/login/oauth/access_token');assert.equal(new URLSearchParams(options.body).get('code_verifier'),'test-verifier');assert.equal(options.redirect,'manual');assert.equal(new URLSearchParams(options.body).get('grant_type'),'authorization_code');assert.equal(new URLSearchParams(options.body).get('redirect_uri'),origin+'/api/auth-methods');return Response.json({access_token:'test-token'})}
  assert.equal(options.headers.Authorization,'Bearer test-token');
  if(calls===2){assert.equal(url,'https://api.github.com/user');return Response.json({id:42,login:'dummy'})}
  assert.equal(url,'https://api.github.com/user/emails');return Response.json([{email:'Verified@example.com',primary:true,verified:true},{email:'unverified@example.com',primary:false,verified:false}]);
 };
 try{assert.deepEqual(await exchangeIdentity('github',origin,'test-code','test-verifier'),{subject:'42',label:'dummy',email:'verified@example.com'});assert.equal(calls,3);
 globalThis.fetch=async()=>Response.json({error:'invalid_grant'},{status:400});await assert.rejects(exchangeIdentity('github',origin,'test-code','test-verifier'));
 let redirects=0;globalThis.fetch=async()=>{redirects++;return new Response(null,{status:302,headers:{Location:'https://evil.example/'}})};await assert.rejects(exchangeIdentity('github',origin,'test-code','test-verifier'));assert.equal(redirects,1);
 }finally{globalThis.fetch=original;delete process.env.GITHUB_CLIENT_ID;delete process.env.GITHUB_CLIENT_SECRET}
});
test('synthetic WebAuthn register and signed login; reject wrong challenge, origin and UV',async()=>{
 const sha=b=>createHash('sha256').update(b).digest(),b64=b=>Buffer.from(b).toString('base64url');
 const {privateKey,publicKey}=generateKeyPairSync('ec',{namedCurve:'prime256v1'});
 const jwk=publicKey.export({format:'jwk'});
 const credentialId=randomBytes(32),userID=randomBytes(16),id=b64(credentialId),cose=encodeCBOR(new Map([[1,2],[3,-7],[-1,1],[-2,Buffer.from(jwk.x,'base64url')],[-3,Buffer.from(jwk.y,'base64url')]]));
 const options=await generateRegistrationOptions({rpName:'Finora',rpID,userName:'dummy@example.com',userID,attestationType:'none',authenticatorSelection:{residentKey:'required',userVerification:'required'}});
 const clientData=(type,challenge,site=origin)=>Buffer.from(JSON.stringify({type,challenge,origin:site,crossOrigin:false}));
 const authData=Buffer.concat([sha(rpID),Buffer.from([0x45]),Buffer.alloc(4),Buffer.alloc(16),Buffer.from([0,32]),credentialId,cose]);
 const attestation=encodeCBOR(new Map([['fmt','none'],['attStmt',new Map()],['authData',authData]]));
 const response={id,rawId:id,type:'public-key',clientExtensionResults:{},response:{clientDataJSON:b64(clientData('webauthn.create',options.challenge)),attestationObject:b64(attestation)}};
 const registered=await verifyRegistrationResponse({response,expectedChallenge:options.challenge,expectedOrigin:origin,expectedRPID:rpID,requireUserVerification:true});
 assert.equal(registered.verified,true);
 const login=await generateAuthenticationOptions({rpID,userVerification:'required'});
 const assertion=(challenge=login.challenge,site=origin,flag=5)=>{
  const data=Buffer.concat([sha(rpID),Buffer.from([flag,0,0,0,1])]);const cd=clientData('webauthn.get',challenge,site);
  return {id,rawId:id,type:'public-key',clientExtensionResults:{},response:{clientDataJSON:b64(cd),authenticatorData:b64(data),signature:b64(sign('sha256',Buffer.concat([data,sha(cd)]),privateKey)),userHandle:b64(userID)}};
 };
 const verify=response=>verifyAuthenticationResponse({response,expectedChallenge:login.challenge,expectedOrigin:origin,expectedRPID:rpID,credential:registered.registrationInfo.credential,requireUserVerification:true});
 const accepted=await verify(assertion());assert.equal(accepted.verified,true);assert.equal(accepted.authenticationInfo.newCounter,1);
 await assert.rejects(verify(assertion('incorrect-challenge')));
 await assert.rejects(verify(assertion(login.challenge,'https://evil.example')));
 await assert.rejects(verify(assertion(login.challenge,origin,1)));
 const tampered=assertion();tampered.response.signature=b64(randomBytes(64));try{assert.equal((await verify(tampered)).verified,false)}catch(e){if(e instanceof assert.AssertionError)throw e}
});

test('GitHub signup only accepts a verified primary email',()=>{
 assert.equal(githubVerifiedEmail([{email:'fake@example.com',primary:true,verified:false}]),null);
 assert.equal(githubVerifiedEmail([{email:'other@example.com',primary:false,verified:true}]),null);
 assert.equal(githubVerifiedEmail([{email:'Real@EXAMPLE.com',primary:true,verified:true}]),'real@example.com');
 assert.equal(githubVerifiedEmail([{email:'not-an-email',primary:true,verified:true}]),null);
});

import {initialPasswordError} from '../lib/account.ts';
test('social account initial password validation',()=>{
 assert.ok(initialPasswordError('short','short'));
 assert.ok(initialPasswordError('long-password','different'));
 assert.equal(initialPasswordError('long-password','long-password'),null);
});
