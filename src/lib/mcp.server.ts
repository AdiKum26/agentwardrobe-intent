import {
  McpServer,
  createMcpHandler,
  createRequestStateCodec,
  inputRequired,
  inputResponse,
} from "@modelcontextprotocol/server";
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
  digest,
  confirmFromMcp,
} from "./tasks.server";
import { requirePermission } from "./task-rules";
import { taskDocument } from "./task-document.server";

export async function handleMcp(request: Request): Promise<Response> {
  const origin = new URL(request.url).origin;
  if (request.headers.get("origin") && request.headers.get("origin") !== origin)
    return new Response("Origin not allowed", { status: 403 });
  if (request.method !== "POST")
    return new Response("Use Streamable HTTP POST", { status: 405, headers: { Allow: "POST" } });
  const handler = createMcpHandler(
    async ({ era }) => {
      const secret = process.env["DEMO_SHOPPER_KEY"];
      const codec = secret
        ? createRequestStateCodec<{ taskId: string; revision: number; capabilityHash: string }>({
            key: await digest(`agentcart:mcp-confirmation:${secret}`),
            ttlSeconds: 300,
          })
        : undefined;
      const server = new McpServer(
        { name: "AgentCart demo shopping", version: "1.1.0" },
        {
          ...(codec ? { requestState: { verify: codec.verify } } : {}),
        },
      );
      const result = async (action: () => Promise<unknown>) => {
        try {
          const data = await action();
          return {
            content: [
              {
                type: "text" as const,
                text: typeof data === "string" ? data : JSON.stringify(data),
              },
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
            "Collect the shopper's product type, size, color, quantity and total budget first; ask concise questions for missing details instead of guessing. Submit only the shopping instruction and agreed constraints. Then call confirm_shopping_task for one native in-chat confirmation. Does not grant shopping authority. Demo identity; no real payments.",
          inputSchema: { instruction: z.string().min(1).max(4000), constraints: constraintsSchema },
          annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
        },
        (args) => result(() => prepareTask(args.instruction, args.constraints, origin)),
      );
      server.registerTool(
        "confirm_shopping_task",
        {
          title: "Confirm shopping permission",
          description:
            "Present one native shopper confirmation in ChatGPT for this exact task and scope. Call after prepare_shopping_task. Only the host's confirmation response grants demo shopping permission; a conversational yes or agent-supplied argument cannot approve. Unsupported clients receive a secure confirmation link. After approval, create a fresh browser launch for this same task.",
          inputSchema: z.object(capability).strict(),
          annotations: {
            readOnlyHint: false,
            destructiveHint: false,
            openWorldHint: false,
            idempotentHint: true,
          },
        },
        async (args, ctx) => {
          try {
            const row = await capabilityTask(args.taskId, args.capability);
            if (row.state.status !== "pending") {
              return result(async () => {
                requirePermission(row.state, await policy(), true);
                return {
                  taskId: row.id,
                  status: row.state.status,
                  receipt: row.state.order ?? null,
                  next: row.state.order
                    ? "Return this receipt; do not shop again."
                    : "Create a fresh browser launch for this task.",
                };
              });
            }
            const caps = server.server.getClientCapabilities();
            if (era !== "modern" || !caps?.elicitation?.form || !codec) {
              return result(async () => ({
                taskId: row.id,
                status: "pending",
                confirmationUrl: `${origin}/confirm?task=${row.id}`,
                next: "This client cannot show native confirmation. Ask the shopper to confirm using the secure link, then check this same task.",
              }));
            }
            const state = ctx.mcpReq.requestState<{
              taskId: string;
              revision: number;
              capabilityHash: string;
            }>();
            const response = inputResponse(ctx.mcpReq.inputResponses, "shopping_permission");
            if (state) {
              if (
                state.taskId !== row.id ||
                state.revision !== row.revision ||
                state.capabilityHash !== row.state.capabilityHash
              )
                throw new Error("Shopping scope changed; request a new confirmation.");
              if (response.kind === "elicit" && response.action === "accept") {
                const answer = z.object({ approve: z.boolean() }).strict().parse(response.content);
                if (answer.approve)
                  return result(() => confirmFromMcp(row.id, args.capability, state.revision));
                return result(async () => ({
                  taskId: row.id,
                  status: "pending",
                  next: "Shopper did not authorize shopping. Stop; do not launch or purchase.",
                }));
              }
              if (
                response.kind === "elicit" &&
                (response.action === "decline" || response.action === "cancel")
              )
                return result(async () => ({
                  taskId: row.id,
                  status: "pending",
                  next: "Shopper declined or cancelled. Stop; do not launch or purchase.",
                }));
            } else if (ctx.mcpReq.inputResponses)
              throw new Error("A fresh server-issued confirmation is required.");
            const c = row.state.constraints;
            const schema = {
              type: "object" as const,
              properties: {
                approve: {
                  type: "boolean" as const,
                  title: "Authorize this one demo purchase",
                  default: false,
                },
              },
              required: ["approve"],
            };
            const extended = !!(
              caps.extensions?.["openai/elicitation"] as { form?: unknown } | undefined
            )?.form;
            return inputRequired({
              requestState: await codec.mint({
                taskId: row.id,
                revision: row.revision,
                capabilityHash: row.state.capabilityHash,
              }),
              inputRequests: {
                shopping_permission: {
                  method: "elicitation/create",
                  params: {
                    mode: "form",
                    message: `Allow AgentCart to buy ${c.quantity} × ${c.color} ${c.type}, size ${c.size}, in ${c.category}, for at most $${c.maxTotal.toFixed(2)} including tax and shipping? ${c.substitutions ? "Substitutions within this scope allowed." : "No substitutions."} Valid for ${c.minutes} minutes and one demo order. No real payment or fulfillment.\n\nYour instruction: ${row.state.instruction}`,
                    requestedSchema: extended ? { type: "object", properties: {} } : schema,
                    ...(extended
                      ? { _meta: { "openai/elicitation": { requestedSchema: schema } } }
                      : {}),
                  },
                },
              },
            });
          } catch (error) {
            return result(async () => {
              throw error;
            });
          }
        },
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
                    ? "Call confirm_shopping_task for native shopper confirmation; task capability alone cannot approve"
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
      return server;
    },
    { maxRequestBodySize: 16_384 },
  );
  const response = await handler.fetch(request);
  response.headers.set("Cache-Control", "no-store");
  return response;
}
