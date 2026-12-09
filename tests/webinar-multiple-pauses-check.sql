DO $check$
DECLARE
  campaign text := 'multi-pause-test-' || gen_random_uuid()::text;
  job public.webinar_native_jobs%ROWTYPE;
  n integer;
  counts integer[] := ARRAY[0,0,0,0,0,0,0,0];
BEGIN
  INSERT INTO public.webinar_native_campaigns(campaign_id,paused_slots,paused_slots_until)
    VALUES(campaign,ARRAY[6,8],clock_timestamp()+interval '1 hour');
  FOR n IN 1..12 LOOP
    SELECT * INTO job FROM public.webinar_native_reserve(campaign,'normal-'||n,8);
    counts[job.slot]:=counts[job.slot]+1;
  END LOOP;
  IF counts<>ARRAY[2,2,2,2,2,0,2,0] THEN RAISE EXCEPTION 'Pause rotation failed'; END IF;
  SELECT * INTO job FROM public.webinar_native_reserve(campaign,'priority',8,4,NULL);
  IF job.slot<>4 THEN RAISE EXCEPTION 'Priority lost'; END IF;
  counts:=ARRAY[0,0,0,0,0,0,0,0];
  FOR n IN 1..10 LOOP
    SELECT * INTO job FROM public.webinar_native_reserve(campaign,'regular-'||n,8,NULL,4);
    counts[job.slot]:=counts[job.slot]+1;
  END LOOP;
  IF counts<>ARRAY[2,2,2,0,2,0,2,0] THEN RAISE EXCEPTION 'Priority remainder failed'; END IF;
  SELECT * INTO job FROM public.webinar_native_reserve(campaign,'priority',8,NULL,4);
  IF job.slot<>4 OR job.sequence<>13 THEN RAISE EXCEPTION 'Retry changed assignment'; END IF;
  SELECT * INTO job FROM public.webinar_native_reserve(campaign,'paused-priority',8,8,NULL);
  IF job.slot IN (6,8) THEN RAISE EXCEPTION 'Priority bypassed pause'; END IF;
  UPDATE public.webinar_native_campaigns SET paused_slots_until=clock_timestamp()-interval '1 second' WHERE campaign_id=campaign;
  counts:=ARRAY[0,0,0,0,0,0,0,0];
  FOR n IN 1..8 LOOP
    SELECT * INTO job FROM public.webinar_native_reserve(campaign,'resumed-'||n,8);
    counts[job.slot]:=counts[job.slot]+1;
  END LOOP;
  IF counts<>ARRAY[1,1,1,1,1,1,1,1] THEN RAISE EXCEPTION 'Resume failed'; END IF;
  DELETE FROM public.webinar_native_jobs WHERE campaign_id=campaign;
  DELETE FROM public.webinar_native_campaigns WHERE campaign_id=campaign;
END;
$check$;
