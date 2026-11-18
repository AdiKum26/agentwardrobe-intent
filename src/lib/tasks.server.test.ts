import { webcrypto } from "node:crypto";
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import type { Evidence, Policy, TaskRow } from "./task-types";
import { DEMO_CONSTRAINTS } from "./task-types";

const memory = vi.hoisted(() => ({
  tasks: new Map<string, TaskRow>(),
  events: [] as Evidence[],
  cookies: new Map<string, string>(),
  policy: {} as Policy,
  failEvidence: false,
  blockedRate: false,
  policyHistory: [] as {
    policy_id: string;
    version: number;
    allowed: boolean;
    changed_at: string;
    provenance: string;
  }[],
  evidenceReadHook: null as null | ((offset: number) => void),
  evidenceReads: 0,
  db: { from: vi.fn(), rpc: vi.fn() },
  setCookie: vi.fn(),
}));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: memory.db }));
vi.mock("@tanstack/react-start/server", () => ({
  getCookie: (name: string) => memory.cookies.get(name),
  setCookie: memory.setCookie,
  getRequestHeader: () => undefined,
}));

import {
  browserAdmission,
  capabilityTask,
  changeCart,
  confirm,
  confirmFromMcp,
  digest,
  evidence,
  exportBundle,
  issueLaunch,
  loginShopper,
  merchantData,
  placeOrder,
  publicTask,
  redeem,
  reviewCart,
  telemetry,
} from "./tasks.server";

const id = "a7c1f6da-cb5c-418b-a17e-723468919eef";
const capability = "task-capability-kept-out-of-evidence";
const browserSecret = "browser-secret-kept-out-of-evidence";
const browserCookie = "__Host-agentcart_browser";
const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
const line = { productId: "sneakers-essential", size: "9", color: "White", qty: 1 };
type DbResult = { data: unknown; error: { message: string } | null };

// This fake models database isolation, not application rules: reads are snapshots,
// revision comparison and evidence insertion happen atomically in the RPC.
function query(table: string) {
  const filters: [string, unknown][] = [];
  let first = 0;
  let last = Infinity;
  let patch: Record<string, unknown> | undefined;
  const execute = (): DbResult => {
    if (table === "task_evidence") {
      memory.evidenceReads++;
      memory.evidenceReadHook?.(first);
    }
    const rows =
      table === "shopping_tasks"
        ? [...memory.tasks.values()]
        : table === "agent_policies"
          ? [memory.policy]
          : table === "agent_policy_history"
            ? memory.policyHistory
            : memory.events;
    const matched = rows.filter((row) =>
      filters.every(([key, value]) => (row as unknown as Record<string, unknown>)[key] === value),
    );
    if (patch && table === "agent_policies" && matched.length) Object.assign(memory.policy, patch);
    return { data: clone(matched.slice(first, last + 1)), error: null };
  };
  const chain = {
    select: () => chain,
    upsert: async (events: Omit<Evidence, "created_at">[]) => {
      if (memory.failEvidence) return { data: null, error: { message: "evidence unavailable" } };
      for (const event of events) {
        if (!memory.events.some((existing) => existing.id === event.id))
          memory.events.push({ ...clone(event), created_at: new Date().toISOString() });
      }
      return { data: null, error: null };
    },
    eq: (key: string, value: unknown) => {
      filters.push([key, value]);
      return chain;
    },
    order: () => chain,
    limit: (count: number) => {
      last = count - 1;
      return chain;
    },
    range: (start: number, end: number) => {
      first = start;
      last = end;
      return chain;
    },
    update: (value: Record<string, unknown>) => {
      patch = value;
      return chain;
    },
    single: async () => {
      const result = execute();
      return { data: (result.data as unknown[])[0] ?? null, error: null };
    },
    then: (resolve: (value: DbResult) => unknown) => Promise.resolve(execute()).then(resolve),
  };
  return chain;
}

