DROP POLICY IF EXISTS "public insert events" ON public.agent_events;
DROP POLICY IF EXISTS "public read events" ON public.agent_events;
REVOKE ALL ON public.agent_events FROM anon, authenticated;
GRANT ALL ON public.agent_events TO service_role;