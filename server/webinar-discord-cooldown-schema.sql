-- One shared cooldown per webhook credential hash, plus a global Discord row.
-- No webhook URL/token, contact identifier or message content is stored here.
CREATE TABLE IF NOT EXISTS public.webinar_discord_cooldowns (
  destination_key text PRIMARY KEY CHECK (destination_key = 'global' OR destination_key ~ '^[0-9a-f]{64}$'),
  blocked_until timestamptz NOT NULL DEFAULT clock_timestamp(),
  disabled boolean NOT NULL DEFAULT false,
  last_error_code text CHECK (last_error_code ~ '^[A-Z0-9_]{1,80}$'),
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
REVOKE ALL ON public.webinar_discord_cooldowns FROM PUBLIC;
