import assert from 'node:assert/strict';
import {test} from 'node:test';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {ensureFamilySchema,FAMILY_SCHEMA_SQL,familySchemaReady} from '../lib/family-schema.ts';
import {sharedWorkspace,SHARED_SCHEMA_SQL,emptyShared,mutateSharedFamily,canImportPersonal} from '../lib/family-workspace.ts';
import {familyInbox} from '../lib/family-notifications.ts';
import {financialDay,mergeWorkspace,balances,validateWorkspace} from '../lib/financial.ts';
import {inviteHash,mutateFamily,familySnapshot,FamilyError} from '../lib/family-savings.ts';

test('code normalization and malformed input',()=>{
 assert.equal(inviteHash('AAAAAA-BBBBBB-CCCCCC-DDDDDD'),inviteHash('aaaaaabbbbbbccccccdddddd'));
 for(const value of [null,123,'short','x'.repeat(24)])assert.throws(()=>inviteHash(value),FamilyError);
});

test('dummy PostgreSQL family lifecycle and isolation',{skip:!process.env.FINORA_FAMILY_TEST_DATABASE},async()=>{
 const require=createRequire(import.meta.url);
 const {Pool}=require(process.env.FINORA_TEST_PG_MODULE||'pg');
 const pool=new Pool({connectionString:process.env.FINORA_FAMILY_TEST_DATABASE});
 const ids=Array.from({length:4},()=>randomUUID());
 const [owner,member,outsider,otherMember]=ids.map((id,i)=>({id,displayName:['Ayah','Ibu','Luar','Anak'][i]}));
 const run=async(user,body)=>{
  const c=await pool.connect();
  try{await c.query('BEGIN');const q=async(sql,params=[])=>(await c.query(sql,params)).rows;
   const result=body?await mutateSharedFamily(q,user,body):{};
   const snapshot=await familySnapshot(q,user);snapshot.canImportPersonal=await canImportPersonal(q,snapshot);await c.query('COMMIT');return {...snapshot,...result};
  }catch(e){await c.query('ROLLBACK');throw e}finally{c.release()}
 };
 const denied=(promise,status)=>assert.rejects(promise,e=>e instanceof FamilyError&&e.status===status);
 try{
  // Only the isolated CI service, never a production database.
  for(const file of ['001_finora.sql','002_notifications.sql','003_account_profile.sql'])await pool.query(await readFile(new URL('../neon/'+file,import.meta.url),'utf8'));
  const migration=await readFile(new URL('../neon/006_family_savings.sql',import.meta.url),'utf8');
  assert.equal(FAMILY_SCHEMA_SQL,migration.slice(migration.indexOf('CREATE TABLE'),migration.lastIndexOf('COMMIT;')).trim());
  const bootstrap=async()=>{const c=await pool.connect();try{await c.query('BEGIN');const q=async(sql,params=[])=>(await c.query(sql,params)).rows;await ensureFamilySchema(q);assert(await familySchemaReady(q));await c.query('COMMIT')}catch(e){await c.query('ROLLBACK');throw e}finally{c.release()}};
  await Promise.all([bootstrap(),bootstrap()]);
  await pool.query(migration); // verify the manual migration remains idempotent.
  for(const u of [owner,member,outsider,otherMember]){
   await pool.query('INSERT INTO finora_users(id,email,password_hash,display_name) VALUES($1,$2,$3,$4)',[u.id,u.id+'@example.invalid','dummy',u.displayName]);
   await pool.query('INSERT INTO finora_workspaces(user_id) VALUES($1)',[u.id]);
   const account={id:u.id+'-account',name:'Rekening '+u.displayName,initial:500000,type:'Bank',color:'#fff'};
   await pool.query('INSERT INTO finora_accounts(user_id,record_id,position,payload) VALUES($1,$2,0,$3)',[u.id,account.id,JSON.stringify(account)]);
  }
  const initial=await run(owner,{action:'create',name:'Keluarga uji'});
  assert.equal(initial.family.owner,true);assert(initial.code);const familyId=initial.family.id;
  assert.equal((await run(outsider)).family,null);
  await denied(run(member,{action:'join',code:'000000-000000-000000-000000'}),404);
  const joined=await run(member,{action:'join',code:initial.code});
  assert.equal(joined.family.owner,false);assert.equal(joined.members.length,2);assert(!joined.code);
  await denied(run(member,{action:'create',name:'Duplikat'}),409);
  await denied(run(member,{action:'join',code:initial.code}),409);
  await denied(run(member,{action:'rotate',familyId}),403);
  const rotated=await run(owner,{action:'rotate',familyId});
  await denied(run(otherMember,{action:'join',code:initial.code}),404);
  await run(otherMember,{action:'join',code:rotated.code});
  const goalId=randomUUID();
  const goal={action:'goal-create',familyId,name:'Dana pendidikan',target:1000000,requestId:goalId};
  await denied(run(member,goal),403);await run(owner,goal);await run(owner,goal);
  await denied(run(outsider,{action:'deposit',familyId,goalId,amount:100,requestId:randomUUID()}),403);
  await denied(run(member,{action:'deposit',familyId:randomUUID(),goalId,amount:100,requestId:randomUUID()}),409);
  await denied(run(member,{action:'deposit',familyId,goalId:randomUUID(),amount:100,requestId:randomUUID()}),404);
  for(const amount of [0,-100,1.5,'100',1000000000001])await denied(run(member,{action:'deposit',familyId,goalId,amount,requestId:randomUUID()}),400);
  const deposit={action:'deposit',familyId,goalId,amount:300000,requestId:randomUUID(),note:'Setoran ibu',accountId:member.id+'-account',revision:0};
  await denied(run(member,{...deposit,accountId:owner.id+'-account'}),400);
  await denied(run(member,{...deposit,amount:600000}),409);
  await denied(run(member,{...deposit,revision:5}),409);
  const [depositResult,duplicateResult]=await Promise.all([run(member,deposit),run(member,deposit)]);
  assert.equal(depositResult.workspace.revision,1);assert.equal(duplicateResult.workspace.revision,1);
  const ledger=depositResult.workspace.data;
  assert.equal(balances(ledger).get(member.id+'-account'),200000);
  assert.equal(ledger.tx.length,1);
  assert(validateWorkspace({...ledger,tx:[]},ledger));
  assert(validateWorkspace({...ledger,tx:ledger.tx.map(t=>({...t,amount:1}))},ledger));
  assert(validateWorkspace({...ledger,tx:[...ledger.tx,{...ledger.tx[0],id:'family:'+randomUUID()}]},ledger));
  await denied(run(member,{...deposit,amount:400000}),409);
  const snapshot=await run(owner);assert.equal(snapshot.goals[0].amount,300000);assert.equal(snapshot.entries.length,1);assert.equal(snapshot.entries[0].actorName,'Ibu');assert.equal(snapshot.members.find(m=>m.id===member.id).contribution,300000);
  assert(!JSON.stringify(snapshot).includes('@example.invalid'));
  assert.equal((await run(outsider)).goals.length,0);
  await denied(run(member,{action:'withdraw',familyId,goalId,amount:1,requestId:randomUUID()}),403);
  const withdrawal=()=>run(owner,{action:'withdraw',familyId,goalId,amount:200000,requestId:randomUUID(),accountId:owner.id+'-account',revision:0});
  const results=await Promise.allSettled([withdrawal(),withdrawal()]);
  assert.equal(results.filter(r=>r.status==='fulfilled').length,1);const withdrawn=results.find(r=>r.status==='fulfilled').value.workspace;assert.equal(balances(withdrawn.data).get(owner.id+'-account'),700000);
  assert.equal((await run(owner)).goals[0].amount,100000);
  // New workspace is shared by all members, separate from personal ledger.
  const workspaceMigration=await readFile(new URL('../neon/007_family_workspace.sql',import.meta.url),'utf8');
  assert.equal(SHARED_SCHEMA_SQL,workspaceMigration.slice(workspaceMigration.indexOf('CREATE TABLE'),workspaceMigration.lastIndexOf('COMMIT;')).trim());
  const inTx=async(fn)=>{const c=await pool.connect();try{await c.query('BEGIN');const q=async(sql,params=[])=>(await c.query(sql,params)).rows;const result=await fn(q);await c.query('COMMIT');return result}catch(e){await c.query('ROLLBACK');throw e}finally{c.release()}};
  const shared=(user,id=familyId,body)=>inTx(q=>sharedWorkspace(q,user,id,body));
  await denied(shared(outsider),403);
  const [first,second]=await Promise.all([shared(owner),shared(member)]);
  assert.equal(first.family.owner,true);assert.equal(second.family.owner,false);assert.deepEqual(first.data,second.data);assert.equal(first.revision,0);
  assert.equal(balances(first.data).get('legacy-family-savings'),100000);assert.equal(first.data.goals[0].amount,100000);
  assert.equal(first.data.tx.length,0);assert.equal(first.data.accounts.length,1,'No private accounts copied');
  await pool.query(workspaceMigration);
  const personalBefore=await pool.query('SELECT user_id,record_id,payload FROM finora_transactions ORDER BY user_id,record_id');
  const familyAccount={id:'shared-bank',name:'Bank bersama',type:'Bank',initial:500000,color:'#fff'};
  const day=financialDay(),tx={id:'shared-expense',name:'Belanja dapur',type:'expense',account:familyAccount.id,category:'Makanan & Minuman',amount:150000,date:day};
  const next={...first.data,accounts:[...first.data.accounts,familyAccount],tx:[tx],
    goals:[...first.data.goals,{id:'goal-2',name:'Pendidikan',amount:100000,target:1000000,category:'education'}],
    budgets:[{id:'budget',name:'Makanan & Minuman',amount:300000}],
    debts:[{id:'debt',name:'Utang keluarga',amount:10000,category:'Utang',date:day}],
    assets:[{id:'asset',name:'Aset keluarga',amount:500000}],
    events:[{id:'event',name:'Tagihan',amount:10000,category:'Tagihan',date:day}],
    wish:[{id:'wish',name:'Wishlist',amount:50000,date:day}]};
  // Member, not owner, can create/edit every financial module.
  const changed=await shared(member,familyId,{data:next,revision:0});
  assert.equal(changed.revision,1);assert.equal([...balances(changed.data).values()].reduce((a,b)=>a+b),450000);
  assert.deepEqual((await shared(owner)).data,changed.data);
  await denied(shared(owner,familyId,{data:next,revision:0}),409);
  const invalid={...changed.data,tx:[{...tx,amount:600000}]};
  await denied(shared(owner,familyId,{data:invalid,revision:1}),400);
  const a={...changed.data,tx:[...changed.data.tx,{id:'income-2',name:'Uang bersama',type:'income',account:familyAccount.id,category:'Lainnya',amount:100000,date:day}]};
  const b={...changed.data,wish:[...changed.data.wish,{id:'wish-2',name:'Buku',amount:50000,date:day}]};
  const parallel=await Promise.allSettled([shared(owner,familyId,{revision:1,data:a}),shared(member,familyId,{revision:1,data:b})]);
  assert.equal(parallel.filter(x=>x.status==='fulfilled').length,1);assert.equal(parallel.filter(x=>x.status==='rejected'&&x.reason.status===409).length,1);
  const latest=await shared(owner);const merged=mergeWorkspace(changed.data,parallel[0].status==='rejected'?a:b,latest.data);assert(merged);
  const saved=await shared(member,familyId,{revision:latest.revision,data:merged});assert.equal(saved.data.tx.length,2);assert.equal(saved.data.wish.length,2);
  assert.deepEqual((await pool.query('SELECT user_id,record_id,payload FROM finora_transactions ORDER BY user_id,record_id')).rows,personalBefore.rows);
  assert.equal([...balances(saved.data).values()].reduce((a,b)=>a+b),550000);
  // Read flags and notification contents are also scoped to family membership.
  for(const u of [owner,member])await pool.query("INSERT INTO finora_notification_settings(user_id,enabled,preferences) VALUES($1,true,'{}'::jsonb)",[u.id]);
  const inbox=await inTx(async q=>familyInbox(q,member,await sharedWorkspace(q,member,familyId)));
  const key=inbox.find(n=>n.event_key==='expense:shared-expense')?.event_key;assert(key);
  await inTx(async q=>familyInbox(q,member,await sharedWorkspace(q,member,familyId),{key}));
  assert((await inTx(async q=>familyInbox(q,member,await sharedWorkspace(q,member,familyId)))).find(n=>n.event_key===key).read_at);
  assert.equal((await inTx(async q=>familyInbox(q,owner,await sharedWorkspace(q,owner,familyId)))).find(n=>n.event_key===key).read_at,null);
  const other=await run(outsider,{action:'create',name:'Keluarga lainnya'});
  const otherWs=await shared(outsider,other.family.id);assert.deepEqual(otherWs.data,emptyShared());
  await denied(shared(outsider,familyId),403);await denied(shared(owner,other.family.id),403);
  await run(owner,{action:'remove',familyId,memberId:member.id});
  assert.equal((await run(member)).family,null);await denied(shared(member),403);await denied(shared(member,familyId,{revision:3,data:emptyShared()}),403);
  await denied(run(member,{...deposit,requestId:randomUUID()}),403);
  await denied(run(member,{action:'join',code:rotated.code}),404);
  assert.equal((await run(owner)).entries.length,2);
  await run(otherMember,{action:'leave',familyId});
  assert.equal((await run(otherMember)).family,null);
  await denied(run(owner,{action:'leave',familyId}),403);
  const personal=await pool.query('SELECT count(*)::int AS n FROM finora_transactions');
  assert.equal(personal.rows[0].n,2);
  // Import every financial module for newly created and existing pristine families.
  const people=Array.from({length:4},(_,i)=>({id:randomUUID(),displayName:'Import QA '+i}));
  for(const u of people){
   await pool.query('INSERT INTO finora_users(id,email,password_hash,display_name) VALUES($1,$2,$3,$4)',[u.id,u.id+'@example.invalid','dummy',u.displayName]);
   await pool.query('INSERT INTO finora_workspaces(user_id) VALUES($1)',[u.id]);
  }
  const source={accounts:[{id:'bank-1',name:'Bank dummy',initial:1000000,type:'Bank',color:'#fff'},{id:'cash-1',name:'Tunai dummy',initial:100000,type:'Cash',color:'#fff'}],
   tx:[{id:'tx-1',name:'Belanja dummy',type:'expense',amount:100000,account:'bank-1',category:'Belanja',date:day,detail:'Rincian asli',time:'11:23:45'},{id:'tx-2',name:'Transfer dummy',type:'transfer',amount:50000,account:'bank-1',to:'cash-1',category:'Transfer',date:day}],
   goals:[{id:'g-1',name:'Dana darurat',amount:100000,target:500000}],budgets:[{id:'b-1',name:'Belanja',amount:250000}],debts:[{id:'d-1',name:'Utang dummy',amount:10000,category:'Utang',date:day}],assets:[{id:'a-1',name:'Aset dummy',amount:60000}],events:[{id:'e-1',name:'Tagihan dummy',amount:50000,category:'Tagihan',date:day}],wish:[{id:'w-1',name:'Wishlist dummy',amount:150000,date:day}]};
  const tables={accounts:'finora_accounts',tx:'finora_transactions',goals:'finora_goals',budgets:'finora_budgets',debts:'finora_debts',assets:'finora_assets',events:'finora_events',wish:'finora_wishlist'};
  for(const u of [people[0],people[2]])for(const k of Object.keys(tables))for(const [i,r] of source[k].entries())await pool.query('INSERT INTO '+tables[k]+' (user_id,record_id,position,payload) VALUES($1,$2,$3,$4)',[u.id,r.id,i,JSON.stringify(r)]);
  // An unrelated member's private record must never be copied.
  await pool.query('INSERT INTO finora_accounts(user_id,record_id,position,payload) VALUES($1,$2,0,$3)',[people[1].id,'member-private',JSON.stringify({id:'member-private',name:'Private member',initial:999999,type:'Bank',color:'#fff'})]);
  const original=await pool.query('SELECT revision,user_id FROM finora_workspaces ORDER BY user_id');
  const snapshots=async()=>Promise.all(Object.keys(tables).map(k=>pool.query('SELECT user_id,record_id,position,payload FROM '+tables[k]+' ORDER BY user_id,record_id').then(r=>r.rows)));
  const originals=await snapshots();
  const seeded=await run(people[0],{action:'create',name:'Copy on create',confirmImport:true});
  assert.equal(seeded.canImportPersonal,false);await run(people[1],{action:'join',code:seeded.code});
  const seededMember=await shared(people[1],seeded.family.id);assert.deepEqual(seededMember.data,source);assert.equal(seededMember.revision,1);
  assert.equal([...balances(seededMember.data).values()].reduce((a,b)=>a+b),1000000);
  await denied(run(people[0],{action:'import-personal',familyId:seeded.family.id,confirmImport:true}),409);
  await denied(run(people[1],{action:'import-personal',familyId:seeded.family.id,confirmImport:true}),403);
  await denied(run(people[2],{action:'import-personal',familyId:seeded.family.id,confirmImport:true}),403);
  const legacy=await run(people[2],{action:'create',name:'Existing empty family'});
  assert.equal(legacy.canImportPersonal,true);await run(people[3],{action:'join',code:legacy.code});
  assert.deepEqual((await shared(people[3],legacy.family.id)).data,emptyShared());
  await denied(run(people[2],{action:'import-personal',familyId:legacy.family.id}),400);
  const attempts=await Promise.allSettled([run(people[2],{action:'import-personal',familyId:legacy.family.id,confirmImport:true}),run(people[2],{action:'import-personal',familyId:legacy.family.id,confirmImport:true})]);
  assert.equal(attempts.filter(r=>r.status==='fulfilled').length,1);
  assert.equal((await shared(people[3],legacy.family.id)).revision,1);
  assert.deepEqual((await shared(people[3],legacy.family.id)).data,source);
  assert.deepEqual(await snapshots(),originals,'Import never modifies any personal table');
  assert.deepEqual((await pool.query('SELECT revision,user_id FROM finora_workspaces ORDER BY user_id')).rows,original.rows);
  // Changes to the family after import never change private accounts.
  const familyEdit=structuredClone(source);familyEdit.tx[0].amount=150000;
  await shared(people[3],legacy.family.id,{data:familyEdit,revision:1});
  assert.deepEqual(await snapshots(),originals);
  // Existing nonempty family was never overwritten.
  await denied(run(owner,{action:'import-personal',familyId,confirmImport:true}),409);

 }finally{await pool.end()}
});
