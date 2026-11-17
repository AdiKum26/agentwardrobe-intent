import { supabase } from "@/integrations/supabase/client";
import { getSessionId } from "./session";
import { isAgentUserAgent } from "./agent-detect";

export type TrackEventType = "page_view" | "click" | "search" | "filter_change" | "cart_add" | "cart_remove" | "cart_update" | "checkout_start" | "pre_checkout_review" | "order_placed";

let ensured: PromiseLike<unknown> | null = null;
function ensureSession(id: string) {
  if (!ensured) {
    const ua = navigator.userAgent;
    ensured = supabase.from("agent_sessions").upsert(
      { id, user_agent: ua, is_agent: isAgentUserAgent(ua) || !!navigator.webdriver, last_seen_at: new Date().toISOString() },
      { onConflict: "id" },
    ).then(({ error }) => { if (error) { console.warn("session", error.message); ensured = null; } });
  }
  return ensured;
}

let queue: { session_id: string; type: string; path: string; payload: Record<string, unknown> }[] = [];
let timer: ReturnType<typeof setTimeout> | null = null;
async function flush() {
  timer = null;
  const batch = queue; queue = [];
  if (!batch.length) return;
  await ensureSession(batch[0]!.session_id);
  const { error } = await supabase.from("agent_events").insert(batch as never);
  if (error) console.warn("track", error.message);
}

export function track(type: TrackEventType, payload: Record<string, unknown> = {}) {
  if (typeof window === "undefined") return;
  queue.push({ session_id: getSessionId(), type, path: window.location.pathname + window.location.search, payload: payload as never });
  if (!timer) timer = setTimeout(flush, 400);
}
export function flushNow() { return flush(); }
