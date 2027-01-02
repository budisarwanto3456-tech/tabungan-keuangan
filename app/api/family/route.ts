import {NextRequest} from 'next/server';
import {db,json,sameOrigin,currentUser,throttle} from '../../../lib/neon';
import {familySnapshot,mutateFamily,FamilyError,type Query} from '../../../lib/family-savings';
import {ensureFamilySchema,familySchemaReady} from '../../../lib/family-schema';
export const runtime='nodejs';
export const dynamic='force-dynamic';
async function handler(req:NextRequest,write:boolean){
 if(write&&!sameOrigin(req))return json({error:'Asal permintaan tidak valid.'},403);
 if(!process.env.DATABASE_URL)return json({error:'Layanan keluarga belum tersedia.'},503);
 const pool=db();
 try{
  const user=await currentUser(req,pool);if(!user)return json({error:'Silakan masuk kembali.'},401);
  let body:any;
  if(write){
   const raw=await req.text();if(raw.length>8192)return json({error:'Permintaan terlalu besar.'},413);
   try{body=JSON.parse(raw)}catch{return json({error:'Data tidak valid.'},400)}
   if(['goal-create','goal-edit','deposit','withdraw'].includes(body?.action))return json({error:'Gunakan mode Keluarga untuk mengelola semua tabungan bersama. Muat ulang Finora.'},409);
   if(['join','create','rotate'].includes(body?.action)&&!await throttle('family:'+body.action+':'+user.id,pool))return json({error:'Terlalu banyak percobaan. Coba lagi dalam 15 menit.'},429);
  }
  const c=await pool.connect();
  try{
   await c.query(write?'BEGIN':'BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
   const q:Query=async(sql,params=[])=>(await c.query(sql,params)).rows;
   const active=await currentUser(req,c);if(!active||active.id!==user.id)throw new FamilyError('Silakan masuk kembali.',401);
   if(write)await ensureFamilySchema(q);
   else if(!await familySchemaReady(q)){await c.query('COMMIT');return json({family:null,members:[],goals:[],entries:[]})}
   const result=write?await mutateFamily(q,active,body):{};
   const snapshot=await familySnapshot(q,active);
   await c.query('COMMIT');
   return json({...snapshot,...result});
  }catch(e){await c.query('ROLLBACK');throw e}finally{c.release()}
 }catch(e){
  if(e instanceof FamilyError)return json({error:e.message},e.status);
  return json({error:'Tabungan keluarga belum tersedia. Coba lagi nanti.'},503);
 }finally{await pool.end()}
}
export const GET=(req:NextRequest)=>handler(req,false);
export const POST=(req:NextRequest)=>handler(req,true);