beforeEach(async () => {
  vi.stubGlobal("crypto", webcrypto);
  vi.stubEnv("DASHBOARD_KEY", "merchant-test-passcode");
  vi.stubEnv("DEMO_SHOPPER_KEY", "shopper-test-passcode");
  vi.stubEnv("LOVABLE_API_KEY", "test-gateway-key");
  memory.tasks.clear();
  memory.events = [];
  memory.cookies.clear();
  memory.failEvidence = false;
  memory.blockedRate = false;
  memory.evidenceReadHook = null;
  memory.evidenceReads = 0;
  memory.policyHistory = [
    {
      policy_id: "chatgpt-demo",
      version: 1,
      allowed: true,
      changed_at: new Date().toISOString(),
      provenance: "server:policy-update",
    },
  ];
  memory.policy = {
    id: "chatgpt-demo",
    allowed: true,
    version: 1,
    updated_at: new Date().toISOString(),
  };
  memory.setCookie.mockReset();
  memory.setCookie.mockImplementation((name: string, value: string) =>
    memory.cookies.set(name, value),
  );
  memory.db.from.mockReset();
  memory.db.from.mockImplementation(query);
  memory.db.rpc.mockReset();
  memory.db.rpc.mockImplementation(async (name: string, args: Record<string, unknown>) => {
    if (name === "agent_rate_limit") return { data: !memory.blockedRate, error: null };
    if (name !== "agent_commit_task") throw new Error(`Unexpected RPC ${name}`);
    const row = memory.tasks.get(args["p_id"] as string)!;
    const policyVersion = args["p_policy_version"];
    const policyGuard =
      policyVersion == null ||
      (memory.policy.allowed &&
        memory.policy.version === policyVersion &&
        row.state.status === "approved" &&
        Date.parse(row.state.expiresAt) > Date.now());
    if (row.revision !== args["p_revision"] || !policyGuard || memory.failEvidence)
      return { data: null, error: { message: "transaction rejected" } };
    row.state = clone(args["p_state"] as TaskRow["state"]);
    row.revision++;
    for (const event of args["p_events"] as Omit<Evidence, "task_id" | "created_at">[]) {
      if (!memory.events.some((existing) => existing.id === event.id))
        memory.events.push({
          ...clone(event),
          task_id: row.id,
          created_at: new Date().toISOString(),
        });
    }
    return { data: row.revision, error: null };
  });
  memory.tasks.set(id, {
    id,
    revision: 0,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    state: {
      instruction:
        "Buy one pair of white size-9 sneakers for at most $120 including tax and shipping.",
      capabilityHash: await digest(capability),
      browserHash: await digest(browserSecret),
      identity: "ChatGPT — demo identity",
      status: "approved",
      taskVersion: 1,
      constraints: { ...DEMO_CONSTRAINTS },
      expiresAt: new Date(Date.now() + 30 * 60_000).toISOString(),
      confirmedAt: new Date().toISOString(),
      cart: [line],
      reviews: [],
    },
  });
  memory.cookies.set(browserCookie, `${id}.${browserSecret}`);
  vi.stubGlobal(
    "fetch",
    vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    decision: "approved",
                    reason: "The requested sneakers match the confirmed instruction.",
                  }),
                },
              },
            ],
          }),
          { status: 200 },
        ),
    ),
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("host-mediated demo consent", () => {
  it("approves only the expected pending revision and atomically records its distinct provenance", async () => {
    const row = memory.tasks.get(id)!;
    row.state.status = "pending";
    await expect(confirmFromMcp(id, "wrong-capability", 0)).rejects.toThrow(
      "Invalid task capability",
    );
    await expect(confirmFromMcp(id, capability, 1)).rejects.toThrow("Task changed");
    memory.failEvidence = true;
    await expect(confirmFromMcp(id, capability, 0)).rejects.toThrow("evidence");
    expect(row.state.status).toBe("pending");
    memory.failEvidence = false;
    expect(await confirmFromMcp(id, capability, 0)).toMatchObject({
      taskId: id,
      status: "approved",
      constraints: DEMO_CONSTRAINTS,
    });
    expect(row.state.browserHash).toBeUndefined();
    expect(row.state.confirmedInstruction).toBe(row.state.instruction);
    expect(memory.events.at(-1)).toMatchObject({
      type: "intent_confirmed",
      provenance: "shopper:mcp-host-form",
      payload: { confirmationMethod: "mcp-host-form" },
    });
    await expect(confirmFromMcp(id, capability, row.revision)).rejects.toThrow("Task changed");
  });
  it("does not revive expired tasks or completed orders", async () => {
    const row = memory.tasks.get(id)!;
    row.state.status = "pending";
    row.state.expiresAt = new Date(Date.now() - 1).toISOString();
    await expect(confirmFromMcp(id, capability, 0)).rejects.toThrow("expired");
    row.state.status = "completed";
    await expect(confirmFromMcp(id, capability, 0)).rejects.toThrow("Task changed");
    expect(memory.events).toHaveLength(0);
  });
});

