-- The workflow owns the editable slot-to-setter mapping and follower action.
-- These tables only reserve turns and remember Discord delivery outcomes.
CREATE TABLE IF NOT EXISTS public.webinar_native_campaigns (
  campaign_id text PRIMARY KEY,
  last_sequence bigint NOT NULL DEFAULT 0 CHECK (last_sequence >= 0),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);

CREATE TABLE IF NOT EXISTS public.webinar_native_jobs (
  campaign_id text NOT NULL REFERENCES public.webinar_native_campaigns(campaign_id),
  contact_id text NOT NULL,
  sequence bigint NOT NULL CHECK (sequence > 0),
  total_setters integer NOT NULL CHECK (total_setters BETWEEN 1 AND 50),
  slot integer NOT NULL CHECK (slot BETWEEN 1 AND total_setters),
  setter_id text,
  setter_name text,
  status text NOT NULL DEFAULT 'awaiting_workflow'
    CHECK (status IN ('awaiting_workflow', 'pending_discord', 'complete')),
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
  CHECK ((setter_id IS NULL) = (setter_name IS NULL)),
  CHECK (status = 'awaiting_workflow' OR setter_id IS NOT NULL),
  CHECK (status <> 'complete' OR (completed_at IS NOT NULL AND discord_message_id IS NOT NULL))
);

CREATE INDEX IF NOT EXISTS webinar_native_pending_idx
  ON public.webinar_native_jobs (campaign_id, next_attempt_at, sequence)
  WHERE status = 'pending_discord';

CREATE OR REPLACE FUNCTION public.webinar_native_reserve(
  p_campaign_id text, p_contact_id text, p_total_setters integer
) RETURNS SETOF public.webinar_native_jobs
LANGUAGE plpgsql SECURITY INVOKER SET search_path = public, pg_temp AS $$
DECLARE
  v_campaign public.webinar_native_campaigns%ROWTYPE;
  v_job public.webinar_native_jobs%ROWTYPE;
  v_sequence bigint;
BEGIN
  IF p_campaign_id IS NULL OR p_campaign_id !~ '^[A-Za-z0-9][A-Za-z0-9._:-]{0,119}$'
     OR p_contact_id IS NULL OR p_contact_id !~ '^[A-Za-z0-9][A-Za-z0-9_-]{0,119}$'
     OR p_total_setters IS NULL OR p_total_setters NOT BETWEEN 1 AND 50 THEN
    RAISE EXCEPTION 'Invalid turn reservation' USING ERRCODE = '22023';
  END IF;
  INSERT INTO public.webinar_native_campaigns (campaign_id)
    VALUES (p_campaign_id) ON CONFLICT (campaign_id) DO NOTHING;
  -- Serialize the counter and deduplication in one short database transaction.
  SELECT * INTO v_campaign FROM public.webinar_native_campaigns
    WHERE campaign_id = p_campaign_id FOR UPDATE;
  SELECT * INTO v_job FROM public.webinar_native_jobs
    WHERE campaign_id = p_campaign_id AND contact_id = p_contact_id;
  IF FOUND THEN RETURN NEXT v_job; RETURN; END IF;
  v_sequence := v_campaign.last_sequence + 1;
  UPDATE public.webinar_native_campaigns SET last_sequence = v_sequence
    WHERE campaign_id = p_campaign_id;
  INSERT INTO public.webinar_native_jobs (campaign_id, contact_id, sequence, total_setters, slot)
    VALUES (p_campaign_id, p_contact_id, v_sequence, p_total_setters,
      (((v_sequence - 1) % p_total_setters) + 1)::integer)
    RETURNING * INTO v_job;
  RETURN NEXT v_job;
END;
$$;

CREATE OR REPLACE FUNCTION public.webinar_native_select_setter(
  p_campaign_id text, p_contact_id text, p_setter_id text, p_setter_name text
) RETURNS SETOF public.webinar_native_jobs
LANGUAGE plpgsql SECURITY INVOKER SET search_path = public, pg_temp AS $$
DECLARE v_job public.webinar_native_jobs%ROWTYPE;
BEGIN
  IF p_setter_id IS NULL OR p_setter_id !~ '^[A-Za-z0-9][A-Za-z0-9_-]{0,119}$'
     OR p_setter_name IS NULL OR length(btrim(p_setter_name)) NOT BETWEEN 1 AND 150 THEN
    RAISE EXCEPTION 'Invalid setter' USING ERRCODE = '22023';
  END IF;
  SELECT * INTO v_job FROM public.webinar_native_jobs
    WHERE campaign_id = p_campaign_id AND contact_id = p_contact_id FOR UPDATE;
  IF NOT FOUND THEN RETURN; END IF;
  -- First verified webhook selection wins. Concurrent/duplicate callbacks may
  -- read the saved choice but cannot rewrite it or reset delivery/backoff.
  IF v_job.setter_id IS NULL THEN
    UPDATE public.webinar_native_jobs SET setter_id = p_setter_id,
      setter_name = btrim(p_setter_name), status = 'pending_discord',
      next_attempt_at = clock_timestamp(), updated_at = clock_timestamp()
      WHERE campaign_id = p_campaign_id AND contact_id = p_contact_id
      RETURNING * INTO v_job;
  END IF;
  RETURN NEXT v_job;
