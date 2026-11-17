import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { getProduct, money, searchProducts, type Product } from "@/lib/catalog";
import { useCart } from "@/lib/cart";
import { agentPage } from "@/lib/tasks.functions";
import { track } from "@/lib/tracker";

export const Route = createFileRoute("/agent-view")({
  head: () => ({
    meta: [
      { title: "Agent View — AgentCart" },
      {
        name: "description",
        content: "A lightweight shopping view with shared Markdown, JSON, and YAML documents.",
      },
    ],
  }),
  component: AgentView,
});

function AgentView() {
  const [query, setQuery] = useState("sneakers");
  const [draft, setDraft] = useState("sneakers");
  const [selected, setSelected] = useState<string | null>(null);
  const [page, setPage] = useState<"catalog" | "cart">("catalog");
  const [format, setFormat] = useState<"md" | "json" | "yaml">("yaml");
  const cart = useCart();
  const product = selected ? getProduct(selected) : undefined;
  const path = page === "cart" ? "/cart" : product ? `/product/${product.id}` : "/search";
  const doc = useQuery({
    queryKey: ["agent-page", path, query, format, cart.task?.revision],
    queryFn: () => agentPage({ data: { path, format, query: { q: query } } }),
    retry: false,
  });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    setQuery(draft);
    setSelected(null);
    setPage("catalog");
    track("search", { q: draft, view: "agent" });
  };
  return (
    <div className="mx-auto max-w-7xl space-y-5 px-4 py-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Agent View</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Shared catalog, authorized task, and server cart.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" data-testid="agent-open-cart" onClick={() => setPage("cart")}>
            Cart ({cart.count})
          </Button>
          <Button variant="buy" asChild>
            <Link to="/checkout" data-testid="agent-checkout">
              Checkout
            </Link>
          </Button>
        </div>
      </div>
      {cart.task && (
        <p className="rounded-lg border bg-secondary p-3 text-sm" data-testid="agent-task-scope">
          {cart.task.identity} · {cart.task.constraints.quantity} × {cart.task.constraints.color}{" "}
          {cart.task.constraints.type}, size {cart.task.constraints.size} · maximum{" "}
          {money(cart.task.constraints.maxTotal)} including tax and shipping
        </p>
      )}
      {cart.error && (
        <p role="alert" className="text-sm text-deal">
          {cart.error}
        </p>
      )}
      <div className="grid gap-5 lg:grid-cols-2">
        <section className="space-y-4 rounded-lg border bg-card p-4">
          <form onSubmit={submit} className="flex gap-2" role="search">
            <input
              aria-label="Search catalog"
              data-testid="agent-search-input"
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              className="min-w-0 flex-1 rounded-md border bg-background px-3 py-2 text-sm"
            />
            <Button type="submit" data-testid="agent-search-submit">
              Search
            </Button>
          </form>
          {page === "cart" ? (
            <>
              <h2 className="text-lg font-bold">Server cart</h2>
              {!cart.items.length && <p className="text-sm">Your cart is empty.</p>}
              <ul className="divide-y">
                {cart.items.map((item) => {
                  const key = `${item.productId}-${item.size}-${item.color}`;
                  return (
                    <li className="space-y-2 py-3 text-sm" key={key}>
                      <p>
                        {item.name} · {item.size} · {item.color} · {money(item.price)}
                      </p>
                      <div className="flex items-center gap-3">
                        <label>
                          Quantity{" "}
                          <select
                            aria-label={`Quantity for ${item.name}`}
                            value={item.qty}
                            disabled={cart.pending}
                            data-testid={`agent-cart-qty-${key}`}
                            onChange={(event) => {
                              void cart
                                .setQty(
                                  item.productId,
                                  item.size,
                                  item.color,
                                  Number(event.target.value),
                                )
                                .catch(() => {});
                            }}
                            className="rounded border bg-background p-1"
                          >
                            {Array.from({ length: 10 }, (_, i) => i + 1).map((qty) => (
                              <option key={qty}>{qty}</option>
                            ))}
                          </select>
                        </label>
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={cart.pending}
                          data-testid={`agent-cart-remove-${key}`}
                          onClick={() => {
                            void cart.remove(item.productId, item.size, item.color).catch(() => {});
                          }}
                        >
                          Remove
                        </Button>
                      </div>
                    </li>
                  );
                })}
              </ul>
              {cart.task && (
                <p className="border-t pt-3 font-semibold">
                  Total including tax and shipping: {money(cart.task.totals.total)}
                </p>
              )}
              <Button
                variant="outline"
                data-testid="agent-back-catalog"
                onClick={() => setPage("catalog")}
              >
                Back to catalog
              </Button>
            </>
          ) : product ? (
            <>
              <Button
                variant="outline"
                size="sm"
                data-testid="agent-back-results"
                onClick={() => setSelected(null)}
              >
                Back to results
              </Button>
              <AgentProduct key={product.id} product={product} />
            </>
          ) : (
            <>
              <h2 className="text-lg font-bold">Catalog results</h2>
              <ul className="divide-y">
                {searchProducts({ q: query }).map((item) => (
                  <li key={item.id} className="py-3">
                    <button
                      className="text-left font-semibold underline"
                      data-testid={`agent-product-${item.id}`}
                      onClick={() => setSelected(item.id)}
                    >
                      {item.name}
                    </button>
                    <p className="mt-1 text-sm">
                      {money(item.price)} · {item.stock} in stock · sizes {item.sizes.join(", ")} ·{" "}
                      {item.colors.join(", ")}
                    </p>
                  </li>
                ))}
              </ul>
              {!searchProducts({ q: query }).length && (
                <p className="text-sm">No matching products.</p>
              )}
            </>
          )}
        </section>
        <section className="min-w-0 rounded-lg border bg-card p-4">
          <h2 className="mb-3 text-lg font-bold">Structured page document</h2>
          <div className="mb-3 flex gap-2" role="group" aria-label="Document format">
            {(["yaml", "md", "json"] as const).map((value) => (
              <Button
                key={value}
                size="sm"
                variant={format === value ? "default" : "outline"}
                aria-pressed={format === value}
                data-testid={`agent-format-${value}`}
                onClick={() => setFormat(value)}
              >
                {value === "md" ? "Markdown" : value.toUpperCase()}
              </Button>
            ))}
          </div>
          {doc.isLoading ? (
            <p role="status">Loading document…</p>
          ) : doc.error ? (
            <p role="alert" className="text-sm text-deal">
              {doc.error.message}
            </p>
          ) : (
            <pre
              data-testid="agent-document"
              className="max-h-[65vh] overflow-auto whitespace-pre-wrap break-words rounded-md bg-secondary p-3 text-xs leading-relaxed"
            >
              {doc.data}
            </pre>
          )}
        </section>
      </div>
    </div>
  );
}

