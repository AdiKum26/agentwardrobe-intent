import { createFileRoute, Link, notFound, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { Truck, RotateCcw } from "lucide-react";
import { getProduct, money, PRODUCTS } from "@/lib/catalog";
import { useCart } from "@/lib/cart";
import { Stars } from "@/components/store/Stars";
import { ProductCard } from "@/components/store/ProductCard";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/product/$id")({
  loader: ({ params }) => {
    const p = getProduct(params.id);
    if (!p) throw notFound();
    return { p };
  },
  head: ({ loaderData }) => ({
    meta: loaderData
      ? [
          { title: `${loaderData.p.name} by ${loaderData.p.brand} — AgentCart` },
          { name: "description", content: loaderData.p.description },
          { property: "og:title", content: `${loaderData.p.name} — AgentCart` },
          { property: "og:description", content: loaderData.p.description },
        ]
      : [{ title: "Product unavailable — AgentCart" }, { name: "robots", content: "noindex" }],
  }),
  notFoundComponent: () => (
    <div className="p-20 text-center">
      Product not found.{" "}
      <Link to="/" className="underline">
        Back to shop
      </Link>
    </div>
  ),
  component: ProductPage,
});

function ProductPage() {
  const { p } = Route.useLoaderData();
  const { add, pending, error } = useCart();
  const navigate = useNavigate();
  const [size, setSize] = useState("");
  const [color, setColor] = useState<string>(p.colors[0] ?? "");
  const [qty, setQty] = useState(1);
  const sale = p.listPrice > p.price;
  const related = PRODUCTS.filter((x) => x.category === p.category && x.id !== p.id).slice(0, 4);

  const addToCart = async (goCheckout = false) => {
    if (!size) {
      toast.error("Please select a size");
      return;
    }
    try {
      await add({ productId: p.id, size, color, qty });
      toast.success(`Added ${qty} × ${p.name} (${size}, ${color})`);
      if (goCheckout) await navigate({ to: "/checkout" });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not add item");
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-6">
      <nav className="mb-4 text-xs text-muted-foreground">
        <Link to="/" className="hover:underline" data-testid="product-breadcrumb-home">
          Home
        </Link>{" "}
        ›{" "}
        <Link to="/search" search={{ category: p.category }} className="capitalize hover:underline">
          {p.category}
        </Link>{" "}
        › {p.name}
      </nav>
      <div className="grid gap-8 md:grid-cols-[1.1fr_1fr_280px]">
        <img
          src={p.image}
          alt={p.name}
          width={768}
          height={960}
          className="w-full rounded-lg border bg-muted object-cover"
        />
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            {p.brand}
          </p>
          <h1 className="mt-1 text-3xl font-bold" data-testid="product-name">
            {p.name}
          </h1>
          <div className="mt-2">
            <Stars rating={p.rating} reviews={p.reviews} />
          </div>
          <div className="mt-4 flex items-baseline gap-3 border-y py-4">
            {sale && (
              <span className="text-lg font-semibold text-deal">
                -{Math.round((1 - p.price / p.listPrice) * 100)}%
              </span>
            )}
            <span className="text-3xl font-bold" data-testid="product-price">
              {money(p.price)}
            </span>
            {sale && (
              <span className="text-sm text-muted-foreground line-through">
                List {money(p.listPrice)}
              </span>
            )}
          </div>
          <div className="mt-5">
            <p className="mb-2 text-sm font-semibold">
              Color: <span className="font-normal">{color}</span>
            </p>
            <div className="flex flex-wrap gap-2">
              {p.colors.map((c) => (
                <button
                  key={c}
                  data-testid={`color-${c}`}
                  aria-pressed={color === c}
                  onClick={() => setColor(c)}
                  className={`rounded-md border px-3 py-1.5 text-sm ${color === c ? "border-primary ring-2 ring-ring" : "bg-card hover:border-primary"}`}
                >
                  {c}
                </button>
              ))}
            </div>
          </div>
          <div className="mt-5">
            <p className="mb-2 text-sm font-semibold">
              Size: <span className="font-normal">{size || "Select"}</span>
            </p>
            <div className="flex flex-wrap gap-2">
              {p.sizes.map((z) => (
                <button
                  key={z}
                  data-testid={`size-${z}`}
                  aria-pressed={size === z}
                  onClick={() => setSize(z)}
                  className={`min-w-11 rounded-md border px-3 py-1.5 text-sm ${size === z ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:border-primary"}`}
                >
                  {z}
                </button>
              ))}
            </div>
          </div>
          <p className="mt-6 text-sm leading-relaxed text-foreground/80">{p.description}</p>
        </div>
        <aside className="h-fit space-y-3 rounded-lg border bg-card p-4 shadow-card">
          {error && (
            <p role="alert" className="text-sm text-deal">
              {error}
            </p>
          )}
          <p className="text-2xl font-bold">{money(p.price)}</p>
          <p className="flex items-center gap-2 text-xs text-muted-foreground">
            <Truck className="h-4 w-4" />{" "}
            {p.price >= 75 ? "FREE delivery" : "Free delivery on orders over $75"}
          </p>
          <p className="flex items-center gap-2 text-xs text-muted-foreground">
            <RotateCcw className="h-4 w-4" /> 30-day free returns
          </p>
          <p
            className={`text-sm font-semibold ${p.stock > 0 ? "text-success" : "text-deal"}`}
            data-testid="stock"
          >
            {p.stock > 0 ? `In stock (${p.stock})` : "Out of stock"}
          </p>
          <label className="flex items-center gap-2 text-sm">
            Qty
            <select
              data-testid="qty-select"
              value={qty}
              onChange={(e) => setQty(Number(e.target.value))}
              className="rounded-md border bg-background px-2 py-1"
            >
              {Array.from({ length: Math.min(10, Math.max(1, p.stock)) }, (_, i) => i + 1).map(
                (n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ),
              )}
            </select>
          </label>
          <Button
            variant="buy"
            className="w-full rounded-full"
            disabled={p.stock === 0 || pending}
            onClick={() => addToCart()}
            data-testid="add-to-cart"
          >
            Add to cart
          </Button>
          <Button
            className="w-full rounded-full"
            disabled={p.stock === 0 || pending}
            onClick={() => addToCart(true)}
            data-testid="buy-now"
          >
            Buy now
          </Button>
        </aside>
      </div>
      {related.length > 0 && (
        <section className="mt-12">
          <h2 className="mb-4 text-xl font-bold">More in {p.category}</h2>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {related.map((r) => (
              <ProductCard key={r.id} p={r} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
