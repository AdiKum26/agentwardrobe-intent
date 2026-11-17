import type { ReactNode } from "react";
import { cartTotals, money, SHIPPING_FREE_OVER } from "@/lib/catalog";

export function Summary({ t, action }: { t: ReturnType<typeof cartTotals>; action?: ReactNode }) {
  return (
    <aside className="h-fit space-y-2 rounded-lg border bg-card p-4 text-sm shadow-card" data-testid="order-summary">
      {t.shipping > 0 && <p className="rounded bg-secondary p-2 text-xs">Add {money(SHIPPING_FREE_OVER - t.subtotal)} more for free shipping.</p>}
      <Row k="Subtotal" v={money(t.subtotal)} /><Row k="Shipping" v={t.shipping ? money(t.shipping) : "FREE"} /><Row k="Estimated tax" v={money(t.tax)} />
      <div className="flex justify-between border-t pt-2 text-base font-bold"><span>Total</span><span data-testid="order-total">{money(t.total)}</span></div>
      {action}
    </aside>
  );
}
const Row = ({ k, v }: { k: string; v: string }) => <div className="flex justify-between"><span className="text-muted-foreground">{k}</span><span>{v}</span></div>;
