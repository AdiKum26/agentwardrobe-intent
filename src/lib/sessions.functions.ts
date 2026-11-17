import { createServerFn } from "@tanstack/react-start";
import { z } from "zod/v4";

// Session IDs supplied by a browser are labels only. Bind telemetry to admission on the server.
export const ensureSession = createServerFn({ method: "POST" })
  .inputValidator(z.object({ id: z.string().max(64), webdriver: z.boolean().optional() }))
  .handler(async () => {
    const { browserAdmission } = await import("./tasks.server");
    const { row } = await browserAdmission();
    return { ok: true as const, sessionId: row.id };
  });
export const logEvents = createServerFn({ method: "POST" })
  .inputValidator(
    z.object({
      events: z
        .array(
          z.object({
            id: z.string().uuid(),
            session_id: z.string().max(64),
            type: z.string().max(40),
            path: z.string().max(500),
            payload: z.record(z.string(), z.unknown()),
          }),
        )
        .min(1)
        .max(50),
    }),
  )
  .handler(async ({ data }) => (await import("./tasks.server")).telemetry(data.events));
