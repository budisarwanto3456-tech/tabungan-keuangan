BEGIN;
CREATE TABLE IF NOT EXISTS finora_users (
 id uuid PRIMARY KEY,
 email text UNIQUE NOT NULL CHECK (length(email) <= 254),
 password_hash text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS finora_sessions (
 token_hash text PRIMARY KEY,
 user_id uuid NOT NULL REFERENCES finora_users(id) ON DELETE CASCADE,
 expires_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS finora_sessions_expiry ON finora_sessions(expires_at);
CREATE TABLE IF NOT EXISTS finora_login_limits (
 key text PRIMARY KEY,
 hits integer NOT NULL DEFAULT 1,
 window_start timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS finora_workspaces (
 user_id uuid PRIMARY KEY REFERENCES finora_users(id) ON DELETE CASCADE,
 revision integer NOT NULL DEFAULT 0,
 updated_at timestamptz NOT NULL DEFAULT now()
);
DO $$
DECLARE t text;
BEGIN
 FOREACH t IN ARRAY ARRAY['finora_accounts','finora_transactions','finora_goals','finora_budgets','finora_debts','finora_assets','finora_events','finora_wishlist'] LOOP
  EXECUTE format('CREATE TABLE IF NOT EXISTS %I (
    user_id uuid NOT NULL REFERENCES finora_workspaces(user_id) ON DELETE CASCADE,
    record_id text NOT NULL CHECK (length(record_id) BETWEEN 1 AND 128),
    position integer NOT NULL CHECK (position >= 0),
    payload jsonb NOT NULL CHECK (jsonb_typeof(payload) = ''object''),
    PRIMARY KEY(user_id, record_id)
  )', t);
 END LOOP;
END $$;
COMMIT;
