import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { listSessions } from "@/lib/sessions.functions";
import { Bot, User, RefreshCw } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/agent-sessions")({
  head: () => ({ meta: [
    { title: "Agent sessions — AgentCart" }, { name: "description", content: "Recorded shopping sessions and their activity timelines." },
    { property: "og:title", content: "Agent sessions — AgentCart" }, { property: "og:description", content: "Recorded shopping sessions and their activity timelines." },
    { name: "robots", content: "noindex" },
  ] }),
  component: Sessions,
});

function Sessions() {
  const [selected, setSelected] = useState<string | null>(null);
  const [key, setKey] = useState("");
  const [draft, setDraft] = useState("");
  useEffect(() => { setKey(sessionStorage.getItem("agentcart_dash_key") || ""); }, []);
  const sessions = useQuery({
    queryKey: ["agent_sessions", key], enabled: !!key, retry: false,
    queryFn: () => listSessions({ data: { key } }),
  });
  const active = selected ?? sessions.data?.[0]?.id ?? null;
  const events = useQuery({
    queryKey: ["agent_events", active], enabled: !!active,
    queryFn: async () => {
      const { data, error } = await supabase.from("agent_events").select("*").eq("session_id", active!).order("created_at").limit(1000);
      if (error) throw error; return data;
    },
  });
  const current = sessions.data?.find((s) => s.id === active);

  if (!key || sessions.isError) return (
    <form className="mx-auto max-w-sm space-y-3 px-4 py-20" onSubmit={(e) => { e.preventDefault(); sessionStorage.setItem("agentcart_dash_key", draft); setKey(draft); }}>
      <h1 className="text-2xl font-bold">Agent sessions</h1>
      <label className="block text-sm">Dashboard passcode
        <input type="password" value={draft} onChange={(e) => setDraft(e.target.value)} data-testid="dashboard-key" className="mt-1 w-full rounded-md border bg-background px-3 py-2" />
      </label>
      {sessions.isError && <p role="alert" className="text-sm text-deal">{(sessions.error as Error).message}</p>}
      <Button type="submit" className="w-full">Open dashboard</Button>
    </form>
  );

  return (
    <div className="mx-auto max-w-7xl px-4 py-8">
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-2xl font-bold">Agent sessions</h1>
        <Button variant="outline" size="sm" onClick={() => { sessions.refetch(); events.refetch(); }}><RefreshCw /> Refresh</Button>
      </div>
      <div className="grid gap-4 md:grid-cols-[300px_1fr]">
        <ul className="max-h-[70vh] overflow-auto rounded-lg border bg-card text-sm">
          {sessions.isLoading && <li className="p-4 text-muted-foreground">Loading…</li>}
          {sessions.data?.length === 0 && <li className="p-4 text-muted-foreground">No sessions yet.</li>}
          {sessions.data?.map((s) => (
            <li key={s.id}>
              <button onClick={() => setSelected(s.id)} className={`flex w-full items-start gap-2 border-b p-3 text-left hover:bg-secondary ${s.id === active ? "bg-secondary" : ""}`}>
                {s.is_agent ? <Bot className="mt-0.5 h-4 w-4 text-accent" /> : <User className="mt-0.5 h-4 w-4 text-muted-foreground" />}
                <span className="min-w-0"><code className="block truncate font-semibold">{s.id}</code>
                  <span className="block truncate text-xs text-muted-foreground">{new Date(s.last_seen_at).toLocaleString()} · {s.user_agent?.slice(0, 40)}</span></span>
              </button>
            </li>
          ))}
        </ul>
        <section className="rounded-lg border bg-card p-4">
          {current && (
            <div className="mb-4 grid gap-2 text-xs sm:grid-cols-2">
              <div className="rounded bg-secondary p-2"><strong>User intent</strong><pre className="mt-1 whitespace-pre-wrap">{current.user_intent ? JSON.stringify(current.user_intent, null, 2) : "Not captured yet"}</pre></div>
              <div className="rounded bg-secondary p-2"><strong>Pre-checkout review</strong><pre className="mt-1 whitespace-pre-wrap">{current.judge_verdict ? JSON.stringify(current.judge_verdict, null, 2) : "No review yet"}</pre></div>
            </div>
          )}
          <ol className="space-y-1 text-sm">
            {events.data?.map((e) => (
              <li key={e.id} className="grid grid-cols-[80px_130px_1fr] gap-2 border-b py-1.5">
                <span className="text-xs text-muted-foreground">{new Date(e.created_at).toLocaleTimeString()}</span>
                <span className="font-semibold">{e.type}</span>
                <span className="min-w-0 truncate text-xs text-muted-foreground" title={JSON.stringify(e.payload)}>{e.path} {Object.keys(e.payload as object).length > 0 && `· ${JSON.stringify(e.payload)}`}</span>
              </li>
            ))}
            {active && events.data?.length === 0 && <li className="text-muted-foreground">No events.</li>}
          </ol>
        </section>
      </div>
    </div>
  );
}
