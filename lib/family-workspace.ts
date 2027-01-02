import {MODULE_KEYS,validateWorkspace,financialDay} from './financial.ts';
import {FamilyError,mutateFamily,familySnapshot,personalWorkspace,type Query,type FamilyUser,type FamilySnapshot} from './family-savings.ts';
export type SharedData=Record<(typeof MODULE_KEYS)[number],any[]>;
export const SHARED_SCHEMA_SQL=`CREATE TABLE IF NOT EXISTS finora_family_workspaces (
 family_id uuid PRIMARY KEY REFERENCES finora_families(id) ON DELETE RESTRICT,
 revision integer NOT NULL DEFAULT 0 CHECK (revision>=0),
 data jsonb NOT NULL CHECK (jsonb_typeof(data)='object'),
 updated_by uuid REFERENCES finora_users(id) ON DELETE SET NULL,
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS finora_family_notification_reads (
 family_id uuid NOT NULL REFERENCES finora_families(id) ON DELETE CASCADE,
 user_id uuid NOT NULL REFERENCES finora_users(id) ON DELETE CASCADE,
 event_key text NOT NULL CHECK(length(event_key)<=400),
 read_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(family_id,user_id,event_key)
);`;
export const emptyShared=():SharedData=>({accounts:[],tx:[],goals:[],budgets:[],debts:[],assets:[],events:[],wish:[]});
export async function ensureSharedSchema(q:Query){
 const ready=async()=>Boolean((await q("SELECT to_regclass('finora_family_workspaces') IS NOT NULL AND to_regclass('finora_family_notification_reads') IS NOT NULL AS ready"))[0]?.ready);
 if(await ready())return;
 await q("SELECT pg_advisory_xact_lock(hashtext('finora-family-workspace-v1'))");
 if(await ready())return;
 await q("SET LOCAL lock_timeout='5s'");
 for(const statement of SHARED_SCHEMA_SQL.split(';').map(s=>s.trim()).filter(Boolean))await q(statement);
}
export type SharedWorkspace={data:SharedData;revision:number;family:{id:string;name:string;owner:boolean}};
/** The family row serializes membership removal, legacy ledger migration and workspace updates. */
export async function sharedWorkspace(q:Query,user:FamilyUser,expectedFamily?:string|null,write?:{data:unknown;revision:number}):Promise<SharedWorkspace>{
 const [membership]=await q('SELECT family_id FROM finora_family_members WHERE user_id=$1',[user.id]);
 if(!membership||expectedFamily&&expectedFamily!==membership.family_id)throw new FamilyError('Akses keluarga tidak tersedia. Bergabung melalui Pengaturan.',403);
 await ensureSharedSchema(q);
 const [family]=await q('SELECT f.id,f.name,f.owner_id FROM finora_families f JOIN finora_family_members m ON m.family_id=f.id WHERE m.user_id=$1 AND f.id=$2 FOR UPDATE OF f',[user.id,membership.family_id]);
 if(!family||!(await q('SELECT 1 FROM finora_family_members WHERE user_id=$1 AND family_id=$2',[user.id,family.id])).length)throw new FamilyError('Akses keluarga sudah berakhir.',403);
 if(write&&expectedFamily!==family.id)throw new FamilyError('Identitas keluarga berubah.',403);
 let [current]=await q('SELECT revision,data FROM finora_family_workspaces WHERE family_id=$1',[family.id]);
 if(!current){
  const data=emptyShared();
  // Import ONLY old shared savings, once. No personal balances/transactions are copied.
  const old=await q('SELECT g.id,g.name,g.target,coalesce(sum(e.amount),0) AS amount FROM finora_family_goals g LEFT JOIN finora_family_entries e ON e.family_id=g.family_id AND e.goal_id=g.id WHERE g.family_id=$1 GROUP BY g.id ORDER BY g.created_at,g.id',[family.id]);
  data.goals=old.map(g=>({id:g.id,name:g.name,target:Math.max(Number(g.target),Number(g.amount)),amount:Number(g.amount),category:'emergency'}));
  const saved=data.goals.reduce((sum,g)=>sum+g.amount,0);
  if(saved>0)data.accounts.push({id:'legacy-family-savings',name:'Dana tabungan keluarga lama',type:'Cash',initial:saved,color:'#a6f300'});
  const error=validateWorkspace(data,undefined,financialDay());if(error)throw new FamilyError('Tabungan keluarga lama perlu diperiksa sebelum migrasi.',409);
  [current]=await q('INSERT INTO finora_family_workspaces(family_id,data,updated_by) VALUES($1,$2::jsonb,$3) RETURNING revision,data',[family.id,JSON.stringify(data),user.id]);
 }
 if(write){
  if(!Number.isSafeInteger(write.revision)||write.revision<0)throw new FamilyError('Revisi tidak valid.',400);
  if(write.revision!==current.revision)throw new FamilyError('Ada perubahan dari anggota keluarga lain. Perubahan lokal belum dibuang.',409);
  const error=validateWorkspace(write.data,current.data,financialDay());if(error)throw new FamilyError(error,400);
  [current]=await q('UPDATE finora_family_workspaces SET revision=revision+1,data=$2::jsonb,updated_by=$3,updated_at=now() WHERE family_id=$1 RETURNING revision,data',[family.id,JSON.stringify(write.data),user.id]);
 }
 return {data:current.data,revision:current.revision,family:{id:family.id,name:family.name,owner:family.owner_id===user.id}};
}


