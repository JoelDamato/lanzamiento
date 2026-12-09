BEGIN;
SET LOCAL lock_timeout='3s';
CREATE TABLE IF NOT EXISTS public.webinar_registration_attribution (
 id uuid PRIMARY KEY,
 received_at timestamptz NOT NULL,
 recorded_at timestamptz NOT NULL DEFAULT now(),
 contact_id text NOT NULL,
 webinar_key text NOT NULL,
 page text,
 referrer text,
 attribution jsonb NOT NULL CHECK(jsonb_typeof(attribution)='object'),
 previous_contact_attribution jsonb NOT NULL CHECK(jsonb_typeof(previous_contact_attribution)='object')
);
CREATE INDEX IF NOT EXISTS webinar_registration_contact_time ON public.webinar_registration_attribution(contact_id,received_at);
REVOKE ALL ON public.webinar_registration_attribution FROM PUBLIC;
CREATE OR REPLACE FUNCTION public.webinar_registration_immutable() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'Registration attribution is append-only'; END $$;
DROP TRIGGER IF EXISTS registration_immutable ON public.webinar_registration_attribution;
CREATE TRIGGER registration_immutable BEFORE UPDATE OR DELETE ON public.webinar_registration_attribution FOR EACH ROW EXECUTE FUNCTION public.webinar_registration_immutable();
COMMIT;
