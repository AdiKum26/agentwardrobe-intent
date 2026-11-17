import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { CheckCircle2 } from "lucide-react";
import { money } from "@/lib/catalog";
import { getReceipt } from "@/lib/tasks.functions";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/order/$id")({
  head: () => ({
    meta: [
      { title: "Demo order receipt — AgentCart" },
      {
        name: "description",
        content: "Server-recorded demo order receipt. No payment or fulfillment.",
      },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: OrderPage,
});

function OrderPage() {
  const { id } = Route.useParams();
  const receipt = useQuery({
    queryKey: ["receipt", id],
    queryFn: () => getReceipt({ data: { id } }),
    retry: false,
  });
  if (receipt.isLoading)
    return (
      <p className="p-12 text-center" role="status">
        Loading server receipt…
      </p>
    );
  if (receipt.error || !receipt.data)
    return (
      <p className="p-12 text-center" role="alert">
        {receipt.error?.message ?? "Order not found"}
      </p>
    );
  const order = receipt.data;
  return (
    <div className="mx-auto max-w-2xl px-4 py-12">
      <div className="rounded-lg border bg-card p-6 shadow-card">
        <CheckCircle2 className="h-10 w-10 text-success" />
        <h1 className="mt-3 text-2xl font-bold">Demo order recorded</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Order <strong data-testid="order-id">{order.id}</strong> ·{" "}
          {new Date(order.placedAt).toLocaleString()}
        </p>
        <p className="mt-3 text-sm">
          No payment or fulfillment. The task’s one-order permission has been consumed.
        </p>
        <ul className="mt-4 divide-y text-sm">
          {order.items.map((item) => (
            <li
              key={`${item.productId}-${item.size}-${item.color}`}
              className="flex justify-between gap-4 py-2"
            >
              <span>
                {item.qty} × {item.name} ({item.size}, {item.color})
              </span>
              <span>{money(item.qty * item.price)}</span>
            </li>
          ))}
        </ul>
        <dl className="mt-3 space-y-2 border-t pt-3 text-sm">
          <div className="flex justify-between">
            <dt>Subtotal</dt>
            <dd>{money(order.totals.subtotal)}</dd>
          </div>
          <div className="flex justify-between">
            <dt>Shipping</dt>
            <dd>{money(order.totals.shipping)}</dd>
          </div>
          <div className="flex justify-between">
            <dt>Tax</dt>
            <dd>{money(order.totals.tax)}</dd>
          </div>
          <div className="flex justify-between font-bold">
            <dt>Total</dt>
            <dd data-testid="order-total">{money(order.totals.total)}</dd>
          </div>
        </dl>
        <p className="mt-4 break-all text-xs text-muted-foreground">
          Review {order.reviewId} · task version {order.taskVersion} · policy version{" "}
          {order.policyVersion}
        </p>
        <Button variant="outline" className="mt-6" asChild>
          <Link to="/agent-sessions" data-testid="receipt-dashboard">
            Merchant evidence dashboard
          </Link>
        </Button>
      </div>
    </div>
  );
}
