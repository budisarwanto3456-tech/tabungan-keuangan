ALTER TABLE finora_notification_devices ADD COLUMN IF NOT EXISTS p256dh text, ADD COLUMN IF NOT EXISTS auth_secret text, ADD COLUMN IF NOT EXISTS show_details boolean NOT NULL DEFAULT false;