// A family can be seeded only before its first write, and never over existing records.
// The revision increments even when the source is empty, making the import one-time.
const isPristine=(workspace:{data:SharedData;revision:number})=>workspace.revision===0&&MODULE_KEYS.every(k=>Array.isArray(workspace.data[k])&&workspace.data[k].length===0);
export async function canImportPersonal(q:Query,snapshot:FamilySnapshot):Promise<boolean>{
 const f=snapshot.family;
 if(!f?.owner)return false;
 const [exists]=await q("SELECT to_regclass('finora_family_workspaces') IS NOT NULL AS ready");
 if(exists?.ready){
  const [w]=await q('SELECT revision,data FROM finora_family_workspaces WHERE family_id=$1',[f.id]);
  if(w)return isPristine(w);
 }
 // A legacy family with savings must keep its own records.
 return !(await q('SELECT 1 FROM finora_family_goals WHERE family_id=$1 LIMIT 1',[f.id])).length;
}
export async function importPersonalIntoFamily(q:Query,user:FamilyUser,familyId:string){
 const current=await sharedWorkspace(q,user,familyId);
 if(!current.family.owner)throw new FamilyError('Hanya kepala keluarga yang dapat menyalin data pribadi.',403);
 if(!isPristine(current))throw new FamilyError('Keluarga sudah memiliki riwayat atau pernah diimpor. Data keluarga tidak akan ditimpa.',409);
 // Personal writes lock this same revision row; only the authenticated owner's
 // confirmed snapshot is copied. No personal table is modified.
 const {data}=await personalWorkspace(q,user.id);
 const error=validateWorkspace(data,data,financialDay());
 if(error)throw new FamilyError('Data pribadi perlu diperiksa sebelum diimpor: '+error,409);
 if(JSON.stringify(data).length>950000)throw new FamilyError('Data pribadi terlalu besar untuk disalin sekaligus.',413);
 const [saved]=await q('UPDATE finora_family_workspaces SET revision=revision+1,data=$2::jsonb,updated_by=$3,updated_at=now() WHERE family_id=$1 AND revision=0 RETURNING revision',[familyId,JSON.stringify(data),user.id]);
 if(!saved)throw new FamilyError('Data keluarga sudah berubah. Muat ulang sebelum mencoba lagi.',409);
}
// Keep creation and optional import in the same transaction (no half-created family).
export async function mutateSharedFamily(q:Query,user:FamilyUser,body:any){
 if(body?.action==='import-personal'){
  if(body.confirmImport!==true||typeof body.familyId!=='string'||!body.familyId)throw new FamilyError('Konfirmasi penyalinan data pribadi diperlukan.',400);
  await importPersonalIntoFamily(q,user,body.familyId);
  return {};
 }
 const result=await mutateFamily(q,user,body);
 if(body?.action==='create'&&body.confirmImport===true){
  const f=(await familySnapshot(q,user)).family;
  if(!f)throw new FamilyError('Keluarga belum tersedia.',409);
  await importPersonalIntoFamily(q,user,f.id);
 }
 return result;
}
