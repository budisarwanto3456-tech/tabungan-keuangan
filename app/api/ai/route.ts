import {NextRequest} from 'next/server';
import {getCloudflareContext} from '@opennextjs/cloudflare';
import {db,currentUser,digest,json,sameOrigin} from '../../../lib/neon';
export const runtime='nodejs';
export const dynamic='force-dynamic';
const MODEL='@cf/meta/llama-3.1-8b-instruct-fp8-fast';
type Binding={run:(model:string,input:Record<string,unknown>)=>Promise<unknown>};
function binding():Binding|undefined{try{return (getCloudflareContext().env as unknown as {AI?:Binding}).AI}catch{return undefined}}
const categories=['Makanan & Minuman','Transportasi','Belanja','Tagihan','Kesehatan','Hiburan','Pendidikan','Lainnya'];
const percentage=(v:unknown)=>typeof v==='number'&&Number.isInteger(v)&&v>=-1000&&v<=1000?v:undefined;
export async function GET(){return json({configured:!!binding(),model:MODEL,loginRequired:true})}
export async function POST(req:NextRequest){
 if(!sameOrigin(req))return json({error:'Asal permintaan tidak valid'},403);
 const ai=binding();if(!ai||!process.env.DATABASE_URL)return json({error:'AI belum dapat diakses.'},503);
 const pool=db();
 try{
  const user=await currentUser(req,pool);if(!user)return json({error:'Login Finora terlebih dahulu.'},401);
  const len=Number(req.headers.get('content-length')||0);if(len>4096)return json({error:'Permintaan terlalu besar.'},413);
  const raw=await req.text();if(raw.length>4096)return json({error:'Permintaan terlalu besar.'},413);
  let b:any;try{b=JSON.parse(raw)}catch{return json({error:'Data tidak valid.'},400)}
  if(!b||b.action!=='insight'||b.consent!==true)return json({error:'Konfirmasi pengiriman ringkasan diperlukan.'},400);
  const spending=b.spendingRatio===null?null:percentage(b.spendingRatio),saving=b.savingRatio===null?null:percentage(b.savingRatio),score=percentage(b.score);
  if(spending===undefined||saving===undefined||score===undefined||score<0||score>100||!Array.isArray(b.overBudget)||b.overBudget.length>8||b.overBudget.some((c:unknown)=>typeof c!=='string'||!categories.includes(c))||!(b.topCategory===null||categories.includes(b.topCategory)))return json({error:'Ringkasan tidak valid.'},400);
  // Atomic daily limits in existing PostgreSQL table. No input content or email stored.
  const day=new Date().toISOString().slice(0,10);
  const consume=async(key:string,cap:number)=>{const r=await pool.query('INSERT INTO finora_login_limits(key,hits) VALUES($1,1) ON CONFLICT(key) DO UPDATE SET hits=finora_login_limits.hits+1 WHERE finora_login_limits.hits<$2 RETURNING hits',[digest(key),cap]);return (r.rowCount??0)>0};
  if(!await consume('ai:user:'+day+':'+user.id,5))return json({error:'Batas 5 analisis per akun per hari tercapai (UTC).'},429);
  if(!await consume('ai:global:'+day,30))return json({error:'Kuota Finora hari ini tercapai. Coba besok.'},429);
  const result=await ai.run(MODEL,{messages:[{role:'system',content:'Anda asisten edukasi pengelolaan anggaran Finora. Jawab dalam bahasa Indonesia, 3 saran praktis singkat dan tidak menghakimi, maksimum 150 kata. Nilai null berarti tidak tersedia; jangan interpretasikan sebagai nol. Gunakan hanya data ringkasan, jangan mengarang angka, jangan berikan saran produk investasi, jangan minta data pribadi. Skor adalah indikator aplikasi, bukan penilaian profesional.'},{role:'user',content:JSON.stringify({rasio_pengeluaran_terhadap_pemasukan:spending,rasio_alokasi_tabungan_terhadap_saldo:saving,skor_indikator:score,kategori_pengeluaran_terbesar:b.topCategory,kategori_melebihi_anggaran:b.overBudget})}],max_tokens:320,temperature:0.25}) as {response?:unknown};
  if(typeof result?.response!=='string'||!result.response.trim())return json({error:'AI tidak menghasilkan jawaban. Gunakan analisis aturan.'},502);
  return json({answer:result.response.trim().slice(0,2500),model:MODEL});
 }catch{return json({error:'AI sedang tidak dapat diproses atau kuota provider habis. Analisis aturan tetap tersedia.'},503)}finally{await pool.end()}
}
