import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { Loader2, ShieldCheck } from "lucide-react";
import { cartTotals, money } from "@/lib/catalog";
import { useCart } from "@/lib/cart";
import { track, flushNow } from "@/lib/tracker";
import { preCheckoutReview } from "@/lib/checkout.functions";
import { placeDemoOrder } from "@/lib/tasks.functions";
import { Summary } from "@/components/store/Summary";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/checkout")({
  head: () => ({
    meta: [
      { title: "Demo checkout — AgentCart" },
      {
        name: "description",
        content: "Review your authorized demo purchase. No payment or fulfillment.",
      },
    ],
  }),
  component: Checkout,
});

function Checkout() {
  const { items, task, pending, error } = useCart();
  const navigate = useNavigate();
  const totals = task?.totals ?? cartTotals(items);
  const [busy, setBusy] = useState(false);
  const [verdict, setVerdict] = useState<string | null>(null);
  useEffect(() => {
    if (items.length) track("checkout_start", { itemCount: items.length });
  }, [items.length]);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!items.length || busy || pending) return;
    setBusy(true);
    setVerdict(null);
    try {
      const review = await preCheckoutReview();
      if (review.decision !== "approved") {
        setVerdict(review.reason);
        return;
      }
      const receipt = await placeDemoOrder();
      await flushNow().catch(() => undefined);
      await navigate({ to: "/order/$id", params: { id: receipt.id } });
    } catch (error) {
      setVerdict(error instanceof Error ? error.message : "Checkout failed");
    } finally {
      setBusy(false);
    }
  };

  if (pending)
    return (
      <p className="p-12 text-center" role="status">
        Loading authorized cart…
      </p>
    );
  if (error)
    return (
      <p className="p-12 text-center" role="alert">
        {error}
      </p>
    );
  if (!items.length)
    return (
      <div className="p-20 text-center">
        Your cart is empty.{" "}
        <Link to="/search" search={{}} className="underline" data-testid="checkout-shop">
          Shop now
        </Link>
      </div>
    );

  return (
    <div className="mx-auto grid max-w-6xl gap-6 px-4 py-8 md:grid-cols-[1fr_320px]">
      <form id="checkout-form" onSubmit={submit} className="space-y-6" data-testid="checkout-form">
        <h1 className="text-2xl font-bold">Demo checkout</h1>
        <p className="rounded-lg border bg-secondary p-4 text-sm">
          No payment, shipping, or fulfillment occurs. This records one demo order within the
          shopper’s confirmed permission.
        </p>
        {task && (
          <section className="rounded-lg border bg-card p-4 text-sm">
            <h2 className="font-bold">Confirmed task</h2>
            <p className="mt-2 whitespace-pre-wrap">
              {task.confirmedInstruction ?? task.instruction}
            </p>
            <p className="mt-2">
              {task.constraints.quantity} × {task.constraints.color} {task.constraints.type}, size{" "}
              {task.constraints.size} · maximum {money(task.constraints.maxTotal)} including tax and
              shipping
            </p>
            <p className="mt-2 text-xs text-muted-foreground">
              Permission expires {new Date(task.expiresAt).toLocaleString()} · {task.identity}
            </p>
          </section>
        )}
        <section className="rounded-lg border bg-card p-4">
          <h2 className="mb-2 text-sm font-bold">Review items</h2>
          <ul className="divide-y text-sm">
            {items.map((item) => (
              <li
                key={`${item.productId}-${item.size}-${item.color}`}
                className="flex justify-between gap-4 py-2"
              >
                <span>
                  {item.qty} × {item.name}{" "}
                  <span className="text-muted-foreground">
                    ({item.size}, {item.color})
                  </span>
                </span>
                <span>{money(item.qty * item.price)}</span>
              </li>
            ))}
          </ul>
          <Link
            to="/cart"
            className="mt-3 inline-block text-sm underline"
            data-testid="checkout-edit-cart"
          >
            Edit cart
          </Link>
        </section>
        {verdict && (
          <p
            role="alert"
            className="rounded-md border border-deal bg-card p-3 text-sm text-deal"
            data-testid="review-blocked"
          >
            Order paused: {verdict}
            {task && (
              <>
                {" "}
                <Link
                  to="/confirm"
                  search={{ task: task.id }}
                  data-testid="checkout-confirm-scope"
                  className="underline"
                >
                  Ask the shopper to review permission
                </Link>
                .
              </>
            )}
          </p>
        )}
      </form>
      <Summary
        t={totals}
        action={
          <>
            <Button
              type="submit"
              form="checkout-form"
              variant="buy"
              className="w-full rounded-full"
              disabled={busy || pending}
              data-testid="place-order"
            >
              {busy ? (
                <>
                  <Loader2 className="animate-spin" /> Reviewing order…
                </>
              ) : (
                "Place demo order"
              )}
            </Button>
            <p className="flex items-center gap-1 text-[11px] text-muted-foreground">
              <ShieldCheck className="h-3.5 w-3.5" /> Rules and an AI review must approve this cart.
            </p>
          </>
        }
      />
    </div>
  );
}
