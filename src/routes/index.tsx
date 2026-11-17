import { createFileRoute, Link } from "@tanstack/react-router";
import { Truck, RotateCcw, ShieldCheck } from "lucide-react";
import { CATEGORIES, CATEGORY_LABEL, PRODUCTS } from "@/lib/catalog";
import { ProductCard } from "@/components/store/ProductCard";
import { Button } from "@/components/ui/button";
import coat from "@/assets/p-jacket.jpg";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "AgentCart — Shop clothing, shoes & accessories" },
      { name: "description", content: "Everyday clothing marketplace: tees, denim, dresses, coats, sneakers and bags. Free shipping over $75." },
      { property: "og:title", content: "AgentCart — Shop clothing, shoes & accessories" },
      { property: "og:description", content: "Everyday clothing marketplace with free shipping over $75." },
    ],
  }),
  component: Home,
});

const catImage = (c: string) => PRODUCTS.find((p) => p.category === c)!.image;

function Home() {
  const deals = PRODUCTS.filter((p) => p.listPrice > p.price).slice(0, 5);
  const best = [...PRODUCTS].sort((a, b) => b.reviews - a.reviews).slice(0, 10);
  return (
    <div>
      <section className="bg-hero text-primary-foreground">
        <div className="mx-auto grid max-w-7xl items-center gap-8 px-4 py-12 md:grid-cols-2">
          <div>
            <p className="text-sm font-semibold uppercase tracking-widest text-accent">Winter edit · up to 30% off</p>
            <h1 className="mt-3 text-4xl font-bold leading-tight md:text-5xl">Layers that work as hard as you do.</h1>
            <p className="mt-4 max-w-md text-primary-foreground/80">Coats, knits and denim from 5 independent labels. Free shipping over $75.</p>
            <div className="mt-6 flex gap-3">
              <Button variant="buy" size="lg" asChild><Link to="/search" search={{ category: "women" }} data-testid="hero-shop">Shop the edit</Link></Button>
              <Button variant="outline" size="lg" className="bg-transparent text-primary-foreground hover:bg-primary-foreground/10" asChild><Link to="/search" search={{ sort: "rating" }}>Top rated</Link></Button>
            </div>
          </div>
          <img src={coat} alt="Camel wool overcoat" width={768} height={960} className="mx-auto hidden max-h-80 rounded-lg object-cover shadow-card md:block" />
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-4">
        <section className="-mt-6 grid grid-cols-2 gap-3 sm:grid-cols-5">
          {CATEGORIES.map((c) => (
            <Link key={c} to="/search" search={{ category: c }} data-testid={`category-${c}`} className="group overflow-hidden rounded-lg border bg-card shadow-card">
              <img src={catImage(c)} alt="" loading="lazy" width={768} height={960} className="aspect-square w-full object-cover transition group-hover:scale-105" />
              <div className="p-3 text-sm font-semibold">{CATEGORY_LABEL[c]}</div>
            </Link>
          ))}
        </section>

        <section className="mt-6 grid gap-3 rounded-lg border bg-card p-4 text-sm sm:grid-cols-3">
          <div className="flex items-center gap-2"><Truck className="h-5 w-5 text-accent" /> Free shipping over $75</div>
          <div className="flex items-center gap-2"><RotateCcw className="h-5 w-5 text-accent" /> 30-day free returns</div>
          <div className="flex items-center gap-2"><ShieldCheck className="h-5 w-5 text-accent" /> Every order reviewed before it ships</div>
        </section>

        <Row title="Today's deals" items={deals} link={{ sort: "price-asc" }} />
        <Row title="Best sellers" items={best} />
      </div>
    </div>
  );
}

function Row({ title, items, link }: { title: string; items: typeof PRODUCTS; link?: { sort: "price-asc" } }) {
  return (
    <section className="mt-10">
      <div className="mb-4 flex items-baseline justify-between">
        <h2 className="text-2xl font-bold">{title}</h2>
        <Link to="/search" search={link ?? {}} className="text-sm font-semibold text-primary hover:underline">See all</Link>
      </div>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
        {items.map((p) => <ProductCard key={p.id} p={p} />)}
      </div>
    </section>
  );
}
