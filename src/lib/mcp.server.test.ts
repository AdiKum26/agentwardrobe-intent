import { webcrypto } from "node:crypto";
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import type { Policy, TaskRow } from "./task-types";
import { DEMO_CONSTRAINTS } from "./task-types";
import { cartTotals } from "./catalog";
import { resolveCart } from "./task-rules";

const backend = vi.hoisted(() => ({
  row: {} as TaskRow,
  policyRow: {} as Policy,
  capabilityTask: vi.fn(),
  issueLaunch: vi.fn(),
  policy: vi.fn(),
  prepareTask: vi.fn(),
  publicTask: vi.fn(),
  commit: vi.fn(),
  event: vi.fn(),
}));
vi.mock("./tasks.server", () => backend);
import { handleMcp } from "./mcp.server";

const taskId = "a7c1f6da-cb5c-418b-a17e-723468919eef";
const capability = "a-task-capability-at-least-thirty-two-characters";
const endpoint = "https://agentcart.test/mcp";
const standardHeaders = {
  "Content-Type": "application/json",
  Accept: "application/json, text/event-stream",
  "MCP-Protocol-Version": "2025-11-25",
};
type RpcResponse = {
  result?: {
    protocolVersion?: string;
    serverInfo?: { name: string; version: string };
    tools?: {
      name: string;
      inputSchema: { type: string; properties: Record<string, unknown> };
      annotations?: { readOnlyHint?: boolean };
    }[];
    content?: { type: string; text: string }[];
    isError?: boolean;
  };
  error?: { code: number; message: string };
};
async function rpc(method: string, params: Record<string, unknown> = {}) {
  const response = await handleMcp(
    new Request(endpoint, {
      method: "POST",
      headers: standardHeaders,
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    }),
  );
  return { response, message: (await response.json()) as RpcResponse };
}
const tool = (name: string, args: Record<string, unknown>) =>
  rpc("tools/call", { name, arguments: args });
const toolText = (message: RpcResponse) => message.result?.content?.[0]?.text ?? "";

beforeEach(() => {
  vi.stubGlobal("crypto", webcrypto);
  vi.clearAllMocks();
  backend.row = {
    id: taskId,
    revision: 3,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    state: {
      instruction: "Buy one pair of white size-9 sneakers for at most $120 total.",
      capabilityHash: "never-expose-hash",
      status: "approved",
      constraints: { ...DEMO_CONSTRAINTS },
      taskVersion: 1,
      expiresAt: new Date(Date.now() + 30 * 60_000).toISOString(),
      cart: [{ productId: "sneakers-essential", size: "9", color: "White", qty: 1 }],
      reviews: [],
      identity: "ChatGPT — demo identity",
    },
  };
  backend.policyRow = {
    id: "chatgpt-demo",
    allowed: true,
    version: 1,
    updated_at: new Date().toISOString(),
  };
  backend.capabilityTask.mockImplementation(async (id: string, key: string) => {
    if (id !== taskId || key !== capability) throw new Error("Invalid task capability");
    return backend.row;
  });
  backend.policy.mockImplementation(async () => backend.policyRow);
  backend.publicTask.mockImplementation((row: TaskRow) => {
    const items = resolveCart(row.state.cart);
    return { ...row.state, id: row.id, revision: row.revision, items, totals: cartTotals(items) };
  });
  backend.prepareTask.mockResolvedValue({
    taskId,
    capability,
    status: "pending",
    confirmationUrl: "https://agentcart.test/confirm?task=" + taskId,
  });
  backend.issueLaunch.mockResolvedValue({
    launchUrl: `https://agentcart.test/launch#${taskId}:one-use-code`,
    expiresInSeconds: 60,
  });
  backend.commit.mockResolvedValue(backend.row);
  backend.event.mockImplementation((type: string, payload: unknown, provenance: string) => ({
    id: "test-event-id",
    type,
    payload,
    provenance,
  }));
});
afterEach(() => vi.unstubAllGlobals());

