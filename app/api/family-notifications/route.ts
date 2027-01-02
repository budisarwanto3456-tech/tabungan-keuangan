import {NextRequest} from 'next/server';
import {db,json,sameOrigin,currentUser} from '../../../lib/neon';
import {FamilyError,type Query} from '../../../lib/family-savings';
import {familySchemaReady} from '../../../lib/family-schema';
import {sharedWorkspace} from '../../../lib/family-workspace';
import {familyInbox} from '../../../lib/family-notifications';
export const runtime='nodejs';
export const dynamic='force-dynamic';
async function handler(req:NextRequest,write:boolean){
 if(write&&!sameOrigin(req))return json({error:'Asal permintaan tidak valid.'},403);
 if(!process.env.DATABASE_URL)return json({error:'Layanan belum tersedia.'},503);
 const familyId=req.nextUrl.searchParams.get('familyId');if(!familyId||!/^[0-9a-f-]{36}$/i.test(familyId))return json({error:'Identitas keluarga tidak valid.'},400);
 const pool=db();
 try{
  const user=await currentUser(req,pool);if(!user)return json({error:'Silakan masuk kembali.'},401);
  let action:any;
  if(write){const raw=await req.text();if(raw.length>2048)return json({error:'Permintaan terlalu besar.'},413);try{action=JSON.parse(raw)}catch{return json({error:'Data tidak valid.'},400)}if(!action||action.action!=='read'||!(action.all===true||(typeof action.key==='string'&&action.key.length<=400)))return json({error:'Aksi tidak valid.'},400)}
  const c=await pool.connect();try{
   await c.query('BEGIN');const q:Query=async(sql,params=[])=>(await c.query(sql,params)).rows;
   const active=await currentUser(req,c);if(!active||active.id!==user.id)throw new FamilyError('Silakan masuk kembali.',401);
   if(!await familySchemaReady(q))throw new FamilyError('Keluarga belum tersedia.',403);
   const grouped=await sharedWorkspace(q,active,familyId);
   const items=await familyInbox(q,active,grouped,action);await c.query('COMMIT');return json({items});
  }catch(e){await c.query('ROLLBACK');throw e}finally{c.release()}
 }catch(e){if(e instanceof FamilyError)return json({error:e.message},e.status);return json({error:'Notifikasi keluarga belum tersedia.'},503)}finally{await pool.end()}
}
export const GET=(req:NextRequest)=>handler(req,false);
export const POST=(req:NextRequest)=>handler(req,true);
