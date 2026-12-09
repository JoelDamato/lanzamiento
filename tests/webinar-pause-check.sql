-- Run in a transaction after the priority schema; synthetic campaign only.
DO $check$
DECLARE
  campaign text := 'pause-test-' || gen_random_uuid()::text;
  job public.webinar_native_jobs%ROWTYPE;
  n integer;
  counts integer[] := ARRAY[0,0,0,0,0,0,0,0];
BEGIN
  INSERT INTO public.webinar_native_campaigns(campaign_id,setter4_paused_until)
    VALUES(campaign,clock_timestamp()+interval '1 hour');
  FOR n IN 1..14 LOOP
    SELECT * INTO job FROM public.webinar_native_reserve(campaign,'new-'||n,8,4,NULL);
    IF job.slot=4 OR job.routing_policy<>'paused_except_setter_4' THEN RAISE EXCEPTION 'Pause failed'; END IF;
    counts[job.slot] := counts[job.slot]+1;
  END LOOP;
  IF counts<>ARRAY[2,2,2,0,2,2,2,2] THEN RAISE EXCEPTION 'Uneven rotation'; END IF;
  SELECT * INTO job FROM public.webinar_native_reserve(campaign,'new-1',8);
  IF job.sequence<>1 THEN RAISE EXCEPTION 'Retry consumed turn'; END IF;
  UPDATE public.webinar_native_campaigns SET setter4_paused_until=clock_timestamp()-interval '1 second' WHERE campaign_id=campaign;
  counts:=ARRAY[0,0,0,0,0,0,0,0];
  FOR n IN 1..8 LOOP
    SELECT * INTO job FROM public.webinar_native_reserve(campaign,'restored-'||n,8);
    counts[job.slot] := counts[job.slot]+1;
  END LOOP;
  IF counts<>ARRAY[1,1,1,1,1,1,1,1] THEN RAISE EXCEPTION 'Automatic resume failed'; END IF;
  DELETE FROM public.webinar_native_jobs WHERE campaign_id=campaign;
  DELETE FROM public.webinar_native_campaigns WHERE campaign_id=campaign;
END;
$check$;
