import { createServerFn } from "@tanstack/react-start";

export type ReviewInput = {
  sessionId: string;
  items: { productId: string; size: string; color: string; qty: number; price: number }[];
  total: number;
};
export type ReviewVerdict = { decision: "approved" | "needs_confirmation" | "rejected"; reason: string; reviewer: string };

// Placeholder for the future LLM-as-a-judge + user confirmation step.
// Replace the handler body; the checkout page already awaits this verdict.
export const preCheckoutReview = createServerFn({ method: "POST" })
  .inputValidator((d: ReviewInput) => {
    if (!d || typeof d.sessionId !== "string" || !Array.isArray(d.items)) throw new Error("Invalid review input");
    return d;
  })
  .handler(async ({ data }): Promise<ReviewVerdict> => {
    if (data.items.length === 0) return { decision: "rejected", reason: "Cart is empty", reviewer: "stub" };
    return { decision: "approved", reason: "Stub reviewer: auto-approved", reviewer: "stub" };
  });
