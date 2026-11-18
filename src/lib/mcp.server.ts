import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { z } from "zod/v4";
import { constraintsSchema } from "./task-types";
import {
  capabilityTask,
  issueLaunch,
  policy,
  prepareTask,
  publicTask,
  commit,
  event,
} from "./tasks.server";
import { requirePermission } from "./task-rules";
import { taskDocument } from "./task-document.server";

export async function handleMcp(request: Request): Promise<Response> {
  const origin = new URL(request.url).origin;
  if (request.headers.get("origin") && request.headers.get("origin") !== origin)
    return new Response("Origin not allowed", { status: 403 });
  if (request.method !== "POST")
    return new Response("Use Streamable HTTP POST", { status: 405, headers: { Allow: "POST" } });
  const server = new McpServer({ name: "AgentCart demo shopping", version: "1.0.0" });
  const result = async (action: () => Promise<unknown>) => {
    try {
      const data = await action();
      return {
        content: [
          { type: "text" as const, text: typeof data === "string" ? data : JSON.stringify(data) },
        ],
      };
    } catch (error) {
      return {
        isError: true,
        content: [
          {
            type: "text" as const,
            text: error instanceof Error ? error.message : "Operation unavailable",
          },
        ],
      };
    }
  };
  const capability = { taskId: z.string().uuid(), capability: z.string().min(32).max(200) };
  server.registerTool(
    "prepare_shopping_task",
    {
      description:
        "Submit only the shopper's shopping instruction and proposed constraints. Agent-reported until the shopper confirms on a separate passcode-protected page. Does not grant shopping authority. Demo identity; no real payments.",
      inputSchema: { instruction: z.string().min(1).max(4000), constraints: constraintsSchema },
      annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
    },
    (args) => result(() => prepareTask(args.instruction, args.constraints, origin)),
  );
  server.registerTool(
    "get_shopping_task",
    {
      description:
        "Read task approval/progress or one demo receipt using its capability. Never approves consent. Merchant policy and expiry enforced.",
      inputSchema: capability,
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    (args) =>
      result(async () => {
        const row = await capabilityTask(args.taskId, args.capability);
        const p = await policy();
        if (row.state.status !== "pending") requirePermission(row.state, p, true);
        const task = publicTask(row);
        return {
          taskId: task.id,
          status: task.status,
          merchantAllowed: p.allowed,
          expiresAt: task.expiresAt,
          constraints: task.constraints,
          receipt: task.order ?? null,
          next:
            task.status === "completed"
              ? "Demo order completed; return the receipt to the shopper. This task cannot shop again."
              : task.status === "pending"
                ? "Ask shopper to confirm; task capability cannot approve"
                : "Create a browser launch to shop",
        };
      }),
  );
  server.registerTool(
    "create_browser_launch",
    {
      description:
        "After shopper confirmation and merchant allowance, issue a 60-second single-use browser launch. Open returned URL in the cloud browser. Cookies are separate from MCP and Chrome.",
      inputSchema: capability,
      annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
    },
    (args) => result(() => issueLaunch(args.taskId, args.capability, origin)),
  );
  server.registerTool(
    "read_agent_page",
    {
      description:
        "Read authorized home/search/product/cart/checkout as Markdown, JSON or YAML. Uses shared catalog and server cart. Cart changes and checkout happen by clicking in the admitted browser.",
      inputSchema: {
        ...capability,
        path: z.string().max(200),
        format: z.enum(["md", "json", "yaml"]).default("md"),
        query: z.record(z.string(), z.string().max(200)).optional(),
      },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    (args) =>
      result(async () => {
        const row = await capabilityTask(args.taskId, args.capability);
        const p = await policy();
        requirePermission(row.state, p);
        const text = await taskDocument(row, args.path, args.format, args.query);
        await commit(
          row,
          row.state,
          [event("agent_doc_view", { path: args.path, format: args.format }, "mcp:capability")],
          p.version,
        );
        return text;
      }),
  );
  const transport = new WebStandardStreamableHTTPServerTransport({
    enableJsonResponse: true,
    maxRequestBodySize: 16_384,
  });
  await server.connect(transport);
  try {
    const response = await transport.handleRequest(request);
    response.headers.set("Cache-Control", "no-store");
    return response;
  } finally {
    await server.close();
  }
}
