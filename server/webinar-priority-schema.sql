-- Temporary exclusions share the campaign lock and expire without a cron.
-- A finite allocation is consumed only by new non-priority reservations.
ALTER TABLE public.webinar_native_campaigns ADD COLUMN IF NOT EXISTS boost_slot integer CHECK (boost_slot BETWEEN 1 AND 50);
ALTER TABLE public.webinar_native_campaigns ADD COLUMN IF NOT EXISTS boost_remaining integer NOT NULL DEFAULT 0 CHECK (boost_remaining >= 0);
ALTER TABLE public.webinar_native_campaigns ADD COLUMN IF NOT EXISTS boost_started_at timestamptz;
ALTER TABLE public.webinar_native_campaigns ADD COLUMN IF NOT EXISTS paused_slots integer[] NOT NULL DEFAULT '{}';
ALTER TABLE public.webinar_native_campaigns ADD COLUMN IF NOT EXISTS paused_slots_until timestamptz;
-- Automatically resume setter 4 when this timestamp expires.
ALTER TABLE public.webinar_native_campaigns ADD COLUMN IF NOT EXISTS setter4_paused_until timestamptz;
-- Remaining skipped turns for setter 4; initialized only by an explicit operation.
ALTER TABLE public.webinar_native_campaigns ADD COLUMN IF NOT EXISTS setter4_skips_remaining integer NOT NULL DEFAULT 0 CHECK (setter4_skips_remaining >= 0);
-- Retain the global audit sequence and a separate round-robin cursor.
ALTER TABLE public.webinar_native_campaigns ADD COLUMN IF NOT EXISTS rotation_sequence bigint;
UPDATE public.webinar_native_campaigns SET rotation_sequence = last_sequence WHERE rotation_sequence IS NULL;
ALTER TABLE public.webinar_native_campaigns ALTER COLUMN rotation_sequence SET DEFAULT 0;
ALTER TABLE public.webinar_native_campaigns ALTER COLUMN rotation_sequence SET NOT NULL;
ALTER TABLE public.webinar_native_jobs ADD COLUMN IF NOT EXISTS routing_policy text NOT NULL DEFAULT 'round_robin';

CREATE OR REPLACE FUNCTION public.webinar_native_reserve(
  p_campaign_id text, p_contact_id text, p_total_setters integer,
  p_priority_slot integer, p_excluded_slot integer
) RETURNS SETOF public.webinar_native_jobs
LANGUAGE plpgsql SECURITY INVOKER SET search_path = public, pg_temp AS $$
DECLARE
  v_campaign public.webinar_native_campaigns%ROWTYPE;
  v_job public.webinar_native_jobs%ROWTYPE;
  v_sequence bigint;
  v_rotation bigint;
  v_slot integer;
  v_catchup boolean;
  v_paused boolean;
  v_excluded integer;
  v_blocked integer[];
  v_temporary boolean;
  v_attempts integer := 0;
  v_boost boolean := false;
