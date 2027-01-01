import {createHash,randomBytes,randomUUID} from 'node:crypto';
export type FamilyUser={id:string;displayName?:string|null};
export type Query=(sql:string,params?:any[])=>Promise<any[]>;
export class FamilyError extends Error {status:number;constructor(message:string,status=400){super(message);this.status=status}}
const fail=(message:string,status=400):never=>{throw new FamilyError(message,status)};
const limit=1000000000000;
const uuid=(v:unknown):string=>{
 if(typeof v!=='string'||! /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v))return fail('Identitas catatan tidak valid.');
 return v.toLowerCase();
};
const clean=(v:unknown,max:number,required=true):string=>{
 if(typeof v!=='string'||v.trim().length>max||(required&&!v.trim())||/[\x00-\x1f\x7f]/.test(v))return fail('Periksa teks yang dimasukkan.');
 return v.trim();
};
const amount=(v:unknown):number=>{
 if(typeof v!=='number'||!Number.isSafeInteger(v)||v<1||v>limit)return fail('Nominal harus berupa Rupiah bulat, minimal Rp1 dan maksimal Rp1 triliun.');
 return v;
};
export function inviteHash(code:unknown){
 if(typeof code!=='string')return fail('Kode keluarga tidak valid.');
 const normalized=code.trim().replace(/[-\s]/g,'').toUpperCase();
 if(!/^[A-F0-9]{24}$/.test(normalized))return fail('Kode keluarga tidak valid.');
 return createHash('sha256').update(normalized).digest('hex');
}
function newInvite(){const raw=randomBytes(12).toString('hex').toUpperCase();return raw.match(/.{1,6}/g)!.join('-')}
export type FamilySnapshot={
 family:null|{id:string;name:string;owner:boolean;inviteExpiresAt:string};
 members:{id:string;name:string;owner:boolean;contribution:number}[];
 goals:{id:string;name:string;target:number;amount:number}[];
 entries:{id:string;goalId:string;goalName:string;actorName:string;amount:number;note:string;createdAt:string}[];
};
export async function familySnapshot(q:Query,user:FamilyUser):Promise<FamilySnapshot>{
 const [f]=await q('SELECT f.id,f.name,f.owner_id,f.invite_expires_at FROM finora_family_members m JOIN finora_families f ON f.id=m.family_id WHERE m.user_id=$1',[user.id]);
 if(!f)return {family:null,members:[],goals:[],entries:[]};
 const members=await q("SELECT m.user_id AS id,coalesce(u.display_name,'Anggota '||left(u.id::text,6)) AS name,(m.user_id=$2) AS owner,coalesce((SELECT sum(e.amount) FROM finora_family_entries e WHERE e.family_id=m.family_id AND e.actor_id=m.user_id AND e.amount>0),0) AS contribution FROM finora_family_members m JOIN finora_users u ON u.id=m.user_id WHERE m.family_id=$1 ORDER BY owner DESC,m.joined_at,m.user_id",[f.id,f.owner_id]);
 const goals=await q('SELECT g.id,g.name,g.target,coalesce(sum(e.amount),0) AS amount FROM finora_family_goals g LEFT JOIN finora_family_entries e ON e.family_id=g.family_id AND e.goal_id=g.id WHERE g.family_id=$1 GROUP BY g.id ORDER BY g.created_at,g.id',[f.id]);
 const entries=await q('SELECT e.id,e.goal_id AS "goalId",g.name AS "goalName",e.actor_name AS "actorName",e.amount,e.note,e.created_at AS "createdAt" FROM finora_family_entries e JOIN finora_family_goals g ON g.family_id=e.family_id AND g.id=e.goal_id WHERE e.family_id=$1 ORDER BY e.created_at DESC,e.id DESC LIMIT 100',[f.id]);
 return {family:{id:f.id,name:f.name,owner:f.owner_id===user.id,inviteExpiresAt:f.invite_expires_at},members:members.map(m=>({...m,contribution:Number(m.contribution)})),goals:goals.map(g=>({...g,target:Number(g.target),amount:Number(g.amount)})),entries:entries.map(e=>({...e,amount:Number(e.amount)}))};
}
// Caller starts a transaction. The family row serializes all membership and ledger mutations.
export async function mutateFamily(q:Query,user:FamilyUser,body:any):Promise<{code?:string}>{
 if(!body||typeof body!=='object'||Array.isArray(body))return fail('Data tidak valid.');
 const action=body.action;
 if(action==='create'||action==='join'){
  // One family per account, including concurrent requests from separate devices.
  await q('SELECT id FROM finora_users WHERE id=$1 FOR UPDATE',[user.id]);
  if((await q('SELECT 1 FROM finora_family_members WHERE user_id=$1',[user.id])).length)return fail('Akun sudah tergabung dalam keluarga.',409);
  if(action==='create'){
   const name=clean(body.name,80),id=randomUUID(),code=newInvite();
   await q("INSERT INTO finora_families(id,name,owner_id,invite_hash,invite_expires_at) VALUES($1,$2,$3,$4,now()+interval '7 days')",[id,name,user.id,inviteHash(code)]);
   await q('INSERT INTO finora_family_members(user_id,family_id) VALUES($1,$2)',[user.id,id]);
   return {code};
  }
  const [f]=await q('SELECT id FROM finora_families WHERE invite_hash=$1 AND invite_expires_at>now() FOR UPDATE',[inviteHash(body.code)]);
  if(!f)return fail('Kode keluarga tidak valid atau kedaluwarsa.',404);
  const [count]=await q('SELECT count(*)::int AS n FROM finora_family_members WHERE family_id=$1',[f.id]);
  if(count.n>=20)return fail('Keluarga sudah mencapai 20 anggota.',409);
  await q('INSERT INTO finora_family_members(user_id,family_id) VALUES($1,$2)',[user.id,f.id]);return {};
 }
 const [f]=await q('SELECT f.id,f.owner_id FROM finora_families f JOIN finora_family_members m ON m.family_id=f.id WHERE m.user_id=$1 FOR UPDATE OF f',[user.id]);
 if(!f||!(await q('SELECT 1 FROM finora_family_members WHERE family_id=$1 AND user_id=$2',[f.id,user.id])).length)return fail('Kamu belum tergabung dalam keluarga.',403);
 const owner=f.owner_id===user.id;
 if(body.familyId!==f.id)return fail('Keluarga sudah berubah. Muat ulang halaman.',409);
 if(action==='leave'){
  if(owner)return fail('Kepala keluarga tidak dapat keluar pada versi ini.',403);
  await q('DELETE FROM finora_family_members WHERE family_id=$1 AND user_id=$2',[f.id,user.id]);return {};
 }
 if(['rotate','remove','goal-create','goal-edit','withdraw'].includes(action)&&!owner)return fail('Hanya kepala keluarga yang dapat melakukan tindakan ini.',403);
 if(action==='rotate'){
  const code=newInvite();await q("UPDATE finora_families SET invite_hash=$1,invite_expires_at=now()+interval '7 days' WHERE id=$2",[inviteHash(code),f.id]);return {code};
 }
 if(action==='remove'){
  const member=uuid(body.memberId);if(member===user.id)return fail('Kepala keluarga tidak dapat dikeluarkan.');
  // Revoke all outstanding invites when removing a member.
  await q('DELETE FROM finora_family_members WHERE family_id=$1 AND user_id=$2',[f.id,member]);
  await q('UPDATE finora_families SET invite_expires_at=now() WHERE id=$1',[f.id]);return {};
 }
 if(action==='goal-create'){
  const name=clean(body.name,80),target=amount(body.target),id=uuid(body.requestId);
  const [prior]=await q('SELECT name,target FROM finora_family_goals WHERE id=$1 AND family_id=$2',[id,f.id]);
  if(prior){if(prior.name!==name||Number(prior.target)!==target)return fail('Permintaan sudah digunakan.',409);return {}}
  const [count]=await q('SELECT count(*)::int AS n FROM finora_family_goals WHERE family_id=$1',[f.id]);
  if(count.n>=50)return fail('Maksimal 50 target keluarga.',409);
  await q('INSERT INTO finora_family_goals(id,family_id,name,target) VALUES($1,$2,$3,$4)',[id,f.id,name,target]);return {};
 }
 if(!['goal-edit','deposit','withdraw'].includes(action))return fail('Aksi tidak valid.');
 const goalId=uuid(body.goalId);
 const [g]=await q('SELECT id FROM finora_family_goals WHERE family_id=$1 AND id=$2',[f.id,goalId]);
 if(!g)return fail('Target tidak ditemukan.',404);
 if(action==='goal-edit'){
  await q('UPDATE finora_family_goals SET name=$1,target=$2 WHERE family_id=$3 AND id=$4',[clean(body.name,80),amount(body.target),f.id,goalId]);return {};
 }
 const id=uuid(body.requestId),value=amount(body.amount)*(action==='withdraw'?-1:1),note=clean(body.note??'',200,false);
 const [prior]=await q('SELECT goal_id,actor_id,amount,note FROM finora_family_entries WHERE family_id=$1 AND id=$2',[f.id,id]);
 if(prior){
  if(prior.goal_id!==goalId||prior.actor_id!==user.id||Number(prior.amount)!==value||prior.note!==note)return fail('Permintaan sudah digunakan.',409);
  return {};
 }
 const [sum]=await q('SELECT coalesce(sum(amount),0) AS amount FROM finora_family_entries WHERE family_id=$1 AND goal_id=$2',[f.id,goalId]);
 const next=Number(sum.amount)+value;
 if(next<0||next>limit)return fail(next<0?'Dana tabungan tidak mencukupi.':'Dana target melebihi batas pencatatan.',409);
 const actorName=(user.displayName||'Anggota '+user.id.slice(0,6)).slice(0,80);
 await q('INSERT INTO finora_family_entries(id,family_id,goal_id,actor_id,actor_name,amount,note) VALUES($1,$2,$3,$4,$5,$6,$7)',[id,f.id,goalId,user.id,actorName,value,note]);return {};
}