describe("MCP Streamable HTTP transport", () => {
  it("initializes through the official SDK and exposes exactly four tools", async () => {
    const initialized = await rpc("initialize", {
      protocolVersion: "2025-11-25",
      capabilities: {},
      clientInfo: { name: "AgentCart integration test", version: "1.0" },
    });
    expect(initialized.response.status).toBe(200);
    expect(initialized.response.headers.get("cache-control")).toBe("no-store");
    expect(initialized.message.result?.protocolVersion).toBe("2025-11-25");
    expect(initialized.message.result?.serverInfo?.name).toBe("AgentCart demo shopping");
    const listed = await rpc("tools/list");
    expect(listed.response.status).toBe(200);
    expect(listed.message.result?.tools?.map((item) => item.name).sort()).toEqual([
      "create_browser_launch",
      "get_shopping_task",
      "prepare_shopping_task",
      "read_agent_page",
    ]);
    expect(
      listed.message.result?.tools?.find((item) => item.name === "prepare_shopping_task")
        ?.inputSchema.properties,
    ).toHaveProperty("constraints");
    expect(
      listed.message.result?.tools?.find((item) => item.name === "read_agent_page")?.annotations
        ?.readOnlyHint,
    ).toBe(true);
  });

  it("rejects cross-origin browser requests before touching task services", async () => {
    const response = await handleMcp(
      new Request(endpoint, {
        method: "POST",
        headers: { ...standardHeaders, Origin: "https://untrusted.example" },
        body: "{}",
      }),
    );
    expect(response.status).toBe(403);
    expect(backend.capabilityTask).not.toHaveBeenCalled();
    expect(backend.prepareTask).not.toHaveBeenCalled();
  });

  it("permits same-origin POST while rejecting unsupported methods", async () => {
    const response = await handleMcp(new Request(endpoint, { method: "GET" }));
    expect(response.status).toBe(405);
    expect(response.headers.get("Allow")).toBe("POST");
    const sameOrigin = await handleMcp(
      new Request(endpoint, {
        method: "POST",
        headers: { ...standardHeaders, Origin: "https://agentcart.test" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
      }),
    );
    expect(sameOrigin.status).toBe(200);
  });

  it.each([
    { label: "oversized body", body: " ".repeat(16_385), headers: standardHeaders, status: 413 },
    { label: "malformed JSON", body: "{", headers: standardHeaders, status: 400 },
    {
      label: "incorrect content type",
      body: "{}",
      headers: { ...standardHeaders, "Content-Type": "text/plain" },
      status: 415,
    },
    {
      label: "missing Streamable HTTP accept",
      body: "{}",
      headers: { ...standardHeaders, Accept: "application/json" },
      status: 406,
    },
  ])("rejects $label", async ({ body, headers, status }) => {
    const response = await handleMcp(new Request(endpoint, { method: "POST", headers, body }));
    expect(response.status).toBe(status);
    expect(backend.capabilityTask).not.toHaveBeenCalled();
  });
});

describe("MCP tool boundaries", () => {
  it("captures explicit instruction and constraints without granting permission", async () => {
    const args = {
      instruction: "Buy white size-9 sneakers under $120 including all fees",
      constraints: DEMO_CONSTRAINTS,
    };
    const { message } = await tool("prepare_shopping_task", args);
    expect(message.result?.isError).not.toBe(true);
    expect(backend.prepareTask).toHaveBeenCalledWith(
      args.instruction,
      DEMO_CONSTRAINTS,
      "https://agentcart.test",
    );
    expect(JSON.parse(toolText(message))).toMatchObject({ taskId, status: "pending" });
    expect(backend.issueLaunch).not.toHaveBeenCalled();
    expect(backend.commit).not.toHaveBeenCalled();
  });

  it("validates proposed constraints and capability length before backend calls", async () => {
    const invalidTask = await tool("prepare_shopping_task", {
      instruction: "shop",
      constraints: { ...DEMO_CONSTRAINTS, maxTotal: -1 },
    });
    expect(invalidTask.message.result?.isError || !!invalidTask.message.error).toBe(true);
    const invalidCapability = await tool("get_shopping_task", { taskId, capability: "short" });
    expect(invalidCapability.message.result?.isError || !!invalidCapability.message.error).toBe(
      true,
    );
    expect(backend.prepareTask).not.toHaveBeenCalled();
    expect(backend.capabilityTask).not.toHaveBeenCalled();
  });

  it("allows pending-task status without exposing cart or capability hash", async () => {
    backend.row.state.status = "pending";
    backend.policyRow.allowed = false;
    const { message } = await tool("get_shopping_task", { taskId, capability });
    expect(message.result?.isError).not.toBe(true);
    expect(JSON.parse(toolText(message))).toMatchObject({
      status: "pending",
      merchantAllowed: false,
      receipt: null,
    });
    expect(toolText(message)).not.toContain("never-expose-hash");
    expect(toolText(message)).not.toContain("sneakers-essential");
  });

  it.each(["denied", "expired", "pending", "forged"])(
    "blocks a %s task from structured pages",
    async (condition) => {
      if (condition === "denied") backend.policyRow.allowed = false;
      if (condition === "expired")
        backend.row.state.expiresAt = new Date(Date.now() - 1).toISOString();
      if (condition === "pending") backend.row.state.status = "pending";
      const args = {
        taskId,
        capability: condition === "forged" ? "forged-capability-that-is-long-enough" : capability,
        path: "/cart",
        format: "json",
      };
      const { message } = await tool("read_agent_page", args);
      expect(message.result?.isError).toBe(true);
      expect(backend.commit).not.toHaveBeenCalled();
      expect(toolText(message)).not.toContain("sneakers-essential");
      if (condition !== "pending") {
        const status = await tool("get_shopping_task", args);
        expect(status.message.result?.isError).toBe(true);
      }
    },
  );

  it.each(["md", "json", "yaml"])(
    "serves approved %s cart from shared catalog and retains document evidence",
    async (format) => {
      const { message } = await tool("read_agent_page", {
        taskId,
        capability,
        path: "/cart",
        format,
      });
      expect(message.result?.isError).not.toBe(true);
      expect(toolText(message)).toContain("Essential Sneakers");
      expect(toolText(message)).toContain("104.75");
      expect(toolText(message)).not.toContain("never-expose-hash");
      expect(backend.commit).toHaveBeenCalledWith(
        backend.row,
        backend.row.state,
        [expect.objectContaining({ type: "agent_doc_view", provenance: "mcp:capability" })],
        1,
      );
    },
  );

  it("does not return a document when authoritative request evidence cannot be saved", async () => {
    backend.commit.mockRejectedValueOnce(new Error("Evidence unavailable"));
    const { message } = await tool("read_agent_page", {
      taskId,
      capability,
      path: "/cart",
      format: "json",
    });
    expect(message.result?.isError).toBe(true);
    expect(toolText(message)).toBe("Evidence unavailable");
  });

  it("delegates launch enforcement to the shared service and maps denial to MCP error", async () => {
    const args = { taskId, capability };
    const approved = await tool("create_browser_launch", args);
    expect(approved.message.result?.isError).not.toBe(true);
    expect(backend.issueLaunch).toHaveBeenCalledWith(taskId, capability, "https://agentcart.test");
    backend.issueLaunch.mockRejectedValueOnce(
      new Error("Merchant has blocked ChatGPT — demo identity"),
    );
    const denied = await tool("create_browser_launch", args);
    expect(denied.message.result?.isError).toBe(true);
    expect(toolText(denied.message)).toContain("blocked");
  });
});