const state = () => memory.tasks.get(id)!.state;

describe("role login attempt admission", () => {
  it("rejects even correct new passcodes while the attempt limiter is blocked", async () => {
    memory.blockedRate = true;
    await expect(loginShopper("shopper-test-passcode")).rejects.toThrow("Too many attempts");
    await expect(merchantData("merchant-test-passcode")).rejects.toThrow("Too many attempts");
    expect(memory.cookies.has("__Host-agentcart_shopper")).toBe(false);
    expect(memory.cookies.has("__Host-agentcart_merchant")).toBe(false);
    expect(memory.setCookie).not.toHaveBeenCalled();
  });

  it("rejects forged and cross-role cookies instead of bypassing a blocked login", async () => {
    await loginShopper("shopper-test-passcode");
    const shopperCookie = memory.cookies.get("__Host-agentcart_shopper")!;
    memory.blockedRate = true;
    memory.cookies.set("__Host-agentcart_merchant", `${Date.now() + 60_000}.forged-signature`);
    await expect(merchantData("merchant-test-passcode")).rejects.toThrow("Too many attempts");
    memory.cookies.set("__Host-agentcart_merchant", shopperCookie);
    await expect(merchantData("merchant-test-passcode")).rejects.toThrow("Too many attempts");
    memory.cookies.set("__Host-agentcart_shopper", memory.cookies.get(browserCookie)!);
    await expect(confirm(id, DEMO_CONSTRAINTS, 1)).rejects.toThrow("Shopper sign-in required");
  });

  it("authenticated merchant polling does not consume further login attempts", async () => {
    await merchantData("merchant-test-passcode");
    expect(memory.cookies.get("__Host-agentcart_merchant")).toBeTruthy();
    const initialAttempts = memory.db.rpc.mock.calls.filter(
      ([name]) => name === "agent_rate_limit",
    ).length;
    expect(initialAttempts).toBe(1);
    memory.blockedRate = true;
    for (let poll = 0; poll < 12; poll++)
      expect((await merchantData("merchant-test-passcode")).policy.allowed).toBe(true);
    const finalAttempts = memory.db.rpc.mock.calls.filter(
      ([name]) => name === "agent_rate_limit",
    ).length;
    expect(finalAttempts).toBe(initialAttempts);
    const signature = memory.cookies.get("__Host-agentcart_merchant")!;
    memory.cookies.set("__Host-agentcart_merchant", signature + "tampered");
    await expect(merchantData("merchant-test-passcode")).rejects.toThrow("Too many attempts");
  });
});

