import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { money } from "@/lib/catalog";
import type { CartItem } from "@/lib/cart";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/order/$id")({
  head: () => ({ meta: [
    { title: "Order confirmed — AgentCart" }, { name: "description", content: "Your order confirmation." },
    { property: "og:title", content: "Order confirmed — AgentCart" }, { property: "og:description", content: "Your order confirmation." },
    { name: "robots", content: "noindex" },
  ] }),
  component: OrderPage,
});

type Order = { id: string; items: CartItem[]; totals: { total: number }; shipTo: { fullName: string; city: string; zip: string } };

function OrderPage() {
  const { id } = Route.useParams();
  const [order, setOrder] = useState<Order | null | undefined>(undefined);
  useEffect(() => { const raw = localStorage.getItem(`agentcart_order_${id}`); setOrder(raw ? JSON.parse(raw) : null); }, [id]);
  if (order === undefined) return null;
  if (!order) return <div className="p-20 text-center">Order not found.</div>;
  return (
    <div className="mx-auto max-w-2xl px-4 py-12">
      <div className="rounded-lg border bg-card p-6 shadow-card">
        <CheckCircle2 className="h-10 w-10 text-success" />
        <h1 className="mt-3 text-2xl font-bold">Order placed, thank you!</h1>
        <p className="mt-1 text-sm text-muted-foreground">Order <strong data-testid="order-id">{order.id}</strong> · shipping to {order.shipTo.fullName}, {order.shipTo.city} {order.shipTo.zip}</p>
        <ul className="mt-4 divide-y text-sm">{order.items.map((i) => <li key={`${i.productId}-${i.size}-${i.color}`} className="flex justify-between py-2"><span>{i.qty} × {i.name} ({i.size}, {i.color})</span><span>{money(i.qty * i.price)}</span></li>)}</ul>
        <p className="mt-3 flex justify-between border-t pt-3 font-bold"><span>Total</span><span>{money(order.totals.total)}</span></p>
        <Button variant="buy" className="mt-6" asChild><Link to="/">Continue shopping</Link></Button>
      </div>
    </div>
  );
}
