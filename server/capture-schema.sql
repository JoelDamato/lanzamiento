CREATE TABLE IF NOT EXISTS public.webinar_capture_sessions (
 id uuid PRIMARY KEY,
 campaign text NOT NULL,
 contact_id text NOT NULL,
 identity_hash text NOT NULL,
 attribution jsonb NOT NULL CHECK(jsonb_typeof(attribution)='object'),
 page text,
 referrer text,
 created_at timestamptz NOT NULL DEFAULT now(),
 completed_at timestamptz,
 synced_at timestamptz
);
CREATE INDEX IF NOT EXISTS webinar_capture_contact_campaign ON public.webinar_capture_sessions(contact_id,campaign,created_at);
REVOKE ALL ON public.webinar_capture_sessions FROM PUBLIC;
