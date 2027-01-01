import type {Query} from './family-savings';
/** Same additive SQL as neon/006_family_savings.sql. Called only on first
 * authenticated family write, with the caller's DB transaction and advisory lock. */
export const FAMILY_SCHEMA_SQL=`CREATE TABLE IF NOT EXISTS finora_families (
 id uuid PRIMARY KEY,
 name text NOT NULL CHECK (length(name) BETWEEN 1 AND 80),
 owner_id uuid NOT NULL REFERENCES finora_users(id) ON DELETE RESTRICT,
 invite_hash text NOT NULL UNIQUE,
 invite_expires_at timestamptz NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS finora_family_members (
 user_id uuid PRIMARY KEY REFERENCES finora_users(id) ON DELETE CASCADE,
 family_id uuid NOT NULL REFERENCES finora_families(id) ON DELETE RESTRICT,
 joined_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS finora_family_members_family ON finora_family_members(family_id);
CREATE TABLE IF NOT EXISTS finora_family_goals (
 id uuid PRIMARY KEY,
 family_id uuid NOT NULL REFERENCES finora_families(id) ON DELETE RESTRICT,
 name text NOT NULL CHECK (length(name) BETWEEN 1 AND 80),
 target bigint NOT NULL CHECK (target BETWEEN 1 AND 1000000000000),
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(family_id,id)
);
CREATE INDEX IF NOT EXISTS finora_family_goals_family ON finora_family_goals(family_id);
CREATE TABLE IF NOT EXISTS finora_family_entries (
 id uuid PRIMARY KEY,
 family_id uuid NOT NULL,
 goal_id uuid NOT NULL,
 actor_id uuid REFERENCES finora_users(id) ON DELETE SET NULL,
 actor_name text NOT NULL CHECK (length(actor_name) BETWEEN 1 AND 80),
 amount bigint NOT NULL CHECK (amount BETWEEN -1000000000000 AND 1000000000000 AND amount <> 0),
 note text NOT NULL DEFAULT '' CHECK (length(note)<=200),
 personal_account_id text NOT NULL CHECK (length(personal_account_id) BETWEEN 1 AND 128),
 created_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(family_id,goal_id) REFERENCES finora_family_goals(family_id,id) ON DELETE RESTRICT
);
ALTER TABLE finora_family_entries ADD COLUMN IF NOT EXISTS personal_account_id text;
CREATE INDEX IF NOT EXISTS finora_family_entries_goal ON finora_family_entries(family_id,goal_id);
CREATE INDEX IF NOT EXISTS finora_family_entries_recent ON finora_family_entries(family_id,created_at DESC,id DESC);
CREATE INDEX IF NOT EXISTS finora_family_entries_actor ON finora_family_entries(family_id,actor_id) WHERE amount>0;`;
export async function familySchemaReady(q:Query):Promise<boolean>{
 const [row]=await q("SELECT to_regclass('finora_families') IS NOT NULL AND to_regclass('finora_family_members') IS NOT NULL AND to_regclass('finora_family_goals') IS NOT NULL AND to_regclass('finora_family_entries') IS NOT NULL AND EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema=current_schema() AND table_name='finora_family_entries' AND column_name='personal_account_id') AS ready");
 return row?.ready===true;
}
export async function ensureFamilySchema(q:Query){
 if(await familySchemaReady(q))return;
 await q("SELECT pg_advisory_xact_lock(hashtext('finora-family-schema-v1'))");
 if(await familySchemaReady(q))return;
 await q("SET LOCAL lock_timeout='5s'");
 // Execute individually, compatible with drivers that disallow multi-statements.
 for(const statement of FAMILY_SCHEMA_SQL.split(';').map(s=>s.trim()).filter(Boolean))await q(statement);
}
