import { Link, useNavigate } from "@tanstack/react-router";
import { Search, ShoppingCart, Activity } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { CATEGORIES, CATEGORY_LABEL } from "@/lib/catalog";
import { useCart } from "@/lib/cart";
import { track } from "@/lib/tracker";

export function SiteHeader() {
  const { count } = useCart();
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const submit = (e: FormEvent) => {
    e.preventDefault();
    track("search", { q });
    navigate({ to: "/search", search: { q: q || undefined } });
  };
  return (
    <header className="sticky top-0 z-30 bg-header text-header-foreground">
      <div className="mx-auto flex max-w-7xl items-center gap-4 px-4 py-3">
        <Link to="/" className="font-display text-xl font-bold tracking-tight" data-testid="logo">
          agent<span className="text-accent">cart</span>
        </Link>
        <form
          onSubmit={submit}
          role="search"
          className="flex flex-1 overflow-hidden rounded-md bg-card"
        >
          <input
            aria-label="Search products"
            data-testid="search-input"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search tees, denim, sneakers…"
            className="flex-1 bg-transparent px-4 py-2 text-sm text-foreground outline-none"
          />
          <button
            type="submit"
            aria-label="Search"
            data-testid="search-submit"
            className="bg-accent px-4 text-accent-foreground hover:bg-accent/85"
          >
            <Search className="h-4 w-4" />
          </button>
        </form>
        <Link
          to="/agent-sessions"
          className="hidden items-center gap-1 text-xs text-header-foreground/80 hover:text-header-foreground md:flex"
          data-testid="nav-sessions"
        >
          <Activity className="h-4 w-4" /> Sessions
        </Link>
        <Link
          to="/cart"
          aria-label={`Cart, ${count} items`}
          data-testid="nav-cart"
          className="relative flex items-center gap-1 text-sm font-semibold"
        >
          <ShoppingCart className="h-6 w-6" />
          <span
            className="absolute -right-2 -top-2 grid h-5 min-w-5 place-items-center rounded-full bg-accent px-1 text-[11px] font-bold text-accent-foreground"
            data-testid="cart-count"
          >
            {count}
          </span>
        </Link>
      </div>
      <nav className="bg-header-muted">
        <div className="mx-auto flex max-w-7xl gap-5 overflow-x-auto whitespace-nowrap px-4 py-2 text-sm">
          <Link to="/" data-testid="view-store" className="opacity-90 hover:opacity-100">
            Store
          </Link>
          <Link to="/agent-view" data-testid="view-agent" className="text-accent">
            Agent View
          </Link>
          <Link
            to="/search"
            search={{}}
            data-testid="nav-all"
            className="opacity-90 hover:opacity-100"
          >
            All
          </Link>
          {CATEGORIES.map((c) => (
            <Link
              key={c}
              to="/search"
              search={{ category: c }}
              data-testid={`nav-${c}`}
              className="opacity-90 hover:opacity-100"
            >
              {CATEGORY_LABEL[c]}
            </Link>
          ))}
          <Link
            to="/search"
            search={{ sort: "rating" }}
            data-testid="nav-top-rated"
            className="text-accent"
          >
            Top rated
          </Link>
        </div>
      </nav>
    </header>
  );
}

export function SiteFooter() {
  const [sid, setSid] = useState("");
  useEffect(() => {
    setSid(localStorage.getItem("agentcart_session") || "");
  }, []);
  return (
    <footer className="mt-16 border-t bg-secondary">
      <div className="mx-auto flex max-w-7xl flex-wrap justify-between gap-4 px-4 py-8 text-xs text-muted-foreground">
        <span>
          © 2026 AgentCart · Demo store, no real payments · Free shipping over $75 · 30-day returns
        </span>
        <span>
          Agents:{" "}
          <a href="/llms.txt" data-testid="agent-guide" className="underline">
            llms.txt
          </a>{" "}
          · add .md/.json/.yaml to any URL
          {sid && (
            <>
              {" "}
              · session <code data-testid="session-id">{sid}</code>
            </>
          )}
        </span>
      </div>
    </footer>
  );
}
