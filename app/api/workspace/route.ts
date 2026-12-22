import {NextRequest} from 'next/server';
import {db,json,sameOrigin,currentUser,MODULES} from '../../../lib/neon';
export const runtime='nodejs';
export const dynamic='force-dynamic';
const keys=Object.keys(MODULES) as (keyof typeof MODULES)[];
const plain=(v:any)=>v&&typeof v==='object'&&!Array.isArray(v);
const str=(v:any,max=200)=>typeof v==='string'&&v.length>0&&v.length<=max;
const money=(v:any,min=0)=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=1e14;
function valid(data:any){
 if(!plain(data))return false;
 const ids=new Map<string,Set<string>>();
 for(const k of keys){
 const list=data[k];if(!Array.isArray(list)||list.length>5000)return false;
 const seen=new Set<string>();ids.set(k,seen);
 for(const item of list){
 if(!plain(item)||!str(item.id,128)||seen.has(item.id)||!str(item.name,200))return false;
 seen.add(item.id);
 if(k==='accounts'){if(!money(item.initial)||!str(item.type,30)||!str(item.color,30))return false}
 else if(!money(item.amount,k==='goals'?0:1))return false;
 if(k==='tx'&&(!['income','expense','transfer'].includes(item.type)||!str(item.category,200)||!str(item.date,10)||!/^\d{4}-\d{2}-\d{2}$/.test(item.date)))return false;
 if(k==='goals'&&(!money(item.target,1)||item.target<item.amount))return false;
 }
 }
 return data.tx.every((t:any)=>ids.get('accounts')!.has(t.account)&&(t.type!=='transfer'||t.to!==t.account&&ids.get('accounts')!.has(t.to)));
}
export async function GET(req:NextRequest){
 if(!process.env.DATABASE_URL)return json({error:'Layanan akun belum tersedia.'},503);const pool=db();try{const user=await currentUser(req,pool);if(!user)return json({error:'Silakan login.'},401);const c=await pool.connect();try{await c.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');const {rows}=await c.query('SELECT revision FROM finora_workspaces WHERE user_id=$1',[user.id]);if(!rows.length){await c.query('ROLLBACK');return json({error:'Ruang akun belum tersedia.'},404)}const data:Record<string,unknown>={};for(const k of keys){const r=await c.query('SELECT payload FROM '+MODULES[k]+' WHERE user_id=$1 ORDER BY position,record_id',[user.id]);data[k]=r.rows.map(row=>row.payload)}await c.query('COMMIT');return json({data,revision:rows[0].revision})}catch(e){await c.query('ROLLBACK');throw e}finally{c.release()}}catch{return json({error:'Layanan sedang tidak tersedia. Coba lagi.'},503)}finally{await pool.end()}
}
export async function PUT(req:NextRequest){
 if(!sameOrigin(req))return json({error:'Asal permintaan tidak valid'},403);
 if(!process.env.DATABASE_URL)return json({error:'Layanan akun belum tersedia.'},503);const pool=db();try{
 const user=await currentUser(req,pool);if(!user)return json({error:'Silakan login.'},401);
 const raw=await req.text();if(raw.length>1000000)return json({error:'Jumlah catatan melebihi batas penyimpanan.'},413);
 let body:any;try{body=JSON.parse(raw)}catch{return json({error:'Data tidak valid.'},400)}
 if(!Number.isInteger(body.revision)||body.revision<0||!valid(body.data))return json({error:'Catatan tidak valid. Periksa kembali isinya.'},400);
 const c=await pool.connect();
 try{await c.query('BEGIN');const result=await c.query('SELECT revision FROM finora_workspaces WHERE user_id=$1 FOR UPDATE',[user.id]);if(!result.rows.length||result.rows[0].revision!==body.revision){await c.query('ROLLBACK');return json({error:'Ada perubahan dari perangkat lain. Muat ulang data melalui Pengaturan sebelum menyimpan.'},409)}
 for(const k of keys){await c.query('DELETE FROM '+MODULES[k]+' WHERE user_id=$1',[user.id]);const records=body.data[k];if(records.length)await c.query('INSERT INTO '+MODULES[k]+' (user_id,record_id,position,payload) SELECT $1,x.item->>\'id\',x.ordinality-1,x.item FROM jsonb_array_elements($2::jsonb) WITH ORDINALITY AS x(item,ordinality)',[user.id,JSON.stringify(records)])}
 const update=await c.query('UPDATE finora_workspaces SET revision=revision+1,updated_at=now() WHERE user_id=$1 RETURNING revision',[user.id]);await c.query('COMMIT');return json({revision:update.rows[0].revision});
 }catch(e){await c.query('ROLLBACK');throw e}finally{c.release()}
 }catch{return json({error:'Tidak berhasil menyimpan. Periksa koneksi dan coba lagi.'},503)}finally{await pool.end()}
}
