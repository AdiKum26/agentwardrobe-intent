import { createServerFn } from "@tanstack/react-start";
import type { Verdict } from "./task-types";
export type ReviewVerdict = Verdict;
// Preserve the verdict shape; detailed rules/model evidence is retained with the task.
export const preCheckoutReview = createServerFn({ method: "POST" }).handler(
  async (): Promise<ReviewVerdict> => (await import("./tasks.server")).reviewCart(),
);
