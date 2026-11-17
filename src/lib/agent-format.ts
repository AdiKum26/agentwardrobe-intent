import { stringify } from "yaml";
import { CATEGORIES, CATEGORY_LABEL, PRODUCTS, getProduct, searchProducts, validateSearch, money, SHIPPING_FREE_OVER, type Product } from "./catalog";
import { isTextAgent } from "./agent-detect";

export type Format = "md" | "json" | "yaml";
const EXT = /\.(md|json|yaml|yml)$/;
const PAGE = /^\/(?:|search|cart|checkout|product\/[a-z0-9-]+)$/;

/** Decide whether this request should get an agent-friendly document. */
export function resolveAgentRequest(request: Request): { format: Format; path: string } | null {
  if (request.method !== "GET") return null;
  const url = new URL(request.url);
  let path = url.pathname.replace(/\/+$/, "") || "/";
  let format: Format | null = null;
  const m = path.match(EXT);
  if (m) { format = m[1] === "md" ? "md" : m[1] === "json" ? "json" : "yaml"; path = path.replace(EXT, ""); if (path === "/index") path = "/"; }
  if (!PAGE.test(path === "/" ? "/" : path)) return null;
  if (url.searchParams.get("view") === "html") return null;
  const f = url.searchParams.get("format");
  if (!format && (f === "md" || f === "json" || f === "yaml")) format = f;
  if (!format) {
    const accept = request.headers.get("accept") || "";
    if (/text\/markdown/.test(accept)) format = "md";
    else if (/application\/json/.test(accept) && !/text\/html/.test(accept)) format = "json";
    else if (/(application|text)\/(x-)?yaml/.test(accept)) format = "yaml";
    else if (url.searchParams.get("agent") === "1" || isTextAgent(request.headers.get("user-agent"))) format = "md";
  }
  return format ? { format, path } : null;
}

const productSummary = (p: Product) => ({
  id: p.id, name: p.name, brand: p.brand, category: p.category, price: p.price,
  on_sale: p.listPrice > p.price, rating: p.rating, in_stock: p.stock > 0,
  url: `/product/${p.id}`,
});

/** Build the structured document for a page path. */
export function buildDoc(path: string, url: URL) {
  const actions = {
    search: "/search?q={text}&category={men|women|kids|shoes|accessories}&size={size}&color={color}&min={n}&max={n}&sort={relevance|price-asc|price-desc|rating}",
    cart: "/cart", checkout: "/checkout",
    note: "Cart lives in the browser session. To add items, open the product URL in a browser and use 'Add to cart' (data-testid=add-to-cart). Append ?view=html to any URL to get the normal page.",
  };
  if (path === "/") {
    return {
      page: "home", title: "AgentCart — clothing marketplace",
      categories: CATEGORIES.map((c) => ({ id: c, label: CATEGORY_LABEL[c], url: `/search?category=${c}` })),
      featured: PRODUCTS.filter((_, i) => i % 5 === 0).map(productSummary),
      policies: { free_shipping_over: SHIPPING_FREE_OVER, returns: "30-day free returns" },
      actions,
    };
  }
  if (path === "/search") {
    const s = validateSearch(Object.fromEntries(url.searchParams));
    const results = searchProducts(s);
    return { page: "search", query: s, count: results.length, results: results.map(productSummary), actions };
  }
  if (path.startsWith("/product/")) {
    const p = getProduct(path.split("/")[2] ?? "");
    if (!p) return { page: "not_found", message: "No product with that id", actions };
    return {
      page: "product",
      product: { ...productSummary(p), list_price: p.listPrice, reviews: p.reviews, stock: p.stock, sizes: p.sizes, colors: p.colors, description: p.description },
      how_to_buy: [
        `Open ${p.id ? `/product/${p.id}` : ""} in a browser`,
        "Select a size (data-testid=size-{SIZE}) and a color (data-testid=color-{COLOR})",
        "Click 'Add to cart' (data-testid=add-to-cart)",
        "Go to /cart, then /checkout and click 'Place order' (data-testid=place-order)",
      ],
      actions,
    };
  }
  if (path === "/cart") return { page: "cart", message: "Your cart is stored in the browser. Open /cart in a browser to view and edit it.", actions };
  return {
    page: "checkout",
    steps: ["Fill shipping fields: fullName, email, address, city, zip", "Card fields accept any test values (e.g. 4242 4242 4242 4242)", "Click 'Place order' — the order is reviewed before it is confirmed"],
    actions,
  };
}

