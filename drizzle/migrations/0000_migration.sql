CREATE TABLE public.agent_sessions (
  id text PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  user_agent text,
  is_agent boolean NOT NULL DEFAULT false,
  user_intent jsonb,
  judge_verdict jsonb
);
GRANT SELECT, INSERT, UPDATE ON public.agent_sessions TO anon, authenticated;
GRANT ALL ON public.agent_sessions TO service_role;
ALTER TABLE public.agent_sessions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "public read sessions" ON public.agent_sessions FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "public create sessions" ON public.agent_sessions FOR INSERT TO anon, authenticated WITH CHECK (true);
CREATE POLICY "public touch sessions" ON public.agent_sessions FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);

CREATE TABLE public.agent_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id text NOT NULL REFERENCES public.agent_sessions(id) ON DELETE CASCADE,
  type text NOT NULL,
  path text,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX agent_events_session_idx ON public.agent_events(session_id, created_at);
GRANT SELECT, INSERT ON public.agent_events TO anon, authenticated;
GRANT ALL ON public.agent_events TO service_role;
ALTER TABLE public.agent_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY "public read events" ON public.agent_events FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "public insert events" ON public.agent_events FOR INSERT TO anon, authenticated WITH CHECK (true);