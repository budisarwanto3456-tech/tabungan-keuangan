-- Independent financial workspace for every family. Existing personal data is untouched.
BEGIN;
CREATE TABLE IF NOT EXISTS finora_family_workspaces (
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
);
COMMIT;
