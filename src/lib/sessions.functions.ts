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

const EVENT_TYPES = new Set(["page_view", "click", "search", "filter_change", "cart_add", "cart_remove", "cart_update", "checkout_start", "pre_checkout_review", "order_placed"]);
type InEvent = { session_id: string; type: string; path: string; payload: Record<string, unknown> };

/** Records a batch of tracked events for one session. Server-only writes. */
export const logEvents = createServerFn({ method: "POST" })
  .inputValidator((d: { events: InEvent[] }) => {
    if (!d || !Array.isArray(d.events) || d.events.length === 0 || d.events.length > 50) throw new Error("Invalid events");
    const events = d.events.map((e) => {
      if (!e || typeof e.session_id !== "string" || !SID.test(e.session_id)) throw new Error("Invalid session id");
      if (typeof e.type !== "string" || !EVENT_TYPES.has(e.type)) throw new Error("Invalid event type");
      const path = typeof e.path === "string" ? e.path.slice(0, 500) : null;
      const payload = e.payload && typeof e.payload === "object" && !Array.isArray(e.payload) ? e.payload : {};
      if (JSON.stringify(payload).length > 4000) throw new Error("Event too large");
      return { session_id: e.session_id, type: e.type, path, payload };
    });
    return { events };
  })
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.from("agent_events").insert(data.events as never);
    if (error) { console.error("logEvents", error); throw new Error("Could not record events"); }
    return { ok: true };
  });

/** Dashboard timeline for one session, gated by the DASHBOARD_KEY secret. */
export const listEvents = createServerFn({ method: "POST" })
  .inputValidator((d: { key: string; sessionId: string }) => {
    if (!d || typeof d.key !== "string" || d.key.length > 200 || typeof d.sessionId !== "string" || d.sessionId.length > 64) throw new Error("Invalid input");
    return d;
  })
  .handler(async ({ data }) => {
    const expected = process.env["DASHBOARD_KEY"];
    if (!expected || data.key !== expected) throw new Error("Wrong dashboard passcode");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: rows, error } = await supabaseAdmin.from("agent_events").select("*").eq("session_id", data.sessionId).order("created_at").limit(1000);
    if (error) { console.error("listEvents", error); throw new Error("Could not load events"); }
    return rows;
  });
