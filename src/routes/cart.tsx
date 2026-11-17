import { createFileRoute, Link } from "@tanstack/react-router";
import { Trash2 } from "lucide-react";
import { cartTotals, money } from "@/lib/catalog";
import { Summary } from "@/components/store/Summary";
import { useCart } from "@/lib/cart";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/cart")({
  head: () => ({ meta: [
    { title: "Your cart — AgentCart" }, { name: "description", content: "Review the items in your shopping cart." },
    { property: "og:title", content: "Your cart — AgentCart" }, { property: "og:description", content: "Review the items in your shopping cart." },
  ] }),
  component: CartPage,
});

function CartPage() {
  const { items, setQty, remove } = useCart();
  const t = cartTotals(items);
  if (items.length === 0) return (
    <div className="mx-auto max-w-3xl px-4 py-20 text-center">
      <h1 className="text-3xl font-bold">Your cart is empty</h1>
      <Button variant="buy" className="mt-6" asChild><Link to="/search" search={{}}>Continue shopping</Link></Button>
    </div>
  );
  return (
    <div className="mx-auto grid max-w-7xl gap-6 px-4 py-8 md:grid-cols-[1fr_320px]">
      <section className="rounded-lg border bg-card p-4">
        <h1 className="border-b pb-3 text-2xl font-bold">Shopping cart</h1>
        <ul>
          {items.map((i) => {
            const key = `${i.productId}-${i.size}-${i.color}`;
            return (
              <li key={key} className="flex gap-4 border-b py-4" data-testid={`cart-item-${key}`}>
                <img src={i.image} alt={i.name} width={96} height={120} className="h-28 w-24 rounded object-cover" />
                <div className="flex-1">
                  <Link to="/product/$id" params={{ id: i.productId }} className="font-semibold hover:underline">{i.name}</Link>
                  <p className="text-xs text-muted-foreground">Size {i.size} · {i.color}</p>
                  <div className="mt-3 flex items-center gap-3 text-sm">
                    <select aria-label="Quantity" data-testid={`cart-qty-${key}`} value={i.qty} onChange={(e) => setQty(i.productId, i.size, i.color, Number(e.target.value))} className="rounded border bg-background px-2 py-1">
                      {Array.from({ length: 10 }, (_, n) => n + 1).map((n) => <option key={n} value={n}>Qty {n}</option>)}
                    </select>
                    <button data-testid={`cart-remove-${key}`} onClick={() => remove(i.productId, i.size, i.color)} className="flex items-center gap-1 text-xs text-primary hover:underline"><Trash2 className="h-3.5 w-3.5" /> Remove</button>
                  </div>
                </div>
                <span className="font-bold">{money(i.price * i.qty)}</span>
              </li>
            );
          })}
        </ul>
      </section>
      <Summary t={t} action={<Button variant="buy" className="w-full rounded-full" asChild><Link to="/checkout" data-testid="proceed-checkout">Proceed to checkout</Link></Button>} />
    </div>
  );
}

