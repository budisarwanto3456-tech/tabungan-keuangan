import {NextRequest} from 'next/server';
import {db,json,currentUser,sameOrigin,digest} from '../../../lib/neon';
import {notificationQuery,syncNotifications,detailFor} from '../../../lib/notification-server';
import {normalizePrefs} from '../../../lib/notifications';
import {pushEndpoint,vapidKeys,sendPush,validPushKeys} from '../../../lib/push';
export const runtime='nodejs';export const dynamic='force-dynamic';
async function session(req:NextRequest){const pool=db();try{return await currentUser(req,pool)}finally{await pool.end()}}
export async function GET(req:NextRequest){
 if(!process.env.DATABASE_URL)return json({configured:false},503);
 try{const user=await session(req);if(!user)return json({error:'Login Finora terlebih dahulu.'},401);
 const q=notificationQuery(process.env.DATABASE_URL);const [settings]=await q('SELECT enabled,preferences FROM finora_notification_settings WHERE user_id=$1',[user.id]);
 const items=await q('SELECT event_key,kind,title,body,created_at,read_at FROM finora_notifications WHERE user_id=$1 ORDER BY created_at DESC,event_key LIMIT 100',[user.id]);
 const [count]=await q('SELECT count(*)::integer AS count FROM finora_notification_devices WHERE user_id=$1',[user.id]);
 const [key]=await q('SELECT public_key FROM finora_push_keys WHERE id=1');
 return json({configured:true,userId:user.id,enabled:settings?.enabled??false,preferences:normalizePrefs(settings?.preferences),items,devices:count?.count??0,publicKey:key?.public_key??null});
 }catch{return json({configured:false,error:'Pusat notifikasi belum siap.'},503)}
}
export async function POST(req:NextRequest){
 if(!sameOrigin(req))return json({error:'Asal permintaan tidak valid.'},403);
 if(!process.env.DATABASE_URL)return json({error:'Database belum dikonfigurasi.'},503);
 let stage='session';
 try{const user=await session(req);if(!user)return json({error:'Login Finora terlebih dahulu.'},401);const raw=await req.text();if(raw.length>8192)return json({error:'Permintaan terlalu besar.'},413);let body:any;try{body=JSON.parse(raw)}catch{return json({error:'Permintaan tidak valid.'},400)}if(!body||typeof body!=='object'||Array.isArray(body))return json({error:'Permintaan tidak valid.'},400);if(body.userId!==undefined&&body.userId!==user.id)return json({error:'Sesi akun telah berubah.'},409);const q=notificationQuery(process.env.DATABASE_URL);
 stage=typeof body?.action==='string'&&['settings','read','sync','key','subscribe','unsubscribe','device','device-details','test'].includes(body.action)?body.action:'request';
 if(body.action==='settings'){if(typeof body.enabled!=='boolean')return json({error:'Preferensi tidak valid.'},400);const prefs=normalizePrefs(body.preferences);await q('INSERT INTO finora_notification_settings(user_id,enabled,preferences) VALUES($1,$2,$3::jsonb) ON CONFLICT(user_id) DO UPDATE SET enabled=excluded.enabled,preferences=excluded.preferences,updated_at=now()',[user.id,body.enabled,JSON.stringify(prefs)]);if(body.enabled)try{await syncNotifications(q,user.id,prefs)}catch{console.warn('Finora settings saved but reminder sync failed')}return json({ok:true})}
 if(body.action==='read'){if(typeof body.key==='string'&&body.key.length<=400)await q('UPDATE finora_notifications SET read_at=now() WHERE user_id=$1 AND event_key=$2 AND read_at IS NULL',[user.id,body.key]);else if(body.all===true)await q('UPDATE finora_notifications SET read_at=now() WHERE user_id=$1 AND read_at IS NULL',[user.id]);else return json({error:'Aksi tidak valid.'},400);return json({ok:true})}
 if(body.action==='sync'){const [s]=await q('SELECT enabled,preferences FROM finora_notification_settings WHERE user_id=$1',[user.id]);if(s?.enabled)await syncNotifications(q,user.id,s.preferences);return json({ok:true})}
 if(body.action==='key'){const [s]=await q('SELECT enabled FROM finora_notification_settings WHERE user_id=$1',[user.id]);if(!s?.enabled)return json({error:'Aktifkan notifikasi akun dulu.'},409);const key=await vapidKeys(q,true);return json({publicKey:key?.public_key})}
 if(!pushEndpoint(body.endpoint))return json({error:'Layanan push perangkat belum didukung.'},400);
 const hash=digest(body.endpoint);
 if(body.action==='subscribe'){const [s]=await q('SELECT enabled FROM finora_notification_settings WHERE user_id=$1',[user.id]);if(!s?.enabled)return json({error:'Aktifkan notifikasi akun dulu.'},409);
 const [existing]=await q('SELECT user_id FROM finora_notification_devices WHERE endpoint_hash=$1',[hash]);if(existing&&existing.user_id!==user.id)return json({error:'Perangkat terhubung ke akun lain. Hapus langganan lama dahulu.'},409);
 const previousHash=pushEndpoint(body.previousEndpoint)&&body.previousEndpoint!==body.endpoint?digest(body.previousEndpoint):null;
 const [count]=await q('SELECT count(*)::integer AS count FROM finora_notification_devices WHERE user_id=$1 AND ($2::text IS NULL OR endpoint_hash<>$2)',[user.id,previousHash]);if(!existing&&count.count>=5)return json({error:'Maksimal lima perangkat per akun.'},409);
 if(body.keys!=null&&!validPushKeys(body.keys))return json({error:'Kunci perangkat tidak valid.'},400);
 await q('INSERT INTO finora_notification_devices(endpoint_hash,user_id,endpoint,p256dh,auth_secret) VALUES($1,$2,$3,$4,$5) ON CONFLICT(endpoint_hash) DO UPDATE SET p256dh=COALESCE(excluded.p256dh,finora_notification_devices.p256dh),auth_secret=COALESCE(excluded.auth_secret,finora_notification_devices.auth_secret) WHERE finora_notification_devices.user_id=excluded.user_id',[hash,user.id,body.endpoint,body.keys?.p256dh??null,body.keys?.auth??null]);const [owner]=await q('SELECT user_id FROM finora_notification_devices WHERE endpoint_hash=$1',[hash]);if(owner?.user_id!==user.id)return json({error:'Perangkat sudah terhubung ke akun lain.'},409);if(previousHash)await q('DELETE FROM finora_notification_devices WHERE endpoint_hash=$1 AND user_id=$2',[previousHash,user.id]);return json({ok:true})}
 if(body.action==='unsubscribe'){await q('DELETE FROM finora_notification_devices WHERE endpoint_hash=$1 AND user_id=$2',[hash,user.id]);return json({ok:true})}
 if(body.action==='device'){const [row]=await q('SELECT show_details FROM finora_notification_devices WHERE endpoint_hash=$1 AND user_id=$2',[hash,user.id]);return json({registered:!!row,showDetails:!!row?.show_details})}
 if(body.action==='device-details'){
 if(typeof body.showDetails!=='boolean'||(body.showDetails&&!validPushKeys(body.keys)))return json({error:'Kunci perangkat tidak tersedia. Aktifkan ulang notifikasi HP.'},400);
 const rows=await q('UPDATE finora_notification_devices SET show_details=$3,p256dh=COALESCE($4,p256dh),auth_secret=COALESCE($5,auth_secret) WHERE endpoint_hash=$1 AND user_id=$2 RETURNING show_details',[hash,user.id,body.showDetails,body.showDetails?body.keys.p256dh:null,body.showDetails?body.keys.auth:null]);
 if(!rows.length)return json({error:'Perangkat belum terdaftar.'},409);return json({ok:true,showDetails:rows[0].show_details})}
 if(body.action==='test'){const [s]=await q('SELECT enabled FROM finora_notification_settings WHERE user_id=$1',[user.id]);if(!s?.enabled)return json({error:'Notifikasi akun dinonaktifkan.'},409);
 const claim=await q("UPDATE finora_notification_devices SET last_test_at=now() WHERE endpoint_hash=$1 AND user_id=$2 AND (last_test_at IS NULL OR last_test_at<now()-interval '2 minutes') RETURNING endpoint,p256dh,auth_secret,show_details",[hash,user.id]);if(!claim.length)return json({error:'Perangkat belum terdaftar atau tes baru dikirim. Tunggu 2 menit.'},429);
 const keys=await vapidKeys(q);if(!keys)return json({error:'Kunci push belum tersedia.'},503);
 const result=await sendPush(claim[0].endpoint,keys,process.env.FINORA_APP_ORIGIN||req.nextUrl.origin,detailFor(claim[0],{event_key:'test:'+crypto.randomUUID(),title:'Tes detail transaksi',body:'Contoh: Kopi Rp32.000 · Rekening contoh. Bukan transaksi asli.'}));if(result.expired)await q('DELETE FROM finora_notification_devices WHERE endpoint_hash=$1 AND user_id=$2',[hash,user.id]);if(!result.accepted){console.warn('Finora test push failed',result.status,result.reason);return json({code:result.expired?'expired':result.reason,error:result.expired?'Langganan push kedaluwarsa. Aktifkan kembali perangkat.':result.reason==='key'?'Kunci pengiriman push tidak dapat digunakan.':result.reason==='encryption'?'Enkripsi pesan gagal. Aktifkan ulang notifikasi perangkat.':result.reason==='network'?'Server belum dapat menjangkau layanan push HP. Coba lagi setelah 2 menit.':'Layanan push menolak pesan (HTTP '+result.status+'). Coba aktifkan ulang perangkat.'},502)}
 try{await q("INSERT INTO finora_notifications(user_id,event_key,kind,title,body) VALUES($1,$2,'test','Tes notifikasi','Layanan push menerima permintaan. Periksa panel notifikasi perangkat.')",[user.id,'test:'+crypto.randomUUID()])}catch{console.warn('Finora test accepted but inbox write failed')}return json({ok:true,accepted:true})}
 return json({error:'Aksi tidak valid.'},400);
 }catch(e){console.warn('Finora notification action failed',stage,(e as any)?.code||'unknown');return json({error:'Notifikasi gagal pada tahap '+(({test:'pengiriman tes',key:'menyiapkan kunci push',subscribe:'pendaftaran perangkat',settings:'menyimpan pengaturan',device:'memeriksa perangkat',session:'memeriksa sesi'} as Record<string,string>)[stage]||'memuat data')+'. Coba lagi.'},503)}
}

