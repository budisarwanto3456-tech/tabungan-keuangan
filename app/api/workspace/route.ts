import {NextRequest} from 'next/server';
import {getCloudflareContext} from '@opennextjs/cloudflare';
import {insertNotifications,notificationQuery,notifyDevices} from '../../../lib/notification-server';
import {normalizePrefs,notificationRules,transactionNotifications,jakartaDay} from '../../../lib/notifications';
import {db,json,sameOrigin,currentUser,MODULES} from '../../../lib/neon';
export const runtime='nodejs';
export const dynamic='force-dynamic';
import {validateWorkspace} from '../../../lib/financial';
const keys=Object.keys(MODULES) as (keyof typeof MODULES)[];
export async function GET(req:NextRequest){
 if(!process.env.DATABASE_URL)return json({error:'Layanan akun belum tersedia.'},503);const pool=db();try{const user=await currentUser(req,pool);if(!user)return json({error:'Silakan login.'},401);const c=await pool.connect();try{await c.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');const {rows}=await c.query('SELECT revision FROM finora_workspaces WHERE user_id=$1',[user.id]);if(!rows.length){await c.query('ROLLBACK');return json({error:'Ruang akun belum tersedia.'},404)}const data:Record<string,unknown>={};for(const k of keys){const r=await c.query('SELECT payload FROM '+MODULES[k]+' WHERE user_id=$1 ORDER BY position,record_id',[user.id]);data[k]=r.rows.map(row=>row.payload)}await c.query('COMMIT');return json({data,revision:rows[0].revision})}catch(e){await c.query('ROLLBACK');throw e}finally{c.release()}}catch{return json({error:'Layanan sedang tidak tersedia. Coba lagi.'},503)}finally{await pool.end()}
}
export async function PUT(req:NextRequest){
 if(!sameOrigin(req))return json({error:'Asal permintaan tidak valid'},403);
 if(!process.env.DATABASE_URL)return json({error:'Layanan akun belum tersedia.'},503);const pool=db();try{
 const user=await currentUser(req,pool);if(!user)return json({error:'Silakan login.'},401);
 const raw=await req.text();if(raw.length>1000000)return json({error:'Jumlah catatan melebihi batas penyimpanan.'},413);
 let body:any;try{body=JSON.parse(raw)}catch{return json({error:'Data tidak valid.'},400)}
 if(!body||typeof body!=='object'||!Number.isSafeInteger(body.revision)||body.revision<0||!body.data)return json({error:'Catatan tidak valid. Periksa kembali isinya.'},400);
 const c=await pool.connect();
 try{await c.query('BEGIN');const result=await c.query('SELECT revision FROM finora_workspaces WHERE user_id=$1 FOR UPDATE',[user.id]);if(!result.rows.length||result.rows[0].revision!==body.revision){await c.query('ROLLBACK');return json({error:'Ada perubahan dari perangkat lain. Perubahan lokal belum dibuang.'},409)}
 const previous:any={};
 for(const k of keys){const r=await c.query('SELECT payload FROM '+MODULES[k]+' WHERE user_id=$1 ORDER BY position,record_id',[user.id]);previous[k]=r.rows.map(row=>row.payload)}
 const error=validateWorkspace(body.data,previous);
 if(error){await c.query('ROLLBACK');return json({error},400)}
 for(const k of keys){
  const records=body.data[k],table=MODULES[k];
  const old=new Set(previous[k].map((x:any)=>x.id));
  const incoming=new Set(records.map((x:any)=>x.id));
  const removed=[...old].filter(id=>!incoming.has(id));
  if(removed.length)await c.query('DELETE FROM '+table+' WHERE user_id=$1 AND record_id=ANY($2::text[])',[user.id,removed]);
  if(records.length)await c.query("INSERT INTO "+table+" (user_id,record_id,position,payload) SELECT $1,x.item->>'id',x.ordinality-1,x.item FROM jsonb_array_elements($2::jsonb) WITH ORDINALITY AS x(item,ordinality) ON CONFLICT(user_id,record_id) DO UPDATE SET position=excluded.position,payload=excluded.payload WHERE "+table+".position IS DISTINCT FROM excluded.position OR "+table+".payload IS DISTINCT FROM excluded.payload",[user.id,JSON.stringify(records)]);
 }
 // Notifications use the same committed workspace snapshot. A savepoint isolates
 // notification failures from the user's actual financial records.
 let inserted:import('../../../lib/notifications').NotificationItem[]=[];await c.query('SAVEPOINT finora_notify');
 try{
  const q=async(sql:string,params:any[]=[]) => (await c.query(sql,params)).rows;
  const [setting]=await q('SELECT enabled,preferences FROM finora_notification_settings WHERE user_id=$1',[user.id]);
  if(setting?.enabled){
   const prefs=normalizePrefs(setting.preferences);
   inserted=await insertNotifications(q,user.id,[...transactionNotifications(previous,body.data,prefs),...notificationRules(body.data,prefs,jakartaDay())]);
  }
 }catch(e){await c.query('ROLLBACK TO SAVEPOINT finora_notify');console.warn('Finora notification insert failed', (e as any)?.code||'unknown')}
 await c.query('RELEASE SAVEPOINT finora_notify');
 const update=await c.query('UPDATE finora_workspaces SET revision=revision+1,updated_at=now() WHERE user_id=$1 RETURNING revision',[user.id]);await c.query('COMMIT');
 if(inserted.length>0){
  const task=notifyDevices(notificationQuery(process.env.DATABASE_URL!),user.id,process.env.FINORA_APP_ORIGIN||req.nextUrl.origin,inserted).catch(()=>console.warn('Finora background push failed'));
  try{getCloudflareContext().ctx.waitUntil(task)}catch{await task}
 }
 return json({revision:update.rows[0].revision,notificationCount:inserted.length});
 }catch(e){await c.query('ROLLBACK');throw e}finally{c.release()}
 }catch{return json({error:'Tidak berhasil menyimpan. Periksa koneksi dan coba lagi.'},503)}finally{await pool.end()}
}

