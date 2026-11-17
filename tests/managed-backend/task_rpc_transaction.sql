-- Run through the managed database write tool; all test data and policy changes roll back.
BEGIN;
SET LOCAL ROLE service_role;
UPDATE public.agent_policies SET allowed = true, version = version + 1,
  updated_at = clock_timestamp() WHERE id = 'chatgpt-demo';
DO $$
DECLARE
  tid uuid := gen_random_uuid();
  eid uuid := gen_random_uuid();
  pv integer;
  original jsonb;
  current_state jsonb;
  proposed jsonb;
  review jsonb;
  case_name text;
  expected text;
  actual text;
  new_revision integer;
BEGIN
  SELECT version INTO pv FROM public.agent_policies WHERE id = 'chatgpt-demo';
  IF NOT EXISTS (SELECT 1 FROM public.agent_policy_history WHERE policy_id='chatgpt-demo'
    AND version=pv AND allowed=true AND provenance='merchant:passcode') THEN
    RAISE EXCEPTION 'history update not atomic';
  END IF;
  INSERT INTO public.agent_policies(id, version, allowed, updated_at)
  VALUES ('disposable-history-test',1,false,clock_timestamp());
  IF NOT EXISTS (SELECT 1 FROM public.agent_policy_history WHERE policy_id='disposable-history-test'
    AND version=1 AND allowed=false) THEN RAISE EXCEPTION 'history insert missing'; END IF;
  BEGIN
    UPDATE public.agent_policies SET allowed=true WHERE id='disposable-history-test';
    RAISE EXCEPTION 'duplicate policy version was accepted';
  EXCEPTION WHEN unique_violation THEN NULL;
  END;
  IF EXISTS (SELECT 1 FROM public.agent_policies WHERE id='disposable-history-test' AND allowed)
    THEN RAISE EXCEPTION 'history failure did not roll back policy'; END IF;

  review := jsonb_build_object('id','review-final','decision','approved','expiresAt',clock_timestamp()+interval '1 hour',
    'taskVersion',7,'policyVersion',pv,'cartHash','disposable');
  original := jsonb_build_object('status','approved','taskVersion',7,'expiresAt',clock_timestamp()+interval '1 hour',
    'reviews',jsonb_build_array(review));
  proposed := original || '{"status":"completed","order":{"reviewId":"review-final"}}'::jsonb;
  INSERT INTO public.shopping_tasks(id,state) VALUES(tid,original);

  FOREACH case_name IN ARRAY ARRAY['last_review','expired_review','task_version','policy_version','review_id','current_order','missing_review','missing_task_version','expired_approval','revision'] LOOP
    current_state := original;
    expected := CASE case_name
      WHEN 'last_review' THEN 'review_not_approved' WHEN 'expired_review' THEN 'review_expired'
      WHEN 'task_version' THEN 'review_task_version_mismatch' WHEN 'policy_version' THEN 'review_policy_version_mismatch'
      WHEN 'review_id' THEN 'order_review_mismatch' WHEN 'current_order' THEN 'order_already_exists'
      WHEN 'missing_review' THEN 'review_not_approved' WHEN 'missing_task_version' THEN 'review_task_version_mismatch'
      WHEN 'expired_approval' THEN 'approval_expired' WHEN 'revision' THEN 'revision_mismatch' END;
    CASE case_name
      WHEN 'last_review' THEN current_state := jsonb_set(original,'{reviews}',jsonb_build_array(review,review || '{"decision":"rejected"}'::jsonb));
      WHEN 'expired_review' THEN current_state := jsonb_set(original,'{reviews,0,expiresAt}',to_jsonb(clock_timestamp()-interval '1 second'));
      WHEN 'task_version' THEN current_state := jsonb_set(original,'{taskVersion}','8');
      WHEN 'policy_version' THEN current_state := jsonb_set(original,'{reviews,0,policyVersion}',to_jsonb(pv+1));
      WHEN 'review_id' THEN current_state := jsonb_set(original,'{reviews,0,id}','"different"');
      WHEN 'current_order' THEN current_state := original || '{"order":{}}'::jsonb;
      WHEN 'missing_review' THEN current_state := original - 'reviews';
      WHEN 'missing_task_version' THEN current_state := original - 'taskVersion';
      WHEN 'expired_approval' THEN current_state := jsonb_set(original,'{expiresAt}',to_jsonb(clock_timestamp()-interval '1 second'));
      ELSE NULL;
    END CASE;
    UPDATE public.shopping_tasks SET state=current_state WHERE id=tid;
    actual := NULL;
    BEGIN
      PERFORM public.agent_commit_task(tid,CASE WHEN case_name='revision' THEN 1 ELSE 0 END,proposed,'[]',pv);
    EXCEPTION WHEN SQLSTATE 'P0001' THEN GET STACKED DIAGNOSTICS actual=MESSAGE_TEXT;
    END;
    IF actual IS DISTINCT FROM expected THEN RAISE EXCEPTION 'case % expected %, got %',case_name,expected,actual; END IF;
    IF NOT EXISTS(SELECT 1 FROM public.shopping_tasks WHERE id=tid AND revision=0 AND state=current_state)
      THEN RAISE EXCEPTION 'failed completion changed task'; END IF;
  END LOOP;

  -- Transaction-start now() still predates this expiry when the actual check runs.
  current_state := jsonb_set(original,'{reviews,0,expiresAt}',to_jsonb(clock_timestamp()+interval '100 milliseconds'));
  UPDATE public.shopping_tasks SET state=current_state WHERE id=tid;
  PERFORM pg_sleep(0.2);
  actual := NULL;
  BEGIN PERFORM public.agent_commit_task(tid,0,proposed,'[]',pv);
  EXCEPTION WHEN SQLSTATE 'P0001' THEN GET STACKED DIAGNOSTICS actual=MESSAGE_TEXT; END;
  IF actual IS DISTINCT FROM 'review_expired' THEN RAISE EXCEPTION 'wall clock expiry failed'; END IF;

  UPDATE public.shopping_tasks SET state=original || '{"order":null}'::jsonb WHERE id=tid;
  new_revision := public.agent_commit_task(tid,0,proposed,jsonb_build_array(jsonb_build_object(
    'id',eid,'type','test','provenance','test:disposable','payload','{}'::jsonb)),pv);
  IF new_revision <> 1 OR NOT EXISTS(SELECT 1 FROM public.shopping_tasks WHERE id=tid AND state=proposed AND revision=1)
    OR NOT EXISTS(SELECT 1 FROM public.task_evidence WHERE id=eid AND task_id=tid)
    THEN RAISE EXCEPTION 'valid atomic completion failed'; END IF;
END;
$$;
ROLLBACK;