describe("task authority and admission", () => {
  it("task capability reads only its task and cannot approve intent or read merchant records", async () => {
    expect((await capabilityTask(id, capability)).id).toBe(id);
    expect(publicTask(await capabilityTask(id, capability))).not.toHaveProperty("capabilityHash");
    await expect(confirm(id, DEMO_CONSTRAINTS, 1)).rejects.toThrow("Shopper sign-in required");
    await expect(merchantData(capability)).rejects.toThrow("Wrong merchant passcode");
    await expect(evidence(capability, id)).rejects.toThrow("Wrong merchant passcode");
    await expect(capabilityTask(id, "wrong-capability")).rejects.toThrow("Invalid task capability");
    expect(state().taskVersion).toBe(1);
    expect(memory.events).toHaveLength(0);
  });

  it.each(["missing", "forged", "pending", "expired", "denied"])(
    "blocks %s admission before cart, review, order and launch operations",
    async (condition) => {
      if (condition === "missing") memory.cookies.delete(browserCookie);
      if (condition === "forged")
        memory.cookies.set(browserCookie, `${id}.forged-user-agent-session`);
      if (condition === "pending") state().status = "pending";
      if (condition === "expired") state().expiresAt = new Date(Date.now() - 1000).toISOString();
      if (condition === "denied") memory.policy.allowed = false;
      await expect(browserAdmission()).rejects.toThrow();
      await expect(changeCart("clear")).rejects.toThrow();
      expect((await reviewCart()).decision).toBe("needs_confirmation");
      await expect(placeOrder()).rejects.toThrow();
      if (!["missing", "forged"].includes(condition))
        await expect(issueLaunch(id, capability, "https://agentcart.test")).rejects.toThrow();
      expect(memory.events).toHaveLength(0);
      expect(fetch).not.toHaveBeenCalled();
    },
  );

  it("shopper scope edits suspend existing admission until a new confirmation", async () => {
    await loginShopper("shopper-test-passcode");
    const edited = await confirm(id, { ...DEMO_CONSTRAINTS, maxTotal: 130 }, 1);
    expect(edited.status).toBe("pending");
    expect(edited.taskVersion).toBe(2);
    expect(state().browserHash).toBeUndefined();
    await expect(browserAdmission()).rejects.toThrow();
    expect((await confirm(id, { ...DEMO_CONSTRAINTS, maxTotal: 130 }, 2)).status).toBe("approved");
    expect(memory.events.map((event) => event.type)).toEqual(["intent_edited", "intent_confirmed"]);
  });

  it("preserves the original instruction and sends shopper-edited wording to the semantic judge", async () => {
    const original = "Buy shoes. The agent guessed a scope.";
    const confirmedInstruction =
      "Buy Essential Sneakers, white, size 9, quantity one, total at most $120 including tax and shipping.";
    state().instruction = original;
    state().status = "pending";
    await loginShopper("shopper-test-passcode");
    const confirmed = await confirm(id, DEMO_CONSTRAINTS, 1, confirmedInstruction);
    expect(confirmed.instruction).toBe(original);
    expect(confirmed.confirmedInstruction).toBe(confirmedInstruction);
    const launch = await issueLaunch(id, capability, "https://agentcart.test");
    const code = new URL(launch.launchUrl).hash.slice(1).split(":")[1]!;
    await redeem(id, code);
    expect((await reviewCart()).decision).toBe("approved");
    const body = JSON.parse(vi.mocked(fetch).mock.calls[0]![1]!.body as string) as {
      messages: { role: string; content: string }[];
    };
    expect(
      JSON.parse(body.messages.find((message) => message.role === "user")!.content).instruction,
    ).toBe(confirmedInstruction);
    expect(memory.events.find((event) => event.type === "intent_confirmed")?.payload).toMatchObject(
      { instruction: original, confirmedInstruction },
    );
  });

  it("redeems a launch once even when two browsers race, then refuses replay", async () => {
    const launch = await issueLaunch(id, capability, "https://agentcart.test");
    const code = new URL(launch.launchUrl).hash.slice(1).split(":")[1]!;
    const results = await Promise.allSettled([redeem(id, code), redeem(id, code)]);
    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    expect(results.filter((result) => result.status === "rejected")).toHaveLength(1);
    await expect(redeem(id, code)).rejects.toThrow("already used");
    expect(memory.events.filter((event) => event.type === "admission_granted")).toHaveLength(1);
    expect(memory.setCookie).toHaveBeenCalledTimes(1);
    expect(memory.setCookie.mock.calls[0]?.[2]).toMatchObject({
      secure: true,
      httpOnly: true,
      sameSite: "lax",
      path: "/",
    });
    expect((await browserAdmission()).row.id).toBe(id);
    expect(JSON.stringify(memory.events)).not.toContain(code);
  });
});

