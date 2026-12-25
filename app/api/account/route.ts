import {NextRequest} from 'next/server';
import {db,json,sameOrigin,digest,hashPassword,verifyPassword,currentUser,newSession,sessionCookie,throttle} from '../../../lib/neon';
import {passwordChangeError,validCurrentPassword,normalizeDisplayName,SOCIAL_ONLY_PASSWORD,initialPasswordError} from '../../../lib/account';
import {emailSchemaReady} from '../../../lib/email-otp';
export const runtime='nodejs';
export const dynamic='force-dynamic';

export async function GET(req:NextRequest){
 if(!process.env.DATABASE_URL)return json({error:'Layanan akun belum tersedia.'},503);
 const pool=db();
 try{
  const user=await currentUser(req,pool);if(!user)return json({error:'Sesi berakhir. Masuk kembali.'},401);
  const emailSchema=await emailSchemaReady(pool);
  const {rows}=await pool.query('SELECT created_at,password_hash,'+(emailSchema?'email_verified_at,':'')+' (SELECT count(*)::int FROM finora_sessions WHERE user_id=$1 AND expires_at>now()) AS active_sessions FROM finora_users WHERE id=$1',[user.id]);
  return json({email:user.email,displayName:user.displayName,createdAt:rows[0].created_at,activeSessions:rows[0].active_sessions,needsPassword:rows[0].password_hash===SOCIAL_ONLY_PASSWORD,emailVerified:emailSchema?!!rows[0].email_verified_at:null});
 }catch{return json({error:'Detail akun tidak dapat dimuat.'},503)}finally{await pool.end()}
}

export async function POST(req:NextRequest){
 if(!sameOrigin(req))return json({error:'Asal permintaan tidak valid.'},403);
 if(!process.env.DATABASE_URL)return json({error:'Layanan akun belum tersedia.'},503);
 const pool=db();
 try{
  const raw=await req.text();if(raw.length>8192)return json({error:'Permintaan terlalu besar.'},413);
  let body:any;try{body=JSON.parse(raw)}catch{return json({error:'Data tidak valid.'},400)}
  if(!body||typeof body!=='object'||Array.isArray(body))return json({error:'Data tidak valid.'},400);
  const user=await currentUser(req,pool);if(!user)return json({error:'Sesi berakhir. Masuk kembali.'},401);
  if(body.action==='profile'){
   const displayName=normalizeDisplayName(body.displayName);
   if(displayName===undefined)return json({error:'Nama tampilan maksimal 80 karakter dan tidak boleh berisi karakter kontrol.'},400);
   if(!await throttle('profile:'+user.id,pool))return json({error:'Terlalu banyak perubahan. Coba lagi dalam 15 menit.'},429);
   const result=await pool.query('UPDATE finora_users SET display_name=$1 WHERE id=$2 AND EXISTS (SELECT 1 FROM finora_sessions WHERE token_hash=$3 AND user_id=$2 AND expires_at>now()) RETURNING display_name AS "displayName"',[displayName,user.id,digest(req.cookies.get('finora_session')!.value)]);
   if(!result.rows.length)return json({error:'Sesi berakhir. Masuk kembali.'},401);
   return json({ok:true,displayName:result.rows[0].displayName});
  }
  if(body.action==='set-password'){
   const error=initialPasswordError(body.newPassword,body.confirmPassword);if(error)return json({error},400);
   if(!await throttle('initial-password:'+user.id,pool))return json({error:'Terlalu banyak percobaan. Coba lagi dalam 15 menit.'},429);
   const c=await pool.connect();try{
    await c.query('BEGIN');
    // A social-only account cannot obtain a local/password or passkey session before setting a password.
    // Require a live session minted in the last 10 minutes and retain atomic one-time initialization.
    const {rows}=await c.query("SELECT password_hash FROM finora_users WHERE id=$1 FOR UPDATE",[user.id]);
    const fresh=await c.query("SELECT 1 FROM finora_sessions WHERE user_id=$1 AND token_hash=$2 AND expires_at>now()+interval '6 days 23 hours 50 minutes' AND EXISTS(SELECT 1 FROM finora_oauth_identities WHERE user_id=$1)",[user.id,digest(req.cookies.get('finora_session')!.value)]);
    if(rows[0]?.password_hash!==SOCIAL_ONLY_PASSWORD||!fresh.rows.length){await c.query('ROLLBACK');return json({error:'Masuk ulang dengan Google atau GitHub, lalu buat kata sandi dalam 10 menit.'},403)}
    await c.query('UPDATE finora_users SET password_hash=$1 WHERE id=$2',[await hashPassword(body.newPassword),user.id]);
    await c.query('DELETE FROM finora_sessions WHERE user_id=$1',[user.id]);
    const token=await newSession(user.id,c);await c.query('COMMIT');const res=json({ok:true,activeSessions:1});sessionCookie(res,token);return res;
   }catch(e){await c.query('ROLLBACK');throw e}finally{c.release()}
  }
  if(!['password','revoke'].includes(body.action))return json({error:'Aksi tidak valid.'},400);
  if(!validCurrentPassword(body.currentPassword))return json({error:'Masukkan kata sandi saat ini.'},400);
  if(body.action==='password'){const error=passwordChangeError(body.currentPassword,body.newPassword,body.confirmPassword);if(error)return json({error},400)}
  if(!await throttle('account:'+user.email,pool))return json({error:'Terlalu banyak percobaan. Coba lagi dalam 15 menit.'},429);
  const c=await pool.connect();
  try{
   await c.query('BEGIN');
   const {rows}=await c.query('SELECT password_hash FROM finora_users WHERE id=$1 FOR UPDATE',[user.id]);
   const active=await currentUser(req,c);
   if(!active||active.id!==user.id||!rows.length){await c.query('ROLLBACK');return json({error:'Sesi berakhir. Masuk kembali.'},401)}
   if(!await verifyPassword(body.currentPassword,rows[0].password_hash)){await c.query('ROLLBACK');return json({error:'Kata sandi saat ini salah.'},403)}
   if(body.action==='password'){
    await c.query('UPDATE finora_users SET password_hash=$1 WHERE id=$2',[await hashPassword(body.newPassword),user.id]);
    await c.query('DELETE FROM finora_sessions WHERE user_id=$1',[user.id]);
    const token=await newSession(user.id,c);
    await c.query('COMMIT');const res=json({ok:true,activeSessions:1});sessionCookie(res,token);return res;
   }
   await c.query('DELETE FROM finora_sessions WHERE user_id=$1 AND token_hash<>$2',[user.id,digest(req.cookies.get('finora_session')!.value)]);
   await c.query('COMMIT');return json({ok:true,activeSessions:1});
  }catch(e){await c.query('ROLLBACK');throw e}finally{c.release()}
 }catch{return json({error:'Perubahan akun gagal. Coba lagi nanti.'},503)}finally{await pool.end()}
}
