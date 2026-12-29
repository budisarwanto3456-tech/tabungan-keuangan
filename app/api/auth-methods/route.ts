import {NextRequest,NextResponse} from 'next/server';
import {generateRegistrationOptions,verifyRegistrationResponse,generateAuthenticationOptions,verifyAuthenticationResponse} from '@simplewebauthn/server';
import type {AuthenticatorTransportFuture} from '@simplewebauthn/server';
import {db,json,sameOrigin,digest,currentUser,newSession,sessionCookie,throttle,verifyPassword,safeEqual,newId} from '../../../lib/neon';
import {isProvider,authOrigin,token,providerConfig,authorizationUrl,exchangeIdentity} from '../../../lib/auth-methods';
import {SOCIAL_ONLY_PASSWORD} from '../../../lib/account';
import {emailSchemaReady,otpEnabled} from '../../../lib/email-otp';
export const runtime='nodejs';
export const dynamic='force-dynamic';
type Pool=ReturnType<typeof db>;
const COOKIE='finora_auth_flow';
const oauthOriginFor=(r:NextRequest,provider:'google'|'github')=>authOrigin(r.nextUrl.origin,(provider==='google'?process.env.FINORA_GOOGLE_AUTH_ORIGIN:process.env.FINORA_GITHUB_AUTH_ORIGIN)||process.env.FINORA_AUTH_ORIGIN||process.env.FINORA_APP_ORIGIN,process.env.NODE_ENV==='production');
const originFor=(r:NextRequest)=>{
 const production=process.env.NODE_ENV==='production',requestOrigin=r.nextUrl.origin;
 const origins=[process.env.FINORA_APP_ORIGIN,process.env.FINORA_ADDITIONAL_APP_ORIGIN,process.env.FINORA_AUTH_ORIGIN].filter((v):v is string=>!!v);
 if(!origins.length)return production?null:authOrigin(requestOrigin,undefined,false);
 return origins.includes(requestOrigin)?authOrigin(requestOrigin,requestOrigin,production):null;
};
const active=()=>process.env.FINORA_AUTH_METHODS_ENABLED==='true';
const sessionHash=(r:NextRequest)=>r.cookies.get('finora_session')?.value?digest(r.cookies.get('finora_session')!.value):null;
const flowCookie=(response:NextResponse,value:string,clear=false)=>response.cookies.set(COOKIE,value,{httpOnly:true,secure:process.env.NODE_ENV==='production',sameSite:'lax',path:'/api/auth-methods',maxAge:clear?0:300});
const availability=(r:NextRequest)=>({passkey:active(),google:active()&&!!oauthOriginFor(r,'google')&&!!providerConfig('google'),github:active()&&!!oauthOriginFor(r,'github')&&!!providerConfig('github')});
async function schemaReady(pool:Pool){
 const {rows}=await pool.query("SELECT to_regclass('finora_auth_flows') IS NOT NULL AND to_regclass('finora_passkeys') IS NOT NULL AND to_regclass('finora_oauth_identities') IS NOT NULL AS ready");return rows[0]?.ready===true;
}
async function issue(pool:Pool,r:NextRequest,kind:string,payload:object,userId:string|null){
 const state=token();const old=r.cookies.get(COOKIE)?.value;
 await pool.query("DELETE FROM finora_auth_flows WHERE expires_at<=now() OR token_hash=$1",[old?digest(old):'']);
 await pool.query("INSERT INTO finora_auth_flows(token_hash,kind,user_id,session_hash,payload,expires_at) VALUES($1,$2,$3,$4,$5::jsonb,now()+interval '5 minutes')",[digest(state),kind,userId,userId?sessionHash(r):null,JSON.stringify(payload)]);
 return state;
}
async function consume(pool:Pool,r:NextRequest,kind:string){
 const cookie=r.cookies.get(COOKIE)?.value;if(!cookie||!/^[-_a-zA-Z0-9]{43}$/.test(cookie))return null;
 const {rows}=await pool.query("DELETE FROM finora_auth_flows WHERE token_hash=$1 AND kind=$2 AND expires_at>now() RETURNING user_id,session_hash,payload",[digest(cookie),kind]);
 return rows[0]||null;
}
async function recentPassword(pool:Pool,r:NextRequest,password:unknown){
 const user=await currentUser(r,pool);
 if(!user||typeof password!=='string'||password.length<12||password.length>128)return null;
 if(!await throttle('auth-methods:'+user.id,pool))return null;
 const {rows}=await pool.query('SELECT password_hash FROM finora_users WHERE id=$1',[user.id]);
 return rows[0]&&await verifyPassword(password,rows[0].password_hash)?user:null;
}
async function flowUser(pool:Pool,r:NextRequest,flow:any){
 const user=await currentUser(r,pool);return user&&flow?.user_id===user.id&&flow.session_hash===sessionHash(r)?user:null;
}
const failure=(message='Verifikasi tidak berhasil. Coba lagi atau gunakan kata sandi.',status=400)=>{const res=json({error:message},status);flowCookie(res,'',true);return res};
function redirectResult(origin:string,result:string){const res=NextResponse.redirect(new URL('/app?authResult='+result,origin),303);res.headers.set('Cache-Control','no-store');res.headers.set('Referrer-Policy','no-referrer');flowCookie(res,'',true);return res}
export async function GET(r:NextRequest){
 const origin=originFor(r);
 const callback=r.nextUrl.searchParams.has('code')||r.nextUrl.searchParams.has('state')||r.nextUrl.searchParams.has('error');
 if(!origin||(callback&&!oauthOriginFor(r,'google')&&!oauthOriginFor(r,'github'))||!active()||!process.env.DATABASE_URL)return callback?failure('Metode login belum tersedia.',503):json({passkey:false,google:false,github:false,passkeys:[],identities:[]});
 const pool=db();
 let callbackStage='schema';
 const callbackFailure=(stage:string)=>{console.warn('Finora OAuth callback rejected:',stage);return redirectResult(origin,'failed')};
 try{
  if(!await schemaReady(pool))return callback?failure('Metode login belum tersedia.',503):json({passkey:false,google:false,github:false,passkeys:[],identities:[]});
  if(!callback){
   const user=await currentUser(r,pool);if(!user)return json({...availability(r),passkeys:[],identities:[]});
   const passkeys=await pool.query('SELECT credential_id AS id,created_at AS "createdAt",last_used_at AS "lastUsedAt" FROM finora_passkeys WHERE user_id=$1 ORDER BY created_at DESC',[user.id]);
   const identities=await pool.query('SELECT provider,label,created_at AS "createdAt" FROM finora_oauth_identities WHERE user_id=$1',[user.id]);
   return json({...availability(r),passkeys:passkeys.rows,identities:identities.rows});
  }
  const state=r.nextUrl.searchParams.get('state'),cookie=r.cookies.get(COOKIE)?.value;
  if(!state||!cookie||!safeEqual(state,cookie))return callbackFailure('state');
  callbackStage='consume';
  const flow=await consume(pool,r,'oauth');
  const code=r.nextUrl.searchParams.get('code');if(!flow||!code||code.length>2048||r.nextUrl.searchParams.has('error')||!isProvider(flow.payload.provider))return callbackFailure('flow');
  const {provider,verifier}=flow.payload;
  if(!oauthOriginFor(r,provider))return callbackFailure('provider-origin');
  callbackStage='session';
  const requestedUser=flow.user_id?await flowUser(pool,r,flow):null;
  if(flow.user_id&&!requestedUser)return callbackFailure('session');
  callbackStage='exchange';
  const identity=await exchangeIdentity(provider,origin,code,verifier);
  if(requestedUser){
   callbackStage='link';
   // Link only under the still-valid authenticated password-verified session.
   const {rows}=await pool.query("INSERT INTO finora_oauth_identities(provider,subject,user_id,label) SELECT $1,$2,$3,$4 WHERE EXISTS (SELECT 1 FROM finora_sessions WHERE token_hash=$5 AND user_id=$3 AND expires_at>now()) ON CONFLICT DO NOTHING RETURNING user_id",[provider,identity.subject,requestedUser.id,identity.label,flow.session_hash]);
   if(rows.length&&identity.email&&await emailSchemaReady(pool))await pool.query('UPDATE finora_users SET email_verified_at=COALESCE(email_verified_at,now()) WHERE id=$1 AND email=$2',[requestedUser.id,identity.email]);
   return redirectResult(origin,rows.length?'linked':'conflict');
  }
  callbackStage='login';
  if(await currentUser(r,pool))return callbackFailure('already-signed-in');
  const client=await pool.connect();
  try{
   await client.query('BEGIN');
   const {rows}=await client.query('SELECT user_id FROM finora_oauth_identities WHERE provider=$1 AND subject=$2 FOR UPDATE',[provider,identity.subject]);
   let userId:string;
   if(rows.length){userId=rows[0].user_id}else{
    if(process.env.FINORA_REGISTRATION_DISABLED==='true'){await client.query('ROLLBACK');return redirectResult(origin,'registration-closed')}
    if(!identity.email){await client.query('ROLLBACK');return redirectResult(origin,'email-required')}
    // Never link by email alone. Existing email/password accounts must explicitly link a provider.
    userId=newId();
    const inserted=await client.query('INSERT INTO finora_users(id,email,password_hash) VALUES($1,$2,$3) ON CONFLICT(email) DO NOTHING RETURNING id',[userId,identity.email,SOCIAL_ONLY_PASSWORD]);
    if(!inserted.rows.length){await client.query('ROLLBACK');return redirectResult(origin,'existing-email')}
    await client.query('INSERT INTO finora_workspaces(user_id) VALUES($1)',[userId]);
    await client.query('INSERT INTO finora_oauth_identities(provider,subject,user_id,label) VALUES($1,$2,$3,$4)',[provider,identity.subject,userId,identity.label]);
   }
   const emailSchema=await emailSchemaReady(client);
   if(emailSchema&&identity.email)await client.query('UPDATE finora_users SET email_verified_at=COALESCE(email_verified_at,now()) WHERE id=$1 AND email=$2',[userId,identity.email]);
   if(otpEnabled()){
    if(!emailSchema){await client.query('ROLLBACK');return redirectResult(origin,'failed')}
    const verified=await client.query('SELECT 1 FROM finora_users WHERE id=$1 AND email_verified_at IS NOT NULL',[userId]);
    if(!verified.rows.length){await client.query('ROLLBACK');return redirectResult(origin,'verify-email')}
   }
   const session=await newSession(userId,client);await client.query('COMMIT');
   const res=redirectResult(origin,'signedin');sessionCookie(res,session);return res;
  }catch(e){await client.query('ROLLBACK');throw e}finally{client.release()}
 }catch{return callback?callbackFailure(callbackStage):json({passkey:false,google:false,github:false,passkeys:[],identities:[]})}finally{await pool.end()}
}
export async function POST(r:NextRequest){
 const origin=originFor(r);if(!origin||!sameOrigin(r))return failure('Asal permintaan tidak valid.',403);
 if(!active()||!process.env.DATABASE_URL)return failure('Metode login belum tersedia.',503);
 const pool=db();
 try{
  if(!await schemaReady(pool))return failure('Metode login belum tersedia.',503);
  // Reject oversized bodies before parsing. Credentials contain only public-key data.
  const raw=await r.text();if(raw.length>65536)return failure('Permintaan terlalu besar.',413);
  let b:any;try{b=JSON.parse(raw)}catch{return failure('Data tidak valid.')}
  if(!b||typeof b!=='object'||Array.isArray(b))return failure('Data tidak valid.');
  const rpID=new URL(origin).hostname;
  if(['login-options','oauth-login'].includes(b.action)){
   if(await currentUser(r,pool))return failure('Keluar dari akun sebelum masuk kembali.',409);
   if(!await throttle('auth-start:'+(r.headers.get('cf-connecting-ip')||'unknown'),pool))return failure('Terlalu banyak percobaan. Coba lagi dalam 15 menit.',429);
  }
  if(b.action==='register-options'){
   const user=await recentPassword(pool,r,b.currentPassword);if(!user)return failure('Masuk kembali dan periksa kata sandi.',403);
   const {rows}=await pool.query('SELECT credential_id FROM finora_passkeys WHERE user_id=$1',[user.id]);
   if(rows.length>=10)return failure('Maksimal 10 passkey per akun.');
   const options=await generateRegistrationOptions({rpName:'Finora',rpID,userName:user.email,userID:new TextEncoder().encode(user.id),attestationType:'none',excludeCredentials:rows.map(x=>({id:x.credential_id})),authenticatorSelection:{residentKey:'required',userVerification:'required',authenticatorAttachment:'platform'},supportedAlgorithmIDs:[-7,-257],timeout:60000});
   const state=await issue(pool,r,'register-passkey',{challenge:options.challenge},user.id);
   const res=json({options});flowCookie(res,state);return res;
  }
  if(b.action==='register-verify'){
   const flow=await consume(pool,r,'register-passkey'),user=await flowUser(pool,r,flow);
   if(!flow||!user)return failure('Sesi passkey berakhir. Ulangi aktivasi.',401);
   const result=await verifyRegistrationResponse({response:b.response,expectedChallenge:flow.payload.challenge,expectedOrigin:origin,expectedRPID:rpID,requireUserVerification:true});
   if(!result.verified||!result.registrationInfo)return failure();
   const c=result.registrationInfo.credential;
   const stored=await pool.query("INSERT INTO finora_passkeys(credential_id,user_id,public_key,counter,transports) SELECT $1,$2,$3,$4,$5::jsonb WHERE EXISTS(SELECT 1 FROM finora_sessions WHERE token_hash=$6 AND user_id=$2 AND expires_at>now()) ON CONFLICT DO NOTHING RETURNING credential_id",[c.id,user.id,Buffer.from(c.publicKey).toString('base64url'),c.counter,JSON.stringify(c.transports||[]),flow.session_hash]);
   if(!stored.rows.length)return failure('Passkey sudah ada atau sesi berakhir.',409);
   const res=json({ok:true});flowCookie(res,'',true);return res;
  }
  if(b.action==='login-options'){
   const options=await generateAuthenticationOptions({rpID,userVerification:'required',timeout:60000});
   const state=await issue(pool,r,'login-passkey',{challenge:options.challenge},null);
   const res=json({options});flowCookie(res,state);return res;
  }
  if(b.action==='login-verify'){
   if(await currentUser(r,pool))return failure('Keluar dari akun sebelum masuk kembali.',409);
   const flow=await consume(pool,r,'login-passkey');
   if(!flow||typeof b.response?.id!=='string'||b.response.id.length>2048)return failure();
   const client=await pool.connect();
   try{
    await client.query('BEGIN');
    const {rows}=await client.query('SELECT credential_id,user_id,public_key,counter,transports FROM finora_passkeys WHERE credential_id=$1 FOR UPDATE',[b.response.id]);
    const key=rows[0];
    if(!key||b.response.response?.userHandle!==Buffer.from(key.user_id).toString('base64url')){await client.query('ROLLBACK');return failure()}
    const result=await verifyAuthenticationResponse({response:b.response,expectedChallenge:flow.payload.challenge,expectedOrigin:origin,expectedRPID:rpID,credential:{id:key.credential_id,publicKey:new Uint8Array(Buffer.from(key.public_key,'base64url')),counter:Number(key.counter),transports:key.transports as AuthenticatorTransportFuture[]},requireUserVerification:true});
    if(!result.verified){await client.query('ROLLBACK');return failure()}
    await client.query('UPDATE finora_passkeys SET counter=$1,last_used_at=now() WHERE credential_id=$2',[result.authenticationInfo.newCounter,key.credential_id]);
    if(otpEnabled()){
     if(!await emailSchemaReady(client)){await client.query('ROLLBACK');return failure('Layanan verifikasi email belum tersedia.',503)}
     const verified=await client.query('SELECT 1 FROM finora_users WHERE id=$1 AND email_verified_at IS NOT NULL',[key.user_id]);
     if(!verified.rows.length){await client.query('ROLLBACK');return failure('Masuk sekali dengan email dan kata sandi untuk verifikasi email.',403)}
    }
    const session=await newSession(key.user_id,client);await client.query('COMMIT');
    const res=json({ok:true});sessionCookie(res,session);flowCookie(res,'',true);return res;
   }catch{await client.query('ROLLBACK');return failure()}finally{client.release()}
  }
  if(b.action==='oauth-login'||b.action==='oauth-link'){
   if(!isProvider(b.provider))return failure('Provider tidak valid.');
   if(!oauthOriginFor(r,b.provider))return failure('Login sosial belum tersedia di domain ini.',503);
   const c=providerConfig(b.provider);if(!c)return failure('Provider belum dikonfigurasi.',503);
   const user=b.action==='oauth-link'?await recentPassword(pool,r,b.currentPassword):null;
   if(b.action==='oauth-link'&&!user)return failure('Masuk kembali dan periksa kata sandi.',403);
   const verifier=token();const state=await issue(pool,r,'oauth',{provider:b.provider,verifier},user?.id||null);
   const res=json({url:authorizationUrl(b.provider,c,origin,state,verifier)});flowCookie(res,state);return res;
  }
  if(b.action==='remove-passkey'||b.action==='remove-oauth'){
   const user=await recentPassword(pool,r,b.currentPassword);if(!user)return failure('Masuk kembali dan periksa kata sandi.',403);
   const client=await pool.connect();
   try{await client.query('BEGIN');const live=await currentUser(r,client);if(!live||live.id!==user.id){await client.query('ROLLBACK');return failure('Sesi berakhir.',401)}
    if(b.action==='remove-passkey'&&typeof b.id==='string'&&b.id.length<=2048)await client.query('DELETE FROM finora_passkeys WHERE user_id=$1 AND credential_id=$2',[user.id,b.id]);
    else if(b.action==='remove-oauth'&&isProvider(b.provider))await client.query('DELETE FROM finora_oauth_identities WHERE user_id=$1 AND provider=$2',[user.id,b.provider]);
    else{await client.query('ROLLBACK');return failure('Metode tidak valid.')}
    await client.query('DELETE FROM finora_sessions WHERE user_id=$1 AND token_hash<>$2',[user.id,sessionHash(r)]);
    await client.query('COMMIT');return json({ok:true});
   }catch(e){await client.query('ROLLBACK');throw e}finally{client.release()}
  }
  return failure('Aksi tidak valid.');
 }catch{return failure()}finally{await pool.end()}
}
