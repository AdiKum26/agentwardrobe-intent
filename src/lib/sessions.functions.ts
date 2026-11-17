import { createServerFn } from "@tanstack/react-start";
import { isAgentUserAgent } from "./agent-detect";

const SID = /^[\w-]{4,64}$/;

/** Creates/touches the caller's session row. Server-only writes; browser has no direct table access. */
export const ensureSession = createServerFn({ method: "POST" })
  .inputValidator((d: { id: string; webdriver?: boolean }) => {
    if (!d || typeof d.id !== "string" || !SID.test(d.id)) throw new Error("Invalid session id");
    return { id: d.id, webdriver: d.webdriver === true };
  })
  .handler(async ({ data }) => {
    const { getRequestHeader } = await import("@tanstack/react-start/server");
    const ua = (getRequestHeader("user-agent") ?? "").slice(0, 400);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.from("agent_sessions").upsert(
      { id: data.id, user_agent: ua, is_agent: isAgentUserAgent(ua) || data.webdriver, last_seen_at: new Date().toISOString() },
      { onConflict: "id", ignoreDuplicates: false },
    );
    if (error) { console.error("ensureSession", error); throw new Error("Could not start session"); }
    return { ok: true };
  });

/** Dashboard listing, gated by the DASHBOARD_KEY secret. */
export const listSessions = createServerFn({ method: "POST" })
  .inputValidator((d: { key: string }) => {
    if (!d || typeof d.key !== "string" || d.key.length > 200) throw new Error("Invalid key");
    return d;
  })
  .handler(async ({ data }) => {
    const expected = process.env["DASHBOARD_KEY"];
    if (!expected || data.key !== expected) throw new Error("Wrong dashboard passcode");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: rows, error } = await supabaseAdmin.from("agent_sessions").select("*").order("last_seen_at", { ascending: false }).limit(100);
    if (error) { console.error("listSessions", error); throw new Error("Could not load sessions"); }
    return rows;
  });
