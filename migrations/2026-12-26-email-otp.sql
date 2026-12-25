ALTER TABLE public.finora_users ADD COLUMN IF NOT EXISTS email_verified_at timestamptz;
CREATE TABLE IF NOT EXISTS public.finora_email_challenges (
 id uuid PRIMARY KEY,
 purpose text NOT NULL CHECK (purpose IN ('register','verify','reset')),
 email text NOT NULL CHECK (length(email) BETWEEN 3 AND 254),
 user_id uuid REFERENCES public.finora_users(id) ON DELETE CASCADE,
 password_snapshot text,
 code_digest text NOT NULL CHECK (length(code_digest)=64),
 attempts smallint NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 5),
 send_count smallint NOT NULL DEFAULT 1 CHECK (send_count BETWEEN 1 AND 3),
 created_at timestamptz NOT NULL DEFAULT now(),
 sent_at timestamptz NOT NULL DEFAULT now(),
 expires_at timestamptz NOT NULL,
 CHECK ((purpose='register' AND user_id IS NULL AND password_snapshot IS NOT NULL) OR (purpose='verify' AND user_id IS NOT NULL AND password_snapshot IS NOT NULL) OR (purpose='reset' AND ((user_id IS NOT NULL AND password_snapshot IS NOT NULL) OR (user_id IS NULL AND password_snapshot IS NULL))))
);
CREATE INDEX IF NOT EXISTS finora_email_challenges_expiry ON public.finora_email_challenges(expires_at);
CREATE INDEX IF NOT EXISTS finora_email_challenges_email_purpose ON public.finora_email_challenges(email,purpose,created_at DESC);
CREATE INDEX IF NOT EXISTS finora_email_challenges_user ON public.finora_email_challenges(user_id);
REVOKE ALL ON TABLE public.finora_email_challenges FROM PUBLIC;
