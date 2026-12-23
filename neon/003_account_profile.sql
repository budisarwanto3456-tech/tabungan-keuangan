-- Add an optional display name; existing users and finance records remain untouched.
ALTER TABLE finora_users ADD COLUMN IF NOT EXISTS display_name text CHECK (display_name IS NULL OR char_length(display_name) BETWEEN 1 AND 80);
