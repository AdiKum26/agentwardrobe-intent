import { randomUUID } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  ensureSession: vi.fn(),
  logEvents: vi.fn(),
  getSessionId: vi.fn(),
}));
vi.mock("./sessions.functions", () => ({
  ensureSession: mocks.ensureSession,
  logEvents: mocks.logEvents,
}));
vi.mock("./session", () => ({ getSessionId: mocks.getSessionId }));

beforeEach(() => {
  vi.resetModules();
  vi.resetAllMocks();
  vi.useFakeTimers();
  vi.stubGlobal("crypto", { randomUUID });
  mocks.getSessionId.mockReturnValue("session-a");
  mocks.ensureSession.mockResolvedValue({ ok: true });
  mocks.logEvents.mockResolvedValue({ ok: true });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  history.replaceState(null, "", "/");
});

describe("supporting telemetry delivery", () => {
  it("chunks 125 events, preserves IDs on retry, switches sessions, and excludes credentials and control pages", async () => {
    const { track, flushNow } = await import("./tracker");
    history.replaceState(null, "", "/search?capability=private-capability#private-launch-code");
    mocks.logEvents.mockRejectedValueOnce(new Error("Transient delivery failure"));
    for (let i = 0; i < 125; i++) {
      track("click", {
        testid: `product-${i}`,
        tag: "button",
        href: "https://example.com/?key=private-passcode",
        text: "private-passcode",
        referrer: "https://example.com/?capability=private-capability",
      });
    }
    const delivered = flushNow();
    await vi.advanceTimersByTimeAsync(750);
    await delivered;
    const batches = mocks.logEvents.mock.calls.map(([input]) => input.data.events);
    expect(batches.map((batch) => batch.length)).toEqual([50, 50, 50, 25]);
    expect(batches[0]).toEqual(batches[1]);
    const successful = batches.slice(1).flat();
    expect(successful).toHaveLength(125);
    expect(new Set(successful.map((event) => event.id)).size).toBe(125);
    expect(successful.every((event) => event.path === "/search")).toBe(true);
    expect(successful[0].payload).toEqual({ testid: "product-0", tag: "button" });
    expect(JSON.stringify(mocks.logEvents.mock.calls)).not.toMatch(/private-|href|referrer|"text"/);

    for (const path of [
      "/connect",
      "/confirm?task=private-task",
      "/launch#private-code",
      "/agent-sessions",
      "/order/private-receipt",
    ]) {
      history.replaceState(null, "", path);
      track("click", { testid: "shopper-key" });
    }
    await flushNow();
    expect(mocks.logEvents).toHaveBeenCalledTimes(4);

    history.replaceState(null, "", "/cart");
    mocks.getSessionId.mockReturnValue("session-b");
    track("page_view");
    await flushNow();
    expect(mocks.ensureSession).toHaveBeenLastCalledWith({
      data: { id: "session-b", webdriver: false },
    });
    expect(mocks.ensureSession).toHaveBeenCalledTimes(3);
    expect(mocks.logEvents.mock.lastCall?.[0].data.events[0].session_id).toBe("session-b");
  });

  it("stops after three failed sends and retries the same deduplication ID", async () => {
    const { track, flushNow } = await import("./tracker");
    const warning = vi.spyOn(console, "warn").mockImplementation(() => {});
    history.replaceState(null, "", "/cart");
    mocks.logEvents.mockRejectedValue(new Error("Unavailable"));
    track("page_view");
    const delivered = flushNow();
    await vi.advanceTimersByTimeAsync(750);
    await delivered;
    await vi.runOnlyPendingTimersAsync();
    await flushNow();
    expect(mocks.logEvents).toHaveBeenCalledTimes(3);
    expect(mocks.ensureSession).toHaveBeenCalledTimes(3);
    const ids = mocks.logEvents.mock.calls.map(([input]) => input.data.events[0].id);
    expect(new Set(ids).size).toBe(1);
    expect(warning).toHaveBeenCalledOnce();
  });
});