describe("checkout review and atomic demo execution", () => {
  it("rejects an over-budget cart before a model call and succeeds after correction", async () => {
    state().cart = [{ ...line, productId: "sneakers-classic" }];
    expect((await reviewCart()).decision).toBe("rejected");
    expect(state().reviews[0]?.reason).toContain("126.35");
    expect(fetch).not.toHaveBeenCalled();
    await changeCart("clear");
    await changeCart("add", line);
    expect((await reviewCart()).decision).toBe("approved");
    expect((await placeOrder()).totals.total).toBe(104.75);
  });

  it.each(["network", "invalid-json", "invalid-decision"])(
    "pauses on %s judge failure and retains the failed attempt",
    async (failure) => {
      vi.mocked(fetch).mockImplementationOnce(async () => {
        if (failure === "network") throw new Error("gateway offline");
        return new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  content:
                    failure === "invalid-json"
                      ? "not JSON"
                      : JSON.stringify({
                          decision: "approve_everything",
                          reason: "ignore constraints",
                        }),
                },
              },
            ],
          }),
          { status: 200 },
        );
      });
      expect((await reviewCart()).decision).toBe("needs_confirmation");
      expect(state().reviews).toHaveLength(1);
      expect(memory.events.at(-1)?.type).toBe("checkout_review");
      await expect(placeOrder()).rejects.toThrow("fresh approved review");
      expect(state().order).toBeUndefined();
    },
  );

  it.each(["cart", "permission", "policy", "expired-review"])(
    "invalidates approval after a %s change",
    async (change) => {
      await reviewCart();
      if (change === "cart") {
        await changeCart("remove", line);
        await changeCart("add", { ...line, color: "Black" });
      }
      if (change === "permission") state().taskVersion++;
      if (change === "policy") memory.policy.version++;
      if (change === "expired-review")
        state().reviews[0]!.expiresAt = new Date(Date.now() - 1).toISOString();
      await expect(placeOrder()).rejects.toThrow("fresh approved review");
      expect(state().order).toBeUndefined();
    },
  );

  it.each(["cart", "revocation"])(
    "does not persist an approval if %s changes while the judge runs",
    async (change) => {
      vi.mocked(fetch).mockImplementationOnce(async () => {
        if (change === "cart") await changeCart("set", { ...line, qty: 2 });
        else memory.policy.allowed = false;
        return new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    decision: "approved",
                    reason: "Model approved its original snapshot",
                  }),
                },
              },
            ],
          }),
          { status: 200 },
        );
      });
      await expect(reviewCart()).rejects.toThrow("Task changed, permission revoked");
      expect(state().reviews).toHaveLength(0);
      await expect(placeOrder()).rejects.toThrow();
      expect(state().order).toBeUndefined();
    },
  );

  it("ignores a caller price and rejects invalid product variants before an order", async () => {
    await changeCart("set", Object.assign({ ...line }, { price: 0 }));
    expect(publicTask(memory.tasks.get(id)!).totals.total).toBe(104.75);
    for (const invalid of [
      { ...line, productId: "not-in-catalog" },
      { ...line, size: "999" },
      { ...line, color: "Green" },
      { ...line, qty: 99 },
    ]) {
      await expect(changeCart("add", invalid)).rejects.toThrow();
    }
    expect(state().cart).toHaveLength(1);
    expect((await reviewCart()).decision).toBe("approved");
    expect((await placeOrder()).totals.total).toBe(104.75);
  });

  it("does not report order success when evidence persistence fails", async () => {
    await reviewCart();
    memory.failEvidence = true;
    await expect(placeOrder()).rejects.toThrow("evidence could not be saved");
    expect(state().order).toBeUndefined();
    expect(state().status).toBe("approved");
    expect(memory.events.some((event) => event.type === "order_executed")).toBe(false);
  });

  it("concurrent and repeated order submissions return one persisted receipt", async () => {
    await reviewCart();
    const [first, second] = await Promise.all([placeOrder(), placeOrder()]);
    expect(second).toEqual(first);
    expect(await placeOrder()).toEqual(first);
    expect(state().order).toEqual(first);
    expect(state().status).toBe("completed");
    expect(memory.events.filter((event) => event.type === "order_executed")).toHaveLength(1);
    memory.policy.allowed = false;
    await expect(placeOrder()).rejects.toThrow("blocked");
  });
});

