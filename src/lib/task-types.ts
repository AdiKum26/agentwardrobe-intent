import { z } from "zod/v4";
import type { cartTotals } from "./catalog";

export const constraintsSchema = z.object({
  category: z.enum(["men", "women", "kids", "shoes", "accessories"]),
  type: z.string().trim().min(1).max(100),
  size: z
    .string()
    .trim()
    .min(1)
    .max(30)
    .transform((size) =>
      size
        .replace(/^US\s*(?:size\s*)?(?=\d)/i, "")
        .replace(/\s+US$/i, "")
        .trim(),
    ),
  color: z.string().trim().min(1).max(50),
  quantity: z.number().int().min(1).max(10),
  maxTotal: z.number().finite().positive().max(10000),
  substitutions: z.boolean(),
  minutes: z.number().int().min(1).max(30),
});
export type Constraints = z.infer<typeof constraintsSchema>;
export const lineSchema = z.object({
  productId: z.string().max(100),
  size: z.string().max(30),
  color: z.string().max(50),
  qty: z.number().int().min(1).max(10),
});
export type TaskLine = z.infer<typeof lineSchema>;
export type ResolvedLine = TaskLine & { price: number; name: string; image: string };
export type Verdict = {
  decision: "approved" | "needs_confirmation" | "rejected";
  reason: string;
  reviewer: string;
};
export type Review = Verdict & {
  id: string;
  at: string;
  cart: ResolvedLine[];
  totals: ReturnType<typeof cartTotals>;
  rules: string[];
  cartHash: string;
  taskVersion: number;
  policyVersion: number;
  expiresAt: string;
  model: string;
  requestedModel?: string;
  promptVersion: string;
};
export type Receipt = {
  id: string;
  taskId: string;
  items: ResolvedLine[];
  totals: ReturnType<typeof cartTotals>;
  placedAt: string;
  reviewId: string;
  taskVersion: number;
  policyVersion: number;
  demo: true;
};
export type TaskState = {
  instruction: string;
  confirmedInstruction?: string;
  capabilityHash: string;
  status: "pending" | "approved" | "completed";
  constraints: Constraints;
  taskVersion: number;
  expiresAt: string;
  confirmedAt?: string;
  confirmationMethod?: "shopper-passcode" | "mcp-host-form";
  cart: TaskLine[];
  reviews: Review[];
  order?: Receipt;
  browserHash?: string;
  launchHash?: string;
  launchExpiresAt?: string;
  admittedAt?: string;
  identity: "ChatGPT — demo identity";
};
export type TaskRow = {
  id: string;
  revision: number;
  state: TaskState;
  created_at: string;
  updated_at: string;
};
export type PublicTask = Omit<
  TaskState,
  "capabilityHash" | "browserHash" | "launchHash" | "launchExpiresAt"
> & { id: string; revision: number; items: ResolvedLine[]; totals: ReturnType<typeof cartTotals> };
export type Policy = { id: string; allowed: boolean; version: number; updated_at: string };
export type JsonValue =
  string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue };
export type Evidence = {
  id: string;
  task_id: string;
  type: string;
  provenance: string;
  payload: { [key: string]: JsonValue };
  created_at: string;
};
export const DEMO_CONSTRAINTS: Constraints = {
  category: "shoes",
  type: "Sneakers",
  size: "9",
  color: "White",
  quantity: 1,
  maxTotal: 120,
  substitutions: false,
  minutes: 30,
};
