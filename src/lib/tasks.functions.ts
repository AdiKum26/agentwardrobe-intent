import { createServerFn } from "@tanstack/react-start";
import { z } from "zod/v4";
import { constraintsSchema, lineSchema } from "./task-types";

export const browserTask = createServerFn({ method: "POST" }).handler(async () => {
  const s = await import("./tasks.server");
  return s.publicTask((await s.browserAdmission()).row);
});
export const mutateCart = createServerFn({ method: "POST" })
  .inputValidator(
    z.object({ operation: z.enum(["add", "set", "remove", "clear"]), line: lineSchema.optional() }),
  )
  .handler(async ({ data }) =>
    (await import("./tasks.server")).changeCart(data.operation, data.line),
  );
export const placeDemoOrder = createServerFn({ method: "POST" }).handler(async () =>
  (await import("./tasks.server")).placeOrder(),
);
export const getReceipt = createServerFn({ method: "POST" })
  .inputValidator(z.object({ id: z.string().max(100) }))
  .handler(async ({ data }) => {
    const s = await import("./tasks.server");
    const { row } = await s.browserAdmission(undefined, true);
    if (!row.state.order || row.state.order.id !== data.id)
      throw new Error("Receipt unavailable in this admitted browser");
    return row.state.order;
  });
export const shopperLogin = createServerFn({ method: "POST" })
  .inputValidator(z.object({ key: z.string().max(200) }))
  .handler(async ({ data }) => (await import("./tasks.server")).loginShopper(data.key));
export const confirmationTask = createServerFn({ method: "POST" })
  .inputValidator(z.object({ id: z.string().uuid() }))
  .handler(async ({ data }) => {
    const s = await import("./tasks.server");
    await s.requireShopper();
    return s.publicTask(await s.loadTask(data.id));
  });
export const confirmTask = createServerFn({ method: "POST" })
  .inputValidator(
    z.object({
      id: z.string().uuid(),
      constraints: constraintsSchema,
      instruction: z.string().trim().min(1).max(4000).optional(),
      version: z.number().int().positive(),
    }),
  )
  .handler(async ({ data }) =>
    (await import("./tasks.server")).confirm(
      data.id,
      data.constraints,
      data.version,
      data.instruction,
    ),
  );
export const redeemLaunch = createServerFn({ method: "POST" })
  .inputValidator(z.object({ id: z.string().uuid(), code: z.string().min(32).max(200) }))
  .handler(async ({ data }) => (await import("./tasks.server")).redeem(data.id, data.code));
const keySchema = z.string().max(200);
export const merchantDashboard = createServerFn({ method: "POST" })
  .inputValidator(z.object({ key: keySchema }))
  .handler(async ({ data }) => (await import("./tasks.server")).merchantData(data.key));
export const setAgentPolicy = createServerFn({ method: "POST" })
  .inputValidator(
    z.object({ key: keySchema, allowed: z.boolean(), version: z.number().int().positive() }),
  )
  .handler(async ({ data }) =>
    (await import("./tasks.server")).changePolicy(data.key, data.allowed, data.version),
  );
export const taskEvidence = createServerFn({ method: "POST" })
  .inputValidator(
    z.object({
      key: keySchema,
      taskId: z.string().uuid(),
      offset: z.number().int().nonnegative().optional(),
    }),
  )
  .handler(async ({ data }) =>
    (await import("./tasks.server")).evidence(data.key, data.taskId, data.offset),
  );
export const exportEvidence = createServerFn({ method: "POST" })
  .inputValidator(z.object({ key: keySchema, taskId: z.string().uuid() }))
  .handler(async ({ data }) =>
    (await import("./tasks.server")).exportBundle(data.key, data.taskId),
  );
export const agentPage = createServerFn({ method: "POST" })
  .inputValidator(
    z.object({
      path: z.string().max(200),
      format: z.enum(["md", "json", "yaml"]),
      query: z.record(z.string(), z.string().max(200)).optional(),
    }),
  )
  .handler(async ({ data }) => {
    const s = await import("./tasks.server");
    const { row, policy } = await s.browserAdmission();
    const { taskDocument } = await import("./task-document.server");
    const doc = await taskDocument(row, data.path, data.format, data.query);
    await s.commit(
      row,
      row.state,
      [
        s.event(
          "agent_doc_view",
          { path: data.path, format: data.format },
          "server:browser-document",
        ),
      ],
      policy.version,
    );
    return doc;
  });