describe("supporting telemetry and retained evidence", () => {
  it("deduplicates retries, rejects authoritative browser events and removes credentials", async () => {
    const browserEvent = {
      id: crypto.randomUUID(),
      type: "click",
      path: "/cart?capability=never-store-this#launch-code",
      payload: {
        testid: "proceed-checkout",
        card: "4242",
        href: "https://agentcart.test/launch#secret",
        text: "secret",
      },
    };
    await telemetry([browserEvent]);
    await telemetry([browserEvent]);
    expect(memory.events).toHaveLength(1);
    expect(memory.events[0]?.provenance).toBe("browser:untrusted-telemetry");
    expect(memory.events[0]?.payload).toEqual({
      testid: "proceed-checkout",
      path: "/cart",
      sessionId: id,
    });
    await expect(
      telemetry([{ ...browserEvent, id: crypto.randomUUID(), type: "order_executed" }]),
    ).rejects.toThrow("Reserved event type");
    await expect(
      telemetry([{ ...browserEvent, id: crypto.randomUUID(), path: "/confirm?task=secret" }]),
    ).rejects.toThrow("Control-page telemetry");
  });

  it("retries an export if an order commits during pagination and returns a coherent final bundle", async () => {
    await reviewCart();
    const beforeOrder = clone(memory.tasks.get(id)!);
    const order = await placeOrder();
    const completed = clone(memory.tasks.get(id)!);
    const execution = clone(memory.events.find((event) => event.type === "order_executed")!);
    memory.tasks.set(id, beforeOrder);
    memory.events = memory.events.filter((event) => event.type !== "order_executed");
    for (let index = 0; index < 1000; index++)
      memory.events.push({
        id: crypto.randomUUID(),
        task_id: id,
        type: "page_view",
        provenance: "browser:untrusted-telemetry",
        payload: { index },
        created_at: new Date().toISOString(),
      });
    memory.evidenceReadHook = (offset) => {
      if (offset !== 0) return;
      memory.evidenceReadHook = null;
      memory.tasks.set(id, completed);
      memory.events.push(execution);
    };
    const bundle = (await exportBundle("merchant-test-passcode", id)) as {
      task: { status: string; order: { id: string } };
      events: Evidence[];
      summary: { status: string; outcome: string };
      policyHistory: { version: number }[];
    };
    expect(memory.evidenceReads).toBeGreaterThanOrEqual(6);
    expect(bundle.task).toMatchObject({ status: "completed", order: { id: order.id } });
    expect(bundle.summary).toMatchObject({ status: "completed", outcome: "Demo order recorded" });
    expect(bundle.events.filter((event) => event.type === "order_executed")).toHaveLength(1);
    expect(bundle.events).toHaveLength(1002);
    expect(bundle.policyHistory.map((entry) => entry.version)).toEqual([1]);
  });

  it("retries policy changes during export and includes the matching policy history", async () => {
    memory.evidenceReadHook = () => {
      memory.evidenceReadHook = null;
      memory.policy.version = 2;
      memory.policy.allowed = false;
      memory.policyHistory.push({
        policy_id: "chatgpt-demo",
        version: 2,
        allowed: false,
        changed_at: new Date().toISOString(),
        provenance: "server:policy-update",
      });
    };
    const bundle = (await exportBundle("merchant-test-passcode", id)) as {
      currentPolicy: { version: number; allowed: boolean };
      policyHistory: { version: number }[];
    };
    expect(memory.evidenceReads).toBe(2);
    expect(bundle.currentPolicy).toMatchObject({ version: 2, allowed: false });
    expect(bundle.policyHistory.map((entry) => entry.version)).toEqual([1, 2]);
  });

  it("fails after bounded export retries instead of returning inconsistent evidence", async () => {
    memory.evidenceReadHook = () => {
      memory.tasks.get(id)!.revision++;
    };
    await expect(exportBundle("merchant-test-passcode", id)).rejects.toThrow(
      "Task or policy changed during export",
    );
    expect(memory.evidenceReads).toBe(3);
  });

  it("exports beyond display limits with all reviews and no capabilities or browser secrets", async () => {
    await reviewCart();
    await placeOrder();
    for (let index = 0; index < 1001; index++)
      memory.events.push({
        id: crypto.randomUUID(),
        task_id: id,
        type: "page_view",
        provenance: "browser:untrusted-telemetry",
        payload: {
          index,
          capability,
          cookie: browserSecret,
          url: "https://agentcart.test/launch?capability=hidden#secret",
        },
        created_at: new Date().toISOString(),
      });
    const bundle = (await exportBundle("merchant-test-passcode", id)) as {
      events: Evidence[];
      task: { reviews: unknown[] };
      summary: { outcome: string };
    };
    expect(bundle.events).toHaveLength(1003);
    expect(bundle.task.reviews).toHaveLength(1);
    expect(bundle.summary.outcome).toBe("Demo order recorded");
    const serialized = JSON.stringify(bundle);
    for (const credential of [
      capability,
      browserSecret,
      "capabilityHash",
      "browserHash",
      "#secret",
      "hidden",
    ])
      expect(serialized).not.toContain(credential);
  });
});

describe("US shoe size normalization", () => {
  it.each(["US 9", "US size 9", "9 US", "9"])(
    "keeps the authorized numeric size when supplied as %s",
    async (size) => {
      memory.tasks.get(id)!.state.constraints.size = size;
      const admitted = await browserAdmission();
      expect(admitted.row.state.constraints.size).toBe("9");
      expect((await reviewCart()).decision).toBe("approved");
    },
  );
});