BEGIN
  IF p_campaign_id IS NULL OR p_campaign_id !~ '^[A-Za-z0-9][A-Za-z0-9._:-]{0,119}$'
    OR p_contact_id IS NULL OR p_contact_id !~ '^[A-Za-z0-9][A-Za-z0-9_-]{0,119}$'
    OR p_total_setters IS NULL OR p_total_setters NOT BETWEEN 1 AND 50
    OR (p_priority_slot IS NOT NULL AND p_priority_slot NOT BETWEEN 1 AND p_total_setters)
    OR (p_excluded_slot IS NOT NULL AND (p_excluded_slot NOT BETWEEN 1 AND p_total_setters OR p_total_setters < 2))
    OR (p_priority_slot IS NOT NULL AND p_excluded_slot IS NOT NULL) THEN
    RAISE EXCEPTION 'Invalid turn reservation' USING ERRCODE = '22023';
  END IF;
  INSERT INTO public.webinar_native_campaigns (campaign_id)
    VALUES (p_campaign_id) ON CONFLICT (campaign_id) DO NOTHING;
  SELECT * INTO v_campaign FROM public.webinar_native_campaigns
    WHERE campaign_id = p_campaign_id FOR UPDATE;
  SELECT * INTO v_job FROM public.webinar_native_jobs
    WHERE campaign_id = p_campaign_id AND contact_id = p_contact_id;
  IF FOUND THEN RETURN NEXT v_job; RETURN; END IF;

  v_sequence := v_campaign.last_sequence + 1;
  v_rotation := v_campaign.rotation_sequence;
  v_paused := coalesce(v_campaign.setter4_paused_until > clock_timestamp(), false) AND p_total_setters >= 4;
  IF v_paused THEN
    p_priority_slot := NULL;
    p_excluded_slot := 4;
  END IF;
  v_temporary := coalesce(v_campaign.paused_slots_until > clock_timestamp(), false);
  v_blocked := CASE WHEN v_temporary THEN v_campaign.paused_slots ELSE ARRAY[]::integer[] END;
  IF p_priority_slot = ANY(v_blocked) THEN p_priority_slot := NULL; END IF;
  v_catchup := p_priority_slot IS NULL AND p_excluded_slot IS NULL
    AND v_campaign.setter4_skips_remaining > 0 AND p_total_setters >= 4;
  v_excluded := CASE WHEN v_catchup THEN 4 ELSE p_excluded_slot END;
  IF v_excluded IS NOT NULL THEN v_blocked := array_append(v_blocked, v_excluded); END IF;
  IF p_priority_slot IS NOT NULL THEN
    v_slot := p_priority_slot;
  ELSIF v_campaign.boost_remaining > 0 AND v_campaign.boost_slot IS NOT NULL
    AND NOT (v_campaign.boost_slot = ANY(v_blocked)) THEN
    IF v_campaign.boost_slot > p_total_setters THEN
      RAISE EXCEPTION 'Boost setter unavailable' USING ERRCODE = '22023';
    END IF;
    v_slot := v_campaign.boost_slot;
    v_boost := true;
    UPDATE public.webinar_native_campaigns SET boost_remaining = boost_remaining - 1
      WHERE campaign_id = p_campaign_id;
  ELSE
    LOOP
      v_rotation := v_rotation + 1;
      v_slot := (((v_rotation - 1) % p_total_setters) + 1)::integer;
      EXIT WHEN NOT (v_slot = ANY(v_blocked));
      IF v_catchup AND v_slot = 4 THEN
        UPDATE public.webinar_native_campaigns
          SET setter4_skips_remaining = setter4_skips_remaining - 1
          WHERE campaign_id = p_campaign_id;
      END IF;
      v_attempts := v_attempts + 1;
      IF v_attempts >= p_total_setters THEN
        RAISE EXCEPTION 'No available setters' USING ERRCODE = '22023';
      END IF;
    END LOOP;
  END IF;
  UPDATE public.webinar_native_campaigns SET last_sequence = v_sequence, rotation_sequence = v_rotation
    WHERE campaign_id = p_campaign_id;
  INSERT INTO public.webinar_native_jobs (campaign_id, contact_id, sequence, total_setters, slot, routing_policy)
    VALUES (p_campaign_id, p_contact_id, v_sequence, p_total_setters, v_slot,
      CASE WHEN v_boost THEN 'temporary_boost_setter_' || v_slot
           WHEN v_temporary AND p_priority_slot IS NOT NULL THEN 'priority_setter_4_with_pauses'
           WHEN v_temporary THEN 'rotation_with_pauses'
           WHEN v_paused THEN 'paused_except_setter_4'
           WHEN v_catchup THEN 'catchup_except_setter_4'
           WHEN p_priority_slot IS NOT NULL THEN 'priority_setter_4'
           WHEN p_excluded_slot IS NOT NULL THEN 'rotation_except_setter_4' ELSE 'round_robin' END)
    RETURNING * INTO v_job;
  RETURN NEXT v_job;
END;
$$;

-- Existing callers and rollback use the same cursor and deduplication table.
CREATE OR REPLACE FUNCTION public.webinar_native_reserve(
  p_campaign_id text, p_contact_id text, p_total_setters integer
) RETURNS SETOF public.webinar_native_jobs
LANGUAGE sql SECURITY INVOKER SET search_path = public, pg_temp AS $$
  SELECT * FROM public.webinar_native_reserve(p_campaign_id, p_contact_id, p_total_setters, NULL, NULL);
$$;
REVOKE ALL ON FUNCTION public.webinar_native_reserve(text, text, integer, integer, integer) FROM PUBLIC;
