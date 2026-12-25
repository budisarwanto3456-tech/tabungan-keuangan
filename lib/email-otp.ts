import {randomUUID} from 'node:crypto';
import type {Pool,PoolClient} from '@neondatabase/serverless';
import {digest,hashPassword,json,newId,newSession,sessionCookie,throttle} from './neon';
import {verifiedEmail} from './auth-methods';
import {initialPasswordError} from './account';
import type {NextRequest} from 'next/server';
import {createOtp,otpDigest,matchesOtp,otpMessage,type Purpose} from './email-otp-core';
type Challenge={id:string,purpose:Purpose,email:string,user_id:string|null,password_snapshot:string|null,code_digest:string,attempts:number,send_count:number};
export const otpEnabled=()=>process.env.FINORA_EMAIL_OTP_ENABLED==='true';
export const mailConfigured=()=>Boolean(process.env.RESEND_API_KEY?.trim()&&process.env.FINORA_EMAIL_FROM?.trim()&&(process.env.FINORA_OTP_SECRET||'').length>=32);
export async function emailSchemaReady(db:Pool|PoolClient){
 const {rows}=await db.query("SELECT to_regclass('public.finora_email_challenges') IS NOT NULL AND EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='finora_users' AND column_name='email_verified_at') AS ready");
 return rows[0]?.ready===true;
}
const validId=(value:unknown):value is string=>typeof value==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
const sent=(c:{id:string,purpose:Purpose,email:string})=>({challenge:{id:c.id,purpose:c.purpose,email:c.email,resendAt:Date.now()+60000,expiresAt:Date.now()+600000}});
const unavailable=()=>json({error:'Layanan verifikasi email belum tersedia. Coba lagi nanti.'},503);
const invalid=()=>json({error:'Kode tidak sesuai atau sudah kedaluwarsa. Minta kode baru.'},400);
const limit=()=>json({error:'Terlalu banyak permintaan. Coba lagi dalam beberapa menit.'},429);
const ip=(r:NextRequest)=>r.headers.get('cf-connecting-ip')||'unknown';
async function sendOtp(email:string,purpose:Purpose,code:string,key:string){
 const message=otpMessage(purpose,code);
 const r=await fetch('https://api.resend.com/emails',{method:'POST',redirect:'error',headers:{Authorization:'Bearer '+process.env.RESEND_API_KEY,'Content-Type':'application/json','Idempotency-Key':key},body:JSON.stringify({from:process.env.FINORA_EMAIL_FROM,to:[email],...message}),signal:AbortSignal.timeout(10000)});
 if(!r.ok)throw Error('Mail provider rejected request: '+r.status);
}
// Called after a successful password check, or for a new signup/reset.
export async function issueOtp(pool:Pool,r:NextRequest,purpose:Purpose,email:string,userId:string|null,passwordSnapshot:string|null){
 if(!otpEnabled()||!mailConfigured()||!await emailSchemaReady(pool))return unavailable();
 if(!await throttle('otp-ip:'+ip(r),pool)||!await throttle('otp-email:'+email,pool))return limit();
 const id=randomUUID(),code=createOtp();
 const client=await pool.connect();
 try{
  await client.query('BEGIN');
  await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',[purpose+':'+email]);
  await client.query('DELETE FROM finora_email_challenges WHERE expires_at<=now()');
  const {rows}=await client.query("SELECT 1 FROM finora_email_challenges WHERE purpose=$1 AND email=$2 AND sent_at>now()-interval '60 seconds' LIMIT 1",[purpose,email]);
  if(rows.length){await client.query('ROLLBACK');return json({error:'Tunggu 60 detik sebelum meminta kode baru.'},429)}
  await client.query('DELETE FROM finora_email_challenges WHERE email=$1 AND purpose=$2',[email,purpose]);
  await client.query('INSERT INTO finora_email_challenges(id,purpose,email,user_id,password_snapshot,code_digest,expires_at) VALUES($1,$2,$3,$4,$5,$6,now()+interval \'10 minutes\')',[id,purpose,email,userId,purpose==='register'?passwordSnapshot:passwordSnapshot?digest(passwordSnapshot):null,otpDigest(id,purpose,code)]);
  await client.query('COMMIT');
 }catch(e){await client.query('ROLLBACK');throw e}finally{client.release()}
 // Dummy reset challenges are indistinguishable in the response, but no mail goes to unverified/unknown accounts.
 if(purpose!=='reset'||userId){
  try{await sendOtp(email,purpose,code,'finora-otp-'+id+'-1')}catch{
   console.warn('Finora OTP delivery failed');
   if(purpose!=='reset'){await pool.query('DELETE FROM finora_email_challenges WHERE id=$1',[id]);return unavailable()}
  }
 }
 return json(sent({id,purpose,email}));
}
export async function recoverOtp(pool:Pool,r:NextRequest,emailInput:unknown){
 const email=verifiedEmail(emailInput);if(!email)return json({error:'Masukkan alamat email yang valid.'},400);
 if(!otpEnabled()||!mailConfigured()||!await emailSchemaReady(pool))return unavailable();
 const {rows}=await pool.query('SELECT id,password_hash FROM finora_users WHERE email=$1 AND email_verified_at IS NOT NULL',[email]);
 return issueOtp(pool,r,'reset',email,rows[0]?.id||null,rows[0]?.password_hash||null);
}
export async function resendOtp(pool:Pool,r:NextRequest,id:unknown){
 if(!validId(id))return invalid();
 if(!otpEnabled()||!mailConfigured()||!await emailSchemaReady(pool))return unavailable();
 if(!await throttle('otp-ip:'+ip(r),pool))return limit();
 const code=createOtp();const client=await pool.connect();let row:Challenge;
 try{
  await client.query('BEGIN');
  const {rows}=await client.query("SELECT * FROM finora_email_challenges WHERE id=$1 AND expires_at>now() AND attempts<5 AND send_count<3 AND sent_at<=now()-interval '60 seconds' FOR UPDATE",[id]);
  if(!rows.length){await client.query('ROLLBACK');return json({error:'Kode tidak dapat dikirim ulang. Tunggu 60 detik atau mulai kembali.'},429)}
  row=rows[0] as Challenge;
  // Keep the cumulative bad-code counter; resending does not reset brute-force protection.
  await client.query("UPDATE finora_email_challenges SET code_digest=$2,send_count=send_count+1,sent_at=now(),expires_at=now()+interval '10 minutes' WHERE id=$1",[id,otpDigest(id,row.purpose,code)]);
  await client.query('COMMIT');
 }catch(e){await client.query('ROLLBACK');throw e}finally{client.release()}
 if(row.purpose!=='reset'||row.user_id){
  try{await sendOtp(row.email,row.purpose,code,'finora-otp-'+id+'-'+(row.send_count+1))}catch{console.warn('Finora OTP resend failed');if(row.purpose!=='reset')return unavailable()}
 }
 return json(sent(row));
}
export async function confirmOtp(pool:Pool,r:NextRequest,b:any){
 if(!validId(b.challengeId)||typeof b.code!=='string'||!/^\d{6}$/.test(b.code))return invalid();
 if(!otpEnabled()||!mailConfigured()||!await emailSchemaReady(pool))return unavailable();
 if(!await throttle('otp-verify-ip:'+ip(r),pool))return limit();
 const client=await pool.connect();
 try{
  await client.query('BEGIN');
  const {rows}=await client.query('SELECT * FROM finora_email_challenges WHERE id=$1 AND expires_at>now() AND attempts<5 FOR UPDATE',[b.challengeId]);
  const row=rows[0] as Challenge|undefined;
  if(!row){await client.query('ROLLBACK');return invalid()}
  if(!matchesOtp(otpDigest(row.id,row.purpose,b.code),row.code_digest)||row.purpose==='reset'&&!row.user_id){
   await client.query('UPDATE finora_email_challenges SET attempts=attempts+1 WHERE id=$1',[row.id]);await client.query('COMMIT');return invalid();
  }
  let user:{id:string,email:string,displayName:string|null};
  if(row.purpose==='register'){
   if(process.env.FINORA_REGISTRATION_DISABLED==='true'){await client.query('ROLLBACK');return json({error:'Pendaftaran sedang ditutup.'},403)}
   const id=newId();const inserted=await client.query('INSERT INTO finora_users(id,email,password_hash,email_verified_at) VALUES($1,$2,$3,now()) ON CONFLICT(email) DO NOTHING RETURNING id',[id,row.email,row.password_snapshot]);
   if(!inserted.rows.length){await client.query('DELETE FROM finora_email_challenges WHERE id=$1',[row.id]);await client.query('COMMIT');return json({error:'Email sudah terdaftar. Silakan masuk.'},409)}
   await client.query('INSERT INTO finora_workspaces(user_id) VALUES($1)',[id]);user={id,email:row.email,displayName:null};
  }else{
   const locked=await client.query('SELECT id,email,password_hash,email_verified_at,display_name AS "displayName" FROM finora_users WHERE id=$1 FOR UPDATE',[row.user_id]);
   const current=locked.rows[0];if(!current||current.email!==row.email||digest(current.password_hash)!==row.password_snapshot){await client.query('DELETE FROM finora_email_challenges WHERE id=$1',[row.id]);await client.query('COMMIT');return invalid()}
   user={id:current.id,email:current.email,displayName:current.displayName};
   if(row.purpose==='reset'){
    const error=initialPasswordError(b.newPassword,b.confirmPassword);if(error){await client.query('ROLLBACK');return json({error},400)}
    if(!current.email_verified_at){await client.query('ROLLBACK');return invalid()}
    await client.query('UPDATE finora_users SET password_hash=$1 WHERE id=$2',[await hashPassword(b.newPassword),user.id]);
    await client.query('DELETE FROM finora_sessions WHERE user_id=$1',[user.id]);
    await client.query('DELETE FROM finora_auth_flows WHERE user_id=$1',[user.id]);
    await client.query('DELETE FROM finora_email_challenges WHERE user_id=$1',[user.id]);
    await client.query('COMMIT');const res=json({reset:true});sessionCookie(res,'',true);return res;
   }
   await client.query('UPDATE finora_users SET email_verified_at=COALESCE(email_verified_at,now()) WHERE id=$1',[user.id]);
  }
  await client.query('DELETE FROM finora_email_challenges WHERE email=$1 AND purpose=$2',[row.email,row.purpose]);
  const session=await newSession(user.id,client);await client.query('COMMIT');const res=json({user});sessionCookie(res,session);return res;
 }catch(e){await client.query('ROLLBACK');throw e}finally{client.release()}
}
