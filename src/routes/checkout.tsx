import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Loader2, ShieldCheck } from "lucide-react";
import { cartTotals, money } from "@/lib/catalog";
import { useCart } from "@/lib/cart";
import { track, flushNow } from "@/lib/tracker";
import { getSessionId } from "@/lib/session";
import { preCheckoutReview } from "@/lib/checkout.functions";
import { supabase } from "@/integrations/supabase/client";
import { Summary } from "@/components/store/Summary";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/checkout")({
  head: () => ({ meta: [
    { title: "Checkout — AgentCart" }, { name: "description", content: "Enter shipping details and place your order." },
    { property: "og:title", content: "Checkout — AgentCart" }, { property: "og:description", content: "Enter shipping details and place your order." },
  ] }),
  component: Checkout,
});

const FIELDS = [
  { name: "fullName", label: "Full name", auto: "name" }, { name: "email", label: "Email", auto: "email", type: "email" },
  { name: "address", label: "Street address", auto: "street-address" }, { name: "city", label: "City", auto: "address-level2" },
  { name: "zip", label: "ZIP code", auto: "postal-code" },
] as const;

function Checkout() {
  const { items, clear } = useCart();
  const navigate = useNavigate();
  const t = cartTotals(items);
  const [busy, setBusy] = useState(false);
  const [verdict, setVerdict] = useState<string | null>(null);
  useEffect(() => { if (items.length) track("checkout_start", { itemCount: items.length, total: t.total }); }, [items.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!items.length) return;
    const form = Object.fromEntries(new FormData(e.currentTarget)) as { fullName: string; city: string; zip: string };
    setBusy(true); setVerdict(null);
    try {
      const sessionId = getSessionId();
      const review = await preCheckoutReview({ data: { sessionId, total: t.total, items: items.map(({ productId, size, color, qty, price }) => ({ productId, size, color, qty, price })) } });
      track("pre_checkout_review", review);
      await supabase.from("agent_sessions").update({ judge_verdict: review as never }).eq("id", sessionId);
      if (review.decision !== "approved") { setVerdict(review.reason); return; }
      const orderId = `AC-${Date.now().toString(36).toUpperCase()}`;
      const order = { id: orderId, items, totals: t, shipTo: { fullName: form.fullName, city: form.city, zip: form.zip }, placedAt: new Date().toISOString() };
      localStorage.setItem(`agentcart_order_${orderId}`, JSON.stringify(order));
      track("order_placed", { orderId, total: t.total, itemCount: items.length });
      await flushNow();
      clear();
      navigate({ to: "/order/$id", params: { id: orderId } });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Checkout failed");
    } finally { setBusy(false); }
  };

  if (!items.length) return <div className="p-20 text-center">Your cart is empty. <Link to="/search" search={{}} className="underline">Shop now</Link></div>;

  return (
    <div className="mx-auto grid max-w-6xl gap-6 px-4 py-8 md:grid-cols-[1fr_320px]">
      <form id="checkout-form" onSubmit={submit} className="space-y-6" data-testid="checkout-form">
        <h1 className="text-2xl font-bold">Checkout</h1>
        <fieldset className="grid gap-3 rounded-lg border bg-card p-4 sm:grid-cols-2">
          <legend className="px-1 text-sm font-bold">1. Shipping address</legend>
          {FIELDS.map((f) => (
            <label key={f.name} className={`text-sm ${f.name === "address" ? "sm:col-span-2" : ""}`}>{f.label}
              <input required name={f.name} type={"type" in f ? f.type : "text"} autoComplete={f.auto} data-testid={`field-${f.name}`} className="mt-1 w-full rounded-md border bg-background px-3 py-2" />
            </label>
          ))}
        </fieldset>
        <fieldset className="grid gap-3 rounded-lg border bg-card p-4 sm:grid-cols-3">
          <legend className="px-1 text-sm font-bold">2. Payment (demo — use any test card)</legend>
          <label className="text-sm sm:col-span-3">Card number<input required name="card" inputMode="numeric" defaultValue="4242 4242 4242 4242" data-testid="field-card" className="mt-1 w-full rounded-md border bg-background px-3 py-2" /></label>
          <label className="text-sm">Expiry<input required name="exp" placeholder="MM/YY" defaultValue="12/30" data-testid="field-exp" className="mt-1 w-full rounded-md border bg-background px-3 py-2" /></label>
          <label className="text-sm">CVC<input required name="cvc" defaultValue="123" data-testid="field-cvc" className="mt-1 w-full rounded-md border bg-background px-3 py-2" /></label>
        </fieldset>
        <section className="rounded-lg border bg-card p-4">
          <h2 className="mb-2 text-sm font-bold">3. Review items</h2>
          <ul className="divide-y text-sm">{items.map((i) => <li key={`${i.productId}-${i.size}-${i.color}`} className="flex justify-between py-2"><span>{i.qty} × {i.name} <span className="text-muted-foreground">({i.size}, {i.color})</span></span><span>{money(i.qty * i.price)}</span></li>)}</ul>
        </section>
        {verdict && <p role="alert" className="rounded-md border border-deal bg-card p-3 text-sm text-deal" data-testid="review-blocked">Order paused: {verdict}</p>}
      </form>
      <Summary t={t} action={
        <>
          <Button type="submit" form="checkout-form" variant="buy" className="w-full rounded-full" disabled={busy} data-testid="place-order">
            {busy ? <><Loader2 className="animate-spin" /> Reviewing order…</> : "Place order"}
          </Button>
          <p className="flex items-center gap-1 text-[11px] text-muted-foreground"><ShieldCheck className="h-3.5 w-3.5" /> Every order is reviewed before it's confirmed.</p>
        </>
      } />
    </div>
  );
}
