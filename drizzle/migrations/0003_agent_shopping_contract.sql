CREATE TABLE public.agent_policies(id text PRIMARY KEY, allowed boolean NOT NULL DEFAULT false, version int NOT NULL DEFAULT 1, updated_at timestamptz DEFAULT now());
CREATE TABLE public.shopping_tasks(id uuid PRIMARY KEY, revision int NOT NULL DEFAULT 0, state jsonb NOT NULL, created_at timestamptz DEFAULT now(), updated_at timestamptz DEFAULT now());
CREATE TABLE public.task_evidence(id uuid PRIMARY KEY, task_id uuid NOT NULL REFERENCES public.shopping_tasks(id), type text NOT NULL, provenance text NOT NULL, payload jsonb NOT NULL DEFAULT '{}', created_at timestamptz DEFAULT now());
CREATE INDEX task_evidence_task_created_id_idx ON public.task_evidence(task_id, created_at, id);
CREATE TABLE public.agent_rate_limits(bucket text PRIMARY KEY, hits int NOT NULL, reset_at timestamptz NOT NULL);

REVOKE ALL ON public.agent_policies, public.shopping_tasks, public.task_evidence, public.agent_rate_limits FROM anon, authenticated;
GRANT ALL ON public.agent_policies, public.shopping_tasks, public.task_evidence, public.agent_rate_limits TO service_role;
ALTER TABLE public.agent_policies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shopping_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.task_evidence ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agent_rate_limits ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.agent_commit_task(p_id uuid, p_revision int, p_state jsonb, p_events jsonb, p_policy_version int DEFAULT NULL)
RETURNS int LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_pol public.agent_policies%ROWTYPE;
  v_task public.shopping_tasks%ROWTYPE;
  v_new int;
  e jsonb;
BEGIN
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
    IF (v_task.state->>'expiresAt') IS NULL OR (v_task.state->>'expiresAt')::timestamptz <= now() THEN
      RAISE EXCEPTION 'approval_expired' USING ERRCODE = 'P0001';
    END IF;
  END IF;

  UPDATE public.shopping_tasks SET state = p_state, revision = revision + 1, updated_at = now()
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

CREATE OR REPLACE FUNCTION public.agent_rate_limit(p_bucket text, p_limit int, p_window_seconds int)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_hits int;
BEGIN
  INSERT INTO public.agent_rate_limits AS r(bucket, hits, reset_at)
  VALUES (p_bucket, 1, now() + make_interval(secs => p_window_seconds))
  ON CONFLICT (bucket) DO UPDATE SET
    hits = CASE WHEN r.reset_at <= now() THEN 1 ELSE r.hits + 1 END,
    reset_at = CASE WHEN r.reset_at <= now() THEN now() + make_interval(secs => p_window_seconds) ELSE r.reset_at END
  RETURNING hits INTO v_hits;
  RETURN v_hits <= p_limit;
END;
$$;
REVOKE ALL ON FUNCTION public.agent_rate_limit(text, int, int) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.agent_rate_limit(text, int, int) TO service_role;