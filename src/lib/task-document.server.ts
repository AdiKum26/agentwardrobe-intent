import { buildDoc, serializeDoc, type Format } from "./agent-format";
import { publicTask } from "./tasks.server";
import type { TaskRow } from "./task-types";
export async function taskDocument(
  row: TaskRow,
  path: string,
  format: Format,
  query: Record<string, string> = {},
) {
  if (!/^\/(?:$|search$|cart$|checkout$|product\/[a-z0-9-]+$)/.test(path))
    throw new Error("Unsupported agent page");
  const url = new URL(path, "https://agentcart.invalid");
  Object.entries(query).forEach(([k, v]) => url.searchParams.set(k, v));
  const base = buildDoc(path, url);
  const task = publicTask(row);
  return serializeDoc(
    {
      ...base,
      task: {
        id: task.id,
        identity: task.identity,
        instruction: task.confirmedInstruction ?? task.instruction,
        status: task.status,
        constraints: task.constraints,
        expiresAt: task.expiresAt,
      },
      ...(["/cart", "/checkout"].includes(path)
        ? { cart: task.items, totals: task.totals, review: task.reviews.at(-1) ?? null }
        : {}),
    },
    format,
  );
}
