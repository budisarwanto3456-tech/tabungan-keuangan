CREATE TABLE IF NOT EXISTS finora_notification_settings (
 user_id uuid PRIMARY KEY REFERENCES finora_users(id) ON DELETE CASCADE,
 enabled boolean NOT NULL DEFAULT false,
 preferences jsonb NOT NULL DEFAULT '{}'::jsonb,
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS finora_notification_devices (
 endpoint_hash text PRIMARY KEY,
 user_id uuid NOT NULL REFERENCES finora_users(id) ON DELETE CASCADE,
 endpoint text NOT NULL CHECK(length(endpoint) <= 2048),
 created_at timestamptz NOT NULL DEFAULT now(),
 last_push_day date,
 last_test_at timestamptz
);
CREATE INDEX IF NOT EXISTS finora_notification_devices_user ON finora_notification_devices(user_id);
CREATE TABLE IF NOT EXISTS finora_notifications (
 user_id uuid NOT NULL REFERENCES finora_users(id) ON DELETE CASCADE,
 event_key text NOT NULL CHECK(length(event_key) <= 400),
 kind text NOT NULL,
 title text NOT NULL,
 body text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 read_at timestamptz,
 PRIMARY KEY(user_id,event_key)
);
CREATE INDEX IF NOT EXISTS finora_notifications_recent ON finora_notifications(user_id,created_at DESC);
CREATE TABLE IF NOT EXISTS finora_push_keys (
 id integer PRIMARY KEY CHECK(id=1),
 public_key text NOT NULL,
 private_key text NOT NULL
);