function AgentProduct({ product }: { product: Product }) {
  const { add, pending } = useCart();
  const [size, setSize] = useState("");
  const [color, setColor] = useState(product.colors[0] ?? "");
  const [qty, setQty] = useState(1);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    try {
      await add({ productId: product.id, size, color, qty });
      toast.success(`Added ${qty} × ${product.name}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not add item");
    }
  };
  return (
    <form className="space-y-4" onSubmit={submit}>
      <div>
        <h2 className="text-xl font-bold" data-testid="agent-product-name">
          {product.name}
        </h2>
        <p className="mt-2">
          {money(product.price)} · {product.stock} in stock
        </p>
        <p className="mt-2 text-sm text-muted-foreground">{product.description}</p>
      </div>
      <label className="block text-sm">
        Size
        <select
          required
          value={size}
          onChange={(event) => setSize(event.target.value)}
          data-testid="agent-size"
          className="ml-2 rounded border bg-background p-2"
        >
          <option value="">Select size</option>
          {product.sizes.map((value) => (
            <option key={value}>{value}</option>
          ))}
        </select>
      </label>
      <label className="block text-sm">
        Color
        <select
          required
          value={color}
          onChange={(event) => setColor(event.target.value)}
          data-testid="agent-color"
          className="ml-2 rounded border bg-background p-2"
        >
          {product.colors.map((value) => (
            <option key={value}>{value}</option>
          ))}
        </select>
      </label>
      <label className="block text-sm">
        Quantity
        <input
          required
          type="number"
          min={1}
          max={Math.min(10, product.stock)}
          value={qty}
          onChange={(event) => setQty(Number(event.target.value))}
          data-testid="agent-qty"
          className="ml-2 w-20 rounded border bg-background p-2"
        />
      </label>
      <Button
        type="submit"
        variant="buy"
        disabled={pending || product.stock === 0}
        data-testid="agent-add-to-cart"
      >
        {pending ? "Saving…" : "Add to cart"}
      </Button>
    </form>
  );
}
