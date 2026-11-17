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
    const verdict: ReviewVerdict = data.items.length === 0
      ? { decision: "rejected", reason: "Cart is empty", reviewer: "stub" }
      : { decision: "approved", reason: "Stub reviewer: auto-approved", reviewer: "stub" };
    if (/^[\w-]{4,64}$/.test(data.sessionId)) {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      await supabaseAdmin.from("agent_sessions").update({ judge_verdict: verdict as never }).eq("id", data.sessionId);
    }
    return verdict;
  });
