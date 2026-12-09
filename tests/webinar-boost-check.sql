DO $check$
DECLARE
  campaign text := 'boost-test-' || gen_random_uuid()::text;
  job public.webinar_native_jobs%ROWTYPE;
  n integer;
  remaining integer;
BEGIN
  INSERT INTO public.webinar_native_campaigns(campaign_id,boost_slot,boost_remaining)
    VALUES(campaign,9,50);
  FOR n IN 1..50 LOOP
    SELECT * INTO job FROM public.webinar_native_reserve(campaign,'priority-'||n,9,4,NULL);
    IF job.slot<>4 THEN RAISE EXCEPTION 'Priority lost'; END IF;
    SELECT * INTO job FROM public.webinar_native_reserve(campaign,'regular-'||n,9,NULL,4);
    IF job.slot<>9 OR job.routing_policy<>'temporary_boost_setter_9' THEN
      RAISE EXCEPTION 'Boost lost';
    END IF;
    SELECT * INTO job FROM public.webinar_native_reserve(campaign,'regular-'||n,9,4,NULL);
    IF job.slot<>9 THEN RAISE EXCEPTION 'Retry changed assignment'; END IF;
    SELECT boost_remaining INTO remaining FROM public.webinar_native_campaigns WHERE campaign_id=campaign;
    IF remaining<>50-n THEN RAISE EXCEPTION 'Incorrect quota'; END IF;
  END LOOP;
  SELECT * INTO job FROM public.webinar_native_reserve(campaign,'resumed',9,NULL,4);
  IF job.slot<>1 OR job.routing_policy<>'rotation_except_setter_4' THEN RAISE EXCEPTION 'Resume failed'; END IF;
  UPDATE public.webinar_native_campaigns SET boost_remaining=1,paused_slots=ARRAY[9],paused_slots_until=clock_timestamp()+interval '1 hour' WHERE campaign_id=campaign;
  SELECT * INTO job FROM public.webinar_native_reserve(campaign,'paused',9,NULL,4);
  IF job.slot=9 THEN RAISE EXCEPTION 'Boost ignored pause'; END IF;
  SELECT boost_remaining INTO remaining FROM public.webinar_native_campaigns WHERE campaign_id=campaign;
  IF remaining<>1 THEN RAISE EXCEPTION 'Pause consumed quota'; END IF;
  UPDATE public.webinar_native_campaigns SET paused_slots_until=clock_timestamp()-interval '1 second' WHERE campaign_id=campaign;
  BEGIN
    PERFORM public.webinar_native_reserve(campaign,'invalid-count',8,NULL,4);
    RAISE EXCEPTION 'Missing slot accepted';
  EXCEPTION WHEN invalid_parameter_value THEN NULL;
  END;
  DELETE FROM public.webinar_native_jobs WHERE campaign_id=campaign;
  DELETE FROM public.webinar_native_campaigns WHERE campaign_id=campaign;
END;
$check$;
