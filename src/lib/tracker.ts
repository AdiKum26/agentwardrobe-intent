import { getSessionId } from "./session";
import { ensureSession as ensureSessionFn, logEvents } from "./sessions.functions";

export type TrackEventType = "page_view" | "click" | "search" | "filter_change" | "checkout_start";
type Event = {
  id: string;
  session_id: string;
  type: TrackEventType;
  path: string;
  payload: Record<string, unknown>;
};
let ensuredId = "";
const queue: Event[] = [];
let timer: ReturnType<typeof setTimeout> | null = null;
let inFlight: Promise<void> | null = null;
const allowedPath = (path: string) =>
  /^\/(?:$|search$|product\/[^/]+$|cart$|checkout$|agent-view$)/.test(path);
async function drain() {
  if (timer) clearTimeout(timer);
  timer = null;
  while (queue.length) {
    const batch = queue.splice(0, 50);
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        if (ensuredId !== batch[0]!.session_id) {
          await ensureSessionFn({
            data: { id: batch[0]!.session_id, webdriver: !!navigator.webdriver },
          });
          ensuredId = batch[0]!.session_id;
        }
        await logEvents({ data: { events: batch } });
        break;
      } catch {
        ensuredId = "";
        if (attempt === 2) console.warn("Supporting telemetry could not be delivered");
        else await new Promise((resolve) => setTimeout(resolve, 250 * (attempt + 1)));
      }
    }
  }
}
export function flushNow(): Promise<void> {
  if (!inFlight)
    inFlight = drain().finally(() => {
      inFlight = null;
      if (queue.length) void flushNow();
    });
  return inFlight;
}
export function track(type: TrackEventType, payload: Record<string, unknown> = {}) {
  if (typeof window === "undefined" || !allowedPath(window.location.pathname)) return;
  // Bounded supporting telemetry; authoritative cart/review/order events are server-only.
  if (queue.length >= 500) return;
  const safe = Object.fromEntries(
    ["testid", "tag", "q", "category", "size", "color", "sort", "itemCount"]
      .filter((k) => k in payload)
      .map((k) => [k, payload[k]]),
  );
  queue.push({
    id: crypto.randomUUID(),
    session_id: getSessionId(),
    type,
    path: window.location.pathname,
    payload: safe,
  });
  if (!timer)
    timer = setTimeout(() => {
      void flushNow();
    }, 400);
}
