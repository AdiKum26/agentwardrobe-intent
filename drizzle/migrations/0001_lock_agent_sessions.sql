DROP POLICY IF EXISTS "public touch sessions" ON public.agent_sessions;
DROP POLICY IF EXISTS "public create sessions" ON public.agent_sessions;
DROP POLICY IF EXISTS "public read sessions" ON public.agent_sessions;
REVOKE ALL ON public.agent_sessions FROM anon, authenticated;
GRANT ALL ON public.agent_sessions TO service_role;