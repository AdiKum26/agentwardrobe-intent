import { Link } from "@tanstack/react-router";
import { money, type Product } from "@/lib/catalog";
import { Stars } from "./Stars";

export function ProductCard({ p }: { p: Product }) {
  const sale = p.listPrice > p.price;
  return (
    <Link to="/product/$id" params={{ id: p.id }} data-testid={`product-card-${p.id}`}
      className="group flex flex-col overflow-hidden rounded-lg border bg-card shadow-card transition hover:-translate-y-0.5">
      <div className="relative aspect-[4/5] overflow-hidden bg-muted">
        <img src={p.image} alt={p.name} loading="lazy" width={768} height={960} className="h-full w-full object-cover transition duration-500 group-hover:scale-105" />
        {sale && <span className="absolute left-2 top-2 rounded bg-deal px-2 py-0.5 text-[11px] font-bold text-primary-foreground">-{Math.round((1 - p.price / p.listPrice) * 100)}%</span>}
      </div>
      <div className="flex flex-1 flex-col gap-1 p-3">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{p.brand}</span>
        <span className="line-clamp-1 text-sm font-semibold">{p.name}</span>
        <Stars rating={p.rating} reviews={p.reviews} />
        <div className="mt-auto flex items-baseline gap-2 pt-1">
          <span className="text-lg font-bold">{money(p.price)}</span>
          {sale && <span className="text-xs text-muted-foreground line-through">{money(p.listPrice)}</span>}
        </div>
        <span className={`text-xs ${p.stock > 0 ? "text-success" : "text-deal"}`}>{p.stock > 0 ? (p.stock < 8 ? `Only ${p.stock} left` : "In stock") : "Out of stock"}</span>
      </div>
    </Link>
  );
}