function toMarkdown(doc: ReturnType<typeof buildDoc>): string {
  const d = doc as any; // eslint-disable-line @typescript-eslint/no-explicit-any
  const L: string[] = [];
  const list = (ps: any[]) => ps.forEach((p) => L.push(`- [${p.name}](${p.url}) — ${p.brand} · ${money(p.price)}${p.on_sale ? " (sale)" : ""} · ★${p.rating} · ${p.in_stock ? "in stock" : "out of stock"}`));
  if (d.page === "home") {
    L.push(`# ${d.title}`, "", "## Categories"); d.categories.forEach((c: any) => L.push(`- [${c.label}](${c.url})`));
    L.push("", "## Featured"); list(d.featured);
    L.push("", `Free shipping over $${d.policies.free_shipping_over}. ${d.policies.returns}.`);
  } else if (d.page === "search") {
    L.push(`# Search results (${d.count})`, "", "Filters: " + (Object.entries(d.query).filter(([, v]) => v != null).map(([k, v]) => `${k}=${v}`).join(", ") || "none"), "");
    list(d.results);
  } else if (d.page === "product") {
    const p = d.product;
    L.push(`# ${p.name}`, "", `**Brand:** ${p.brand}  `, `**Price:** ${money(p.price)}${p.list_price > p.price ? ` (was ${money(p.list_price)})` : ""}  `, `**Rating:** ★${p.rating} (${p.reviews} reviews)  `, `**Stock:** ${p.stock}  `, `**Sizes:** ${p.sizes.join(", ")}  `, `**Colors:** ${p.colors.join(", ")}`, "", p.description, "", "## How to buy");
    d.how_to_buy.forEach((s: string, i: number) => L.push(`${i + 1}. ${s}`));
  } else if (d.page === "checkout") {
    L.push("# Checkout", ""); d.steps.forEach((s: string, i: number) => L.push(`${i + 1}. ${s}`));
  } else {
    L.push(`# ${d.page}`, "", d.message);
  }
  L.push("", "## Actions", `- Search: \`${d.actions.search}\``, `- Cart: ${d.actions.cart}`, `- Checkout: ${d.actions.checkout}`, "", `> ${d.actions.note}`, "", "Formats: add `.md`, `.json` or `.yaml` to any page URL.");
  return L.join("\n");
}

export function renderAgentDoc(path: string, url: URL, format: Format): Response {
  const doc = buildDoc(path, url);
  const status = (doc as { page: string }).page === "not_found" ? 404 : 200;
  const headers = { "cache-control": "no-store", "x-agentcart-format": format, vary: "accept, user-agent" };
  if (format === "json") return new Response(JSON.stringify(doc, null, 2), { status, headers: { ...headers, "content-type": "application/json; charset=utf-8" } });
  if (format === "yaml") return new Response(stringify(doc), { status, headers: { ...headers, "content-type": "application/yaml; charset=utf-8" } });
  return new Response(toMarkdown(doc), { status, headers: { ...headers, "content-type": "text/markdown; charset=utf-8" } });
}

/** Server-side log of an agent document request (best effort). */
export async function logAgentRequest(request: Request, path: string, format: Format) {
  const base = process.env["SUPABASE_URL"], key = process.env["SUPABASE_PUBLISHABLE_KEY"];
  if (!base || !key) return;
  const url = new URL(request.url);
  const sid = url.searchParams.get("session") || request.headers.get("x-agent-session") || `srv_${(request.headers.get("user-agent") || "unknown").replace(/[^\w]/g, "").slice(0, 24)}`;
  const h = { apikey: key, "content-type": "application/json" };
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin.from("agent_sessions").upsert({ id: sid.slice(0, 64), user_agent: (request.headers.get("user-agent") ?? "").slice(0, 400), is_agent: true, last_seen_at: new Date().toISOString() }, { onConflict: "id" });
    await fetch(`${base}/rest/v1/agent_events`, { method: "POST", headers: { ...h, prefer: "return=minimal" }, body: JSON.stringify({ session_id: sid.slice(0, 64), type: "agent_doc_view", path: url.pathname + url.search, payload: { format, page: path } }) });
  } catch (e) { console.warn("agent log failed", e); }
}
