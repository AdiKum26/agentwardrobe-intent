import type { ReactNode } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { CATEGORIES, CATEGORY_LABEL, PRODUCTS, searchProducts, validateSearch, type SearchParams } from "@/lib/catalog";
import { useIsMobile } from "@/hooks/use-mobile";
import { ProductCard } from "@/components/store/ProductCard";
import { track } from "@/lib/tracker";

export const Route = createFileRoute("/search")({
  validateSearch: (raw: Record<string, unknown>): SearchParams => validateSearch(raw),
  head: () => ({
    meta: [
      { title: "Search clothing — AgentCart" },
      { name: "description", content: "Search and filter clothing by category, size, color and price." },
      { property: "og:title", content: "Search clothing — AgentCart" },
      { property: "og:description", content: "Search and filter clothing by category, size, color and price." },
    ],
  }),
  component: SearchPage,
});

const ALL_SIZES = Array.from(new Set(PRODUCTS.flatMap((p) => p.sizes)));
const ALL_COLORS = Array.from(new Set(PRODUCTS.flatMap((p) => p.colors))).sort();
const PRICES: { label: string; min?: number; max?: number }[] = [
  { label: "Under $50", max: 50 }, { label: "$50 – $100", min: 50, max: 100 }, { label: "$100 – $200", min: 100, max: 200 }, { label: "$200+", min: 200 },
];

function SearchPage() {
  const s = Route.useSearch();
  const navigate = useNavigate({ from: "/search" });
  const results = searchProducts(s);
  const set = (patch: Partial<SearchParams>) => {
    track("filter_change", patch as Record<string, unknown>);
    navigate({ search: (prev) => ({ ...prev, ...patch }) });
  };
  const isDesktop = !useIsMobile();
  const sizes = s.category ? Array.from(new Set(PRODUCTS.filter((p) => p.category === s.category).flatMap((p) => p.sizes))) : ALL_SIZES;

  return (
    <div className="mx-auto grid max-w-7xl gap-6 px-4 py-6 md:grid-cols-[220px_1fr]">
      <details className="group md:open:block" open={isDesktop} aria-label="Filters"><summary className="mb-3 cursor-pointer rounded-md border bg-card px-3 py-2 text-sm font-semibold md:hidden">Filters</summary><aside className="space-y-6 text-sm">
        <Facet title="Category">
          <FacetBtn active={!s.category} onClick={() => set({ category: undefined, size: undefined })} testid="filter-category-all">All</FacetBtn>
          {CATEGORIES.map((c) => <FacetBtn key={c} active={s.category === c} onClick={() => set({ category: c, size: undefined })} testid={`filter-category-${c}`}>{CATEGORY_LABEL[c]}</FacetBtn>)}
        </Facet>
        <Facet title="Price">
          {PRICES.map((p) => <FacetBtn key={p.label} active={s.min === p.min && s.max === p.max} onClick={() => set({ min: p.min, max: p.max })} testid={`filter-price-${p.min ?? 0}-${p.max ?? "up"}`}>{p.label}</FacetBtn>)}
        </Facet>
        <Facet title="Size">
          <div className="flex flex-wrap gap-1.5">
            {sizes.map((z) => (
              <button key={z} data-testid={`filter-size-${z}`} onClick={() => set({ size: s.size === z ? undefined : z })}
                className={`min-w-9 rounded border px-2 py-1 text-xs ${s.size === z ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:border-primary"}`}>{z}</button>
            ))}
          </div>
        </Facet>
        <Facet title="Color">
          {ALL_COLORS.map((c) => <FacetBtn key={c} active={s.color === c} onClick={() => set({ color: s.color === c ? undefined : c })} testid={`filter-color-${c}`}>{c}</FacetBtn>)}
        </Facet>
        <Link to="/search" search={{}} className="text-xs font-semibold text-primary underline" data-testid="filter-clear">Clear all filters</Link>
      </aside></details>

      <section>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b pb-3">
          <p className="text-sm" data-testid="result-count">
            <strong>{results.length}</strong> results{s.q && <> for <strong>"{s.q}"</strong></>}{s.category && <> in {CATEGORY_LABEL[s.category]}</>}
          </p>
          <label className="flex items-center gap-2 text-sm">Sort by
            <select data-testid="sort-select" value={s.sort ?? "relevance"} onChange={(e) => set({ sort: e.target.value as SearchParams["sort"] })} className="rounded-md border bg-card px-2 py-1">
              <option value="relevance">Featured</option><option value="price-asc">Price: low to high</option>
              <option value="price-desc">Price: high to low</option><option value="rating">Avg. rating</option>
            </select>
          </label>
        </div>
        {results.length === 0 ? (
          <p className="py-20 text-center text-muted-foreground">No products match. Try clearing a filter.</p>
        ) : (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">{results.map((p) => <ProductCard key={p.id} p={p} />)}</div>
        )}
      </section>
    </div>
  );
}

function Facet({ title, children }: { title: string; children: ReactNode }) {
  return <div><h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">{title}</h3><div className="flex flex-col items-start gap-1">{children}</div></div>;
}
function FacetBtn({ active, onClick, children, testid }: { active: boolean; onClick: () => void; children: ReactNode; testid: string }) {
  return <button onClick={onClick} data-testid={testid} aria-pressed={active} className={`text-left hover:text-primary ${active ? "font-bold text-primary" : "text-foreground/80"}`}>{children}</button>;
}
