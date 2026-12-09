-- Run once against the server-only database; safe to run again.
-- A job is also the permanent campaign/contact assignment. Never delete or expire
-- completed jobs while the campaign can receive registration retries.
CREATE TABLE IF NOT EXISTS public.webinar_rotation_campaigns (
  campaign_id text PRIMARY KEY,
  roster jsonb NOT NULL CHECK (jsonb_typeof(roster) = 'array'),
  last_sequence bigint NOT NULL DEFAULT 0 CHECK (last_sequence >= 0),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);

CREATE TABLE IF NOT EXISTS public.webinar_rotation_jobs (
  campaign_id text NOT NULL REFERENCES public.webinar_rotation_campaigns(campaign_id),
  contact_id text NOT NULL,
  sequence bigint NOT NULL CHECK (sequence > 0),
  setter_id text NOT NULL,
  setter_name text NOT NULL,
  status text NOT NULL DEFAULT 'pending_follower'
    CHECK (status IN ('pending_follower', 'pending_discord', 'complete')),
  attempt_count integer NOT NULL DEFAULT 0 CHECK (attempt_count >= 0),
  next_attempt_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  lease_token uuid,
  lease_expires_at timestamptz,
  last_error_code varchar(160),
  discord_message_id text,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  completed_at timestamptz,
  PRIMARY KEY (campaign_id, contact_id),
  UNIQUE (campaign_id, sequence),
  CHECK ((lease_token IS NULL) = (lease_expires_at IS NULL)),
  CHECK (status <> 'complete' OR (completed_at IS NOT NULL AND discord_message_id IS NOT NULL))
);

CREATE INDEX IF NOT EXISTS webinar_rotation_pending_idx
  ON public.webinar_rotation_jobs (campaign_id, next_attempt_at, sequence)
  WHERE status IN ('pending_follower', 'pending_discord');

CREATE OR REPLACE FUNCTION public.webinar_rotation_reserve(
  p_campaign_id text, p_contact_id text, p_roster jsonb
) RETURNS SETOF public.webinar_rotation_jobs
LANGUAGE plpgsql SECURITY INVOKER SET search_path = public, pg_temp AS $$
DECLARE
  v_campaign public.webinar_rotation_campaigns%ROWTYPE;
  v_job public.webinar_rotation_jobs%ROWTYPE;
  v_roster jsonb;
  v_setter jsonb;
  v_count integer;
  v_sequence bigint;
BEGIN
  IF p_campaign_id IS NULL OR p_campaign_id !~ '^[A-Za-z0-9][A-Za-z0-9._:-]{0,119}$'
     OR p_contact_id IS NULL OR p_contact_id !~ '^[A-Za-z0-9][A-Za-z0-9_-]{0,119}$' THEN
    RAISE EXCEPTION 'Invalid campaign or contact identifier' USING ERRCODE = '22023';
  END IF;
  IF p_roster IS NULL OR jsonb_typeof(p_roster) <> 'array' THEN
    RAISE EXCEPTION 'Roster must be an array' USING ERRCODE = '22023';
  END IF;
  v_count := jsonb_array_length(p_roster);
  IF v_count < 1 OR v_count > 100 THEN
    RAISE EXCEPTION 'Roster must contain 1 to 100 setters' USING ERRCODE = '22023';
  END IF;
  IF EXISTS (
    SELECT 1 FROM jsonb_array_elements(p_roster) AS entry(item)
    WHERE jsonb_typeof(item) <> 'object'
      OR jsonb_typeof(item->'id') IS DISTINCT FROM 'string'
      OR jsonb_typeof(item->'name') IS DISTINCT FROM 'string'
      OR (item->>'id') !~ '^[A-Za-z0-9][A-Za-z0-9_-]{0,119}$'
      OR length(btrim(item->>'name')) NOT BETWEEN 1 AND 150
  ) OR (SELECT count(DISTINCT item->>'id') FROM jsonb_array_elements(p_roster) AS entry(item)) <> v_count THEN
    RAISE EXCEPTION 'Roster contains an invalid or duplicate setter' USING ERRCODE = '22023';
  END IF;
  SELECT jsonb_agg(jsonb_build_object('id', item->>'id', 'name', btrim(item->>'name')) ORDER BY ordinal)
    INTO v_roster FROM jsonb_array_elements(p_roster) WITH ORDINALITY AS entry(item, ordinal);

  INSERT INTO public.webinar_rotation_campaigns (campaign_id, roster)
    VALUES (p_campaign_id, v_roster) ON CONFLICT (campaign_id) DO NOTHING;
  -- This is the sole counter lock. Reservation, deduplication and enqueue commit
  -- atomically, including when different function instances race.
  SELECT * INTO v_campaign FROM public.webinar_rotation_campaigns
    WHERE campaign_id = p_campaign_id FOR UPDATE;
  SELECT * INTO v_job FROM public.webinar_rotation_jobs
    WHERE campaign_id = p_campaign_id AND contact_id = p_contact_id;
  IF FOUND THEN
    RETURN NEXT v_job;
    RETURN;
  END IF;
  IF v_campaign.roster <> v_roster THEN
    RAISE EXCEPTION 'Campaign roster changed; explicit migration required' USING ERRCODE = '22023';
  END IF;
  v_sequence := v_campaign.last_sequence + 1;
  v_setter := v_campaign.roster->(((v_sequence - 1) % v_count)::integer);
  UPDATE public.webinar_rotation_campaigns SET last_sequence = v_sequence
    WHERE campaign_id = p_campaign_id;
  INSERT INTO public.webinar_rotation_jobs (campaign_id, contact_id, sequence, setter_id, setter_name)
    VALUES (p_campaign_id, p_contact_id, v_sequence, v_setter->>'id', v_setter->>'name')
    RETURNING * INTO v_job;
  RETURN NEXT v_job;
