import {NextRequest} from 'next/server';
import {db,json,sameOrigin,currentUser} from '../../../lib/neon';
import {FamilyError,type Query} from '../../../lib/family-savings';
import {familySchemaReady} from '../../../lib/family-schema';
import {sharedWorkspace} from '../../../lib/family-workspace';
export const runtime='nodejs';
export const dynamic='force-dynamic';
async function handler(req:NextRequest,write:boolean){
 if(write&&!sameOrigin(req))return json({error:'Asal permintaan tidak valid.'},403);
 if(!process.env.DATABASE_URL)return json({error:'Layanan belum tersedia.'},503);
 const pool=db();
 let stage='authenticate';
 try{
  const user=await currentUser(req,pool);if(!user)return json({error:'Silakan masuk kembali.'},401);
  const expected=req.nextUrl.searchParams.get('familyId');
  if(expected!==null&&!/^[0-9a-f-]{36}$/i.test(expected))return json({error:'Identitas keluarga tidak valid.'},400);
  let body:any;
  if(write){
   if(!expected)return json({error:'Identitas keluarga wajib disertakan.'},400);
   const raw=await req.text();if(raw.length>1000000)return json({error:'Jumlah catatan melebihi batas penyimpanan.'},413);
   try{body=JSON.parse(raw)}catch{return json({error:'Data tidak valid.'},400)}
   if(!body||typeof body!=='object'||!Number.isSafeInteger(body.revision)||body.revision<0||!body.data)return json({error:'Catatan tidak valid.'},400);
  }
  stage='connect';
  const c=await pool.connect();
  try{
   await c.query('BEGIN');
   const q:Query=async(sql,params=[])=>(await c.query(sql,params)).rows;
   const active=await currentUser(req,c);if(!active||active.id!==user.id)throw new FamilyError('Silakan masuk kembali.',401);
   stage='schema';
   if(!await familySchemaReady(q))throw new FamilyError('Buat atau gabung keluarga melalui Pengaturan.',403);
   stage='workspace';
   const result=await sharedWorkspace(q,active,expected,write?body:undefined);
   stage='commit';
   await c.query('COMMIT');
   // PUT acknowledgement mirrors personal endpoint; GET returns the authoritative snapshot.
   return json(write?{revision:result.revision,notificationCount:0}:result);
  }catch(e){try{await c.query('ROLLBACK')}catch{}throw e}finally{c.release()}
 }catch(e){if(e instanceof FamilyError)return json({error:e.message},e.status);const code=(e as {code?:unknown})?.code;console.error('[finora:family-workspace]',{stage,code:typeof code==='string'&&/^[A-Z0-9]{5}$/.test(code)?code:'unknown'});return json({error:'Keuangan keluarga belum dapat dimuat. Coba lagi nanti.'},503)}finally{await pool.end()}
}
export const GET=(req:NextRequest)=>handler(req,false);
export const PUT=(req:NextRequest)=>handler(req,true);
