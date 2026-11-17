CREATE TABLE public.agent_policy_history (
  policy_id text NOT NULL,
  version int NOT NULL,
  allowed boolean NOT NULL,
  changed_at timestamptz NOT NULL,
  provenance text NOT NULL DEFAULT 'merchant:passcode',
  PRIMARY KEY (policy_id, version)
);
GRANT ALL ON public.agent_policy_history TO service_role;
REVOKE ALL ON public.agent_policy_history FROM PUBLIC, anon, authenticated;
ALTER TABLE public.agent_policy_history ENABLE ROW LEVEL SECURITY;

-- Serialize baseline capture against policy changes; never reset the live policy.
LOCK TABLE public.agent_policies IN SHARE ROW EXCLUSIVE MODE;
INSERT INTO public.agent_policy_history (policy_id, version, allowed, changed_at)
SELECT id, version, allowed, updated_at FROM public.agent_policies;

CREATE FUNCTION public.agent_record_policy_history()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.agent_policy_history (policy_id, version, allowed, changed_at)
  VALUES (NEW.id, NEW.version, NEW.allowed, NEW.updated_at);
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.agent_record_policy_history() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.agent_record_policy_history() TO service_role;
CREATE TRIGGER agent_policies_record_history
AFTER INSERT OR UPDATE ON public.agent_policies
FOR EACH ROW EXECUTE FUNCTION public.agent_record_policy_history();

CREATE OR REPLACE FUNCTION public.agent_commit_task(p_id uuid, p_revision int, p_state jsonb, p_events jsonb, p_policy_version int DEFAULT NULL)
RETURNS int LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_pol public.agent_policies%ROWTYPE;
  v_task public.shopping_tasks%ROWTYPE;
  v_review jsonb;
  v_new int;
  e jsonb;
BEGIN
  IF p_state->>'status' = 'completed' AND p_policy_version IS NULL THEN
    RAISE EXCEPTION 'policy_version_required' USING ERRCODE = 'P0001';
  END IF;

  IF p_policy_version IS NOT NULL THEN
    SELECT * INTO v_pol FROM public.agent_policies WHERE id = 'chatgpt-demo' FOR SHARE;
    IF NOT FOUND OR NOT v_pol.allowed THEN RAISE EXCEPTION 'policy_denied' USING ERRCODE = 'P0001'; END IF;
    IF v_pol.version <> p_policy_version THEN RAISE EXCEPTION 'policy_version_mismatch' USING ERRCODE = 'P0001'; END IF;
  END IF;

  SELECT * INTO v_task FROM public.shopping_tasks WHERE id = p_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'task_not_found' USING ERRCODE = 'P0002'; END IF;
  IF v_task.revision <> p_revision THEN RAISE EXCEPTION 'revision_mismatch' USING ERRCODE = 'P0001'; END IF;

  IF p_policy_version IS NOT NULL THEN
    IF coalesce(v_task.state->>'status','') <> 'approved' THEN RAISE EXCEPTION 'task_not_approved' USING ERRCODE = 'P0001'; END IF;
    IF (v_task.state->>'expiresAt') IS NULL OR (v_task.state->>'expiresAt')::timestamptz <= clock_timestamp() THEN
      RAISE EXCEPTION 'approval_expired' USING ERRCODE = 'P0001';
    END IF;
  END IF;

  IF p_state->>'status' = 'completed' THEN
    IF v_task.state->'order' IS NOT NULL AND v_task.state->'order' <> 'null'::jsonb THEN
      RAISE EXCEPTION 'order_already_exists' USING ERRCODE = 'P0001';
    END IF;
    IF jsonb_typeof(v_task.state->'reviews') IS DISTINCT FROM 'array' THEN
      RAISE EXCEPTION 'review_not_approved' USING ERRCODE = 'P0001';
    END IF;
    v_review := v_task.state->'reviews'->-1;
    IF v_review->>'decision' IS DISTINCT FROM 'approved' THEN
      RAISE EXCEPTION 'review_not_approved' USING ERRCODE = 'P0001';
    END IF;
    IF v_review->>'expiresAt' IS NULL OR (v_review->>'expiresAt')::timestamptz <= clock_timestamp() THEN
      RAISE EXCEPTION 'review_expired' USING ERRCODE = 'P0001';
    END IF;
    IF v_task.state->>'taskVersion' IS NULL OR v_review->>'taskVersion' IS NULL
       OR (v_review->>'taskVersion')::integer IS DISTINCT FROM (v_task.state->>'taskVersion')::integer THEN
      RAISE EXCEPTION 'review_task_version_mismatch' USING ERRCODE = 'P0001';
    END IF;
    IF (v_review->>'policyVersion')::integer IS DISTINCT FROM p_policy_version THEN
      RAISE EXCEPTION 'review_policy_version_mismatch' USING ERRCODE = 'P0001';
    END IF;
    IF v_review->>'id' IS NULL OR p_state#>>'{order,reviewId}' IS DISTINCT FROM v_review->>'id' THEN
      RAISE EXCEPTION 'order_review_mismatch' USING ERRCODE = 'P0001';
    END IF;
  END IF;

  UPDATE public.shopping_tasks SET state = p_state, revision = revision + 1, updated_at = clock_timestamp()
    WHERE id = p_id RETURNING revision INTO v_new;

  IF p_events IS NOT NULL AND jsonb_typeof(p_events) = 'array' THEN
    FOR e IN SELECT * FROM jsonb_array_elements(p_events) LOOP
      INSERT INTO public.task_evidence(id, task_id, type, provenance, payload)
      VALUES ((e->>'id')::uuid, p_id, e->>'type', e->>'provenance', coalesce(e->'payload', '{}'::jsonb))
      ON CONFLICT (id) DO NOTHING;
    END LOOP;
  END IF;
  RETURN v_new;
END;
$$;
REVOKE ALL ON FUNCTION public.agent_commit_task(uuid, int, jsonb, jsonb, int) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.agent_commit_task(uuid, int, jsonb, jsonb, int) TO service_role;