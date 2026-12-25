-- Additive migration: no changes to financial records or existing password sessions.
BEGIN;
CREATE TABLE IF NOT EXISTS finora_auth_flows (
  token_hash text PRIMARY KEY,
  kind text NOT NULL CHECK(kind IN ('register-passkey','login-passkey','oauth')),
  user_id uuid REFERENCES finora_users(id) ON DELETE CASCADE,
  session_hash text,
  payload jsonb NOT NULL,
  expires_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS finora_auth_flows_expiry ON finora_auth_flows(expires_at);
CREATE TABLE IF NOT EXISTS finora_passkeys (
  credential_id text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES finora_users(id) ON DELETE CASCADE,
  public_key text NOT NULL,
  counter bigint NOT NULL CHECK(counter>=0),
  transports jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_used_at timestamptz
);
CREATE INDEX IF NOT EXISTS finora_passkeys_user ON finora_passkeys(user_id);
CREATE TABLE IF NOT EXISTS finora_oauth_identities (
  provider text NOT NULL CHECK(provider IN ('google','github')),
  subject text NOT NULL,
  user_id uuid NOT NULL REFERENCES finora_users(id) ON DELETE CASCADE,
  label text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(provider,subject),
  UNIQUE(user_id,provider)
);
COMMIT;