END;
$$;

CREATE OR REPLACE FUNCTION public.webinar_rotation_claim(
  p_campaign_id text, p_contact_id text, p_limit integer, p_lease_token uuid, p_lease_seconds integer
) RETURNS SETOF public.webinar_rotation_jobs
LANGUAGE plpgsql SECURITY INVOKER SET search_path = public, pg_temp AS $$
BEGIN
  IF p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 25 OR p_lease_token IS NULL
     OR p_lease_seconds IS NULL OR p_lease_seconds NOT BETWEEN 30 AND 600 THEN
    RAISE EXCEPTION 'Invalid worker lease' USING ERRCODE = '22023';
  END IF;
  RETURN QUERY
    WITH ready AS (
      SELECT campaign_id, contact_id FROM public.webinar_rotation_jobs
      WHERE campaign_id = p_campaign_id
        AND (p_contact_id IS NULL OR contact_id = p_contact_id)
        AND status IN ('pending_follower', 'pending_discord')
        AND next_attempt_at <= clock_timestamp()
        AND (lease_expires_at IS NULL OR lease_expires_at <= clock_timestamp())
      ORDER BY next_attempt_at, sequence
      LIMIT p_limit FOR UPDATE SKIP LOCKED
    )
    UPDATE public.webinar_rotation_jobs AS job
    SET lease_token = p_lease_token,
        lease_expires_at = clock_timestamp() + make_interval(secs => p_lease_seconds),
        attempt_count = job.attempt_count + 1, updated_at = clock_timestamp()
    FROM ready WHERE job.campaign_id = ready.campaign_id AND job.contact_id = ready.contact_id
    RETURNING job.*;
END;
$$;

CREATE OR REPLACE FUNCTION public.webinar_rotation_follower_done(
  p_campaign_id text, p_contact_id text, p_lease_token uuid
) RETURNS SETOF public.webinar_rotation_jobs
LANGUAGE sql SECURITY INVOKER SET search_path = public, pg_temp AS $$
  UPDATE public.webinar_rotation_jobs SET status = 'pending_discord',
    last_error_code = NULL, updated_at = clock_timestamp()
  WHERE campaign_id = p_campaign_id AND contact_id = p_contact_id
    AND lease_token = p_lease_token AND lease_expires_at > clock_timestamp()
    AND status IN ('pending_follower', 'pending_discord') RETURNING *;
$$;

CREATE OR REPLACE FUNCTION public.webinar_rotation_complete(
  p_campaign_id text, p_contact_id text, p_lease_token uuid, p_message_id text
) RETURNS SETOF public.webinar_rotation_jobs
LANGUAGE plpgsql SECURITY INVOKER SET search_path = public, pg_temp AS $$
BEGIN
  IF p_message_id IS NULL OR p_message_id !~ '^[0-9]{1,30}$' THEN
    RAISE EXCEPTION 'Invalid Discord message identifier' USING ERRCODE = '22023';
  END IF;
  RETURN QUERY UPDATE public.webinar_rotation_jobs SET status = 'complete',
    discord_message_id = p_message_id, completed_at = clock_timestamp(),
    lease_token = NULL, lease_expires_at = NULL, last_error_code = NULL, updated_at = clock_timestamp()
  WHERE campaign_id = p_campaign_id AND contact_id = p_contact_id
    AND lease_token = p_lease_token AND lease_expires_at > clock_timestamp()
    AND status = 'pending_discord' RETURNING *;
END;
$$;

CREATE OR REPLACE FUNCTION public.webinar_rotation_retry(
  p_campaign_id text, p_contact_id text, p_lease_token uuid, p_error_code text, p_delay_seconds integer
) RETURNS SETOF public.webinar_rotation_jobs
LANGUAGE plpgsql SECURITY INVOKER SET search_path = public, pg_temp AS $$
BEGIN
  IF p_delay_seconds IS NULL OR p_delay_seconds NOT BETWEEN 1 AND 86400
     OR p_error_code IS NULL OR p_error_code !~ '^[A-Za-z0-9_.:-]{1,160}$' THEN
    RAISE EXCEPTION 'Invalid retry parameters' USING ERRCODE = '22023';
  END IF;
  RETURN QUERY UPDATE public.webinar_rotation_jobs SET
    next_attempt_at = clock_timestamp() + make_interval(secs => p_delay_seconds),
    lease_token = NULL, lease_expires_at = NULL,
    last_error_code = p_error_code, updated_at = clock_timestamp()
  WHERE campaign_id = p_campaign_id AND contact_id = p_contact_id
    AND lease_token = p_lease_token AND lease_expires_at > clock_timestamp()
    AND status IN ('pending_follower', 'pending_discord') RETURNING *;
END;
$$;

-- Credentials are server-only. The connection owner keeps access; anonymous
-- database roles do not receive access through PostgreSQL's public role.
REVOKE ALL ON public.webinar_rotation_campaigns, public.webinar_rotation_jobs FROM PUBLIC;
REVOKE ALL ON FUNCTION public.webinar_rotation_reserve(text, text, jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.webinar_rotation_claim(text, text, integer, uuid, integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.webinar_rotation_follower_done(text, text, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.webinar_rotation_complete(text, text, uuid, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.webinar_rotation_retry(text, text, uuid, text, integer) FROM PUBLIC;
