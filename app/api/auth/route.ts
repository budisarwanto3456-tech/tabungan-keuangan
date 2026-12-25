import {NextRequest} from 'next/server';
import {db,json,sameOrigin,digest,hashPassword,verifyPassword,currentUser,newSession,sessionCookie,throttle,newId} from '../../../lib/neon';
import {SOCIAL_ONLY_PASSWORD} from '../../../lib/account';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export async function GET(req:NextRequest){
 if(!process.env.DATABASE_URL)return json({configured:false,user:null});
 const pool=db();try{await pool.query('SELECT 1 FROM finora_workspaces LIMIT 0');const user=await currentUser(req,pool);return json({configured:true,user:user??null})}catch{return json({configured:false,user:null,error:'Layanan akun belum tersedia.'},503)}finally{await pool.end()}
}
export async function POST(req:NextRequest){
 if(!sameOrigin(req))return json({error:'Asal permintaan tidak valid'},403);
 if(!process.env.DATABASE_URL)return json({error:'Layanan akun belum tersedia.'},503);
 const pool=db();try{
 const raw=await req.text();if(raw.length>8192)return json({error:'Permintaan terlalu besar'},413);let body:any;try{body=JSON.parse(raw)}catch{return json({error:'Data tidak valid'},400)}if(!body||typeof body!=='object')return json({error:'Data tidak valid'},400);const action=body.action;
 if(action==='logout'){const t=req.cookies.get('finora_session')?.value;if(t)await pool.query('DELETE FROM finora_sessions WHERE token_hash=$1',[digest(t)]);const res=json({ok:true});sessionCookie(res,'',true);return res}
 if(!['register','login'].includes(action))return json({error:'Aksi tidak valid'},400);
 const email=typeof body.email==='string'?body.email.trim().toLowerCase():'',password=body.password;
 if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email.length>254||typeof password!=='string'||password.length<12||password.length>128)return json({error:'Email valid dan kata sandi 12–128 karakter diperlukan.'},400);
 if(!await throttle('account:'+email,pool))return json({error:'Terlalu banyak percobaan. Coba lagi dalam 15 menit.'},429);
 let user:{id:string,email:string,displayName:string|null};
 if(action==='register'){
 if(process.env.FINORA_REGISTRATION_DISABLED==='true')return json({error:'Pendaftaran baru sedang ditutup.'},403);
 if(!await throttle('register-ip:'+(req.headers.get('cf-connecting-ip')||'unknown'),pool))return json({error:'Terlalu banyak pendaftaran. Coba lagi dalam 15 menit.'},429);
 const id=newId(),hash=await hashPassword(password);const c=await pool.connect();
 try{await c.query('BEGIN');await c.query('INSERT INTO finora_users(id,email,password_hash) VALUES($1,$2,$3)',[id,email,hash]);await c.query('INSERT INTO finora_workspaces(user_id) VALUES($1)',[id]);await c.query('COMMIT')}catch(e){await c.query('ROLLBACK');if((e as any).code==='23505')return json({error:'Akun tidak dapat dibuat. Silakan login.'},409);throw e}finally{c.release()}
 user={id,email,displayName:null};
 }else{
 const c=await pool.connect();try{
 await c.query('BEGIN');
 const {rows}=await c.query('SELECT id,email,password_hash,display_name AS "displayName" FROM finora_users WHERE email=$1 FOR UPDATE',[email]);const row=rows[0];
 const localPassword=!!row&&row.password_hash!==SOCIAL_ONLY_PASSWORD;
 const ok=await verifyPassword(password,localPassword?row.password_hash:'00000000000000000000000000000000:'+ '0'.repeat(128));
 if(!localPassword||!ok){await c.query('ROLLBACK');return json({error:'Email atau kata sandi salah.'},401)}
 user={id:row.id,email:row.email,displayName:row.displayName};const token=await newSession(user.id,c);await c.query('COMMIT');const res=json({user});sessionCookie(res,token);return res;
 }catch(e){await c.query('ROLLBACK');throw e}finally{c.release()}
 }
 const token=await newSession(user.id,pool);const res=json({user});sessionCookie(res,token);return res;
 }catch{return json({error:'Tidak dapat masuk saat ini. Coba lagi nanti.'},503)}finally{await pool.end()}
}