END;
$$;

CREATE OR REPLACE FUNCTION public.webinar_native_claim(
  p_campaign_id text, p_contact_id text, p_limit integer, p_lease_token uuid, p_lease_seconds integer
) RETURNS SETOF public.webinar_native_jobs
LANGUAGE plpgsql SECURITY INVOKER SET search_path = public, pg_temp AS $$
BEGIN
  IF p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 25 OR p_lease_token IS NULL
     OR p_lease_seconds IS NULL OR p_lease_seconds NOT BETWEEN 30 AND 600 THEN
    RAISE EXCEPTION 'Invalid worker lease' USING ERRCODE = '22023';
  END IF;
  RETURN QUERY WITH ready AS (
    SELECT campaign_id, contact_id FROM public.webinar_native_jobs
    WHERE campaign_id = p_campaign_id
      AND (p_contact_id IS NULL OR contact_id = p_contact_id)
      AND status = 'pending_discord' AND next_attempt_at <= clock_timestamp()
      AND (lease_expires_at IS NULL OR lease_expires_at <= clock_timestamp())
    ORDER BY next_attempt_at, sequence LIMIT p_limit FOR UPDATE SKIP LOCKED
  )
  UPDATE public.webinar_native_jobs AS job SET lease_token = p_lease_token,
    lease_expires_at = clock_timestamp() + make_interval(secs => p_lease_seconds),
    attempt_count = job.attempt_count + 1, updated_at = clock_timestamp()
  FROM ready WHERE job.campaign_id = ready.campaign_id AND job.contact_id = ready.contact_id
  RETURNING job.*;
END;
$$;

CREATE OR REPLACE FUNCTION public.webinar_native_complete(
  p_campaign_id text, p_contact_id text, p_lease_token uuid, p_message_id text
) RETURNS SETOF public.webinar_native_jobs
LANGUAGE plpgsql SECURITY INVOKER SET search_path = public, pg_temp AS $$
BEGIN
  IF p_message_id IS NULL OR p_message_id !~ '^[0-9]{1,30}$' THEN
    RAISE EXCEPTION 'Invalid Discord message identifier' USING ERRCODE = '22023';
  END IF;
  RETURN QUERY UPDATE public.webinar_native_jobs SET status = 'complete',
    discord_message_id = p_message_id, completed_at = clock_timestamp(),
    lease_token = NULL, lease_expires_at = NULL, last_error_code = NULL, updated_at = clock_timestamp()
  WHERE campaign_id = p_campaign_id AND contact_id = p_contact_id
    AND lease_token = p_lease_token AND lease_expires_at > clock_timestamp()
    AND status = 'pending_discord' RETURNING *;
END;
$$;

CREATE OR REPLACE FUNCTION public.webinar_native_retry(
  p_campaign_id text, p_contact_id text, p_lease_token uuid, p_error_code text, p_delay_seconds integer
) RETURNS SETOF public.webinar_native_jobs
LANGUAGE plpgsql SECURITY INVOKER SET search_path = public, pg_temp AS $$
BEGIN
  IF p_delay_seconds IS NULL OR p_delay_seconds NOT BETWEEN 1 AND 86400
     OR p_error_code IS NULL OR p_error_code !~ '^[A-Za-z0-9_.:-]{1,160}$' THEN
    RAISE EXCEPTION 'Invalid retry parameters' USING ERRCODE = '22023';
  END IF;
  RETURN QUERY UPDATE public.webinar_native_jobs SET
    next_attempt_at = clock_timestamp() + make_interval(secs => p_delay_seconds),
    lease_token = NULL, lease_expires_at = NULL,
    last_error_code = p_error_code, updated_at = clock_timestamp()
  WHERE campaign_id = p_campaign_id AND contact_id = p_contact_id
    AND lease_token = p_lease_token AND lease_expires_at > clock_timestamp()
    AND status = 'pending_discord' RETURNING *;
END;
$$;

REVOKE ALL ON public.webinar_native_campaigns, public.webinar_native_jobs FROM PUBLIC;
REVOKE ALL ON FUNCTION public.webinar_native_reserve(text, text, integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.webinar_native_select_setter(text, text, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.webinar_native_claim(text, text, integer, uuid, integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.webinar_native_complete(text, text, uuid, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.webinar_native_retry(text, text, uuid, text, integer) FROM PUBLIC;
