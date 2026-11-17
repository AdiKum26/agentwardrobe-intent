import { stringify } from "yaml";
import {
  CATEGORIES,
  CATEGORY_LABEL,
  PRODUCTS,
  getProduct,
  searchProducts,
  validateSearch,
  money,
  SHIPPING_FREE_OVER,
  type Product,
} from "./catalog";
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
  if (m) {
    format = m[1] === "md" ? "md" : m[1] === "json" ? "json" : "yaml";
    path = path.replace(EXT, "");
    if (path === "/index") path = "/";
  }
  if (!PAGE.test(path === "/" ? "/" : path)) return null;
  if (url.searchParams.get("view") === "html") return null;
  const f = url.searchParams.get("format");
  if (!format && (f === "md" || f === "json" || f === "yaml")) format = f;
  if (!format) {
    const accept = request.headers.get("accept") || "";
    if (/text\/markdown/.test(accept)) format = "md";
    else if (/application\/json/.test(accept) && !/text\/html/.test(accept)) format = "json";
    else if (/(application|text)\/(x-)?yaml/.test(accept)) format = "yaml";
    else if (
      url.searchParams.get("agent") === "1" ||
      isTextAgent(request.headers.get("user-agent"))
    )
      format = "md";
  }
  return format ? { format, path } : null;
}

const productSummary = (p: Product) => ({
  id: p.id,
  name: p.name,
  brand: p.brand,
  category: p.category,
  price: p.price,
  on_sale: p.listPrice > p.price,
  rating: p.rating,
  in_stock: p.stock > 0,
  url: `/product/${p.id}`,
});

/** Build the structured document for a page path. */
export function buildDoc(path: string, url: URL) {
  const actions = {
    search:
      "/search?q={text}&category={men|women|kids|shoes|accessories}&size={size}&color={color}&min={n}&max={n}&sort={relevance|price-asc|price-desc|rating}",
    cart: "/cart",
    checkout: "/checkout",
    note: "Cart is server-owned and scoped to the approved shopping task. To add items, open the product URL in a browser and use 'Add to cart' (data-testid=add-to-cart). Append ?view=html to any URL to get the normal page.",
  };
  if (path === "/") {
    return {
      page: "home",
      title: "AgentCart — clothing marketplace",
      categories: CATEGORIES.map((c) => ({
        id: c,
        label: CATEGORY_LABEL[c],
        url: `/search?category=${c}`,
      })),
      featured: PRODUCTS.filter((_, i) => i % 5 === 0).map(productSummary),
      policies: { free_shipping_over: SHIPPING_FREE_OVER, returns: "30-day free returns" },
      actions,
    };
  }
  if (path === "/search") {
    const s = validateSearch(Object.fromEntries(url.searchParams));
    const results = searchProducts(s);
    return {
      page: "search",
      query: s,
      count: results.length,
      results: results.map(productSummary),
      actions,
    };
  }
  if (path.startsWith("/product/")) {
    const p = getProduct(path.split("/")[2] ?? "");
    if (!p) return { page: "not_found", message: "No product with that id", actions };
    return {
      page: "product",
      product: {
        ...productSummary(p),
        list_price: p.listPrice,
        reviews: p.reviews,
        stock: p.stock,
        sizes: p.sizes,
        colors: p.colors,
        description: p.description,
      },
      how_to_buy: [
        `Open ${p.id ? `/product/${p.id}` : ""} in a browser`,
        "Select a size (data-testid=size-{SIZE}) and a color (data-testid=color-{COLOR})",
        "Click 'Add to cart' (data-testid=add-to-cart)",
        "Go to /cart, then /checkout and click 'Place order' (data-testid=place-order)",
      ],
      actions,
    };
  }
  if (path === "/cart")
    return {
      page: "cart",
      message:
        "Your authorized task cart and totals are included below. Open /cart in the admitted browser to edit it.",
      actions,
    };
  return {
    page: "checkout",
    steps: [
      "Review the server cart and confirmed permission",
      "No payment or shipping data is needed for this demo",
      "Click 'Place order' — deterministic rules and the semantic judge must approve before the server records a receipt",
    ],
    actions,
  };
}

function toMarkdown(doc: ReturnType<typeof buildDoc>): string {
  const d = doc;
  const L: string[] = [];
  const list = (ps: ReturnType<typeof productSummary>[]) =>
    ps.forEach((p) =>
      L.push(
        `- [${p.name}](${p.url}) — ${p.brand} · ${money(p.price)}${p.on_sale ? " (sale)" : ""} · ★${p.rating} · ${p.in_stock ? "in stock" : "out of stock"}`,
      ),
    );
  if (d.page === "home") {
    L.push(`# ${d.title}`, "", "## Categories");
    d.categories!.forEach((c) => L.push(`- [${c.label}](${c.url})`));
    L.push("", "## Featured");
    list(d.featured!);
    L.push("", `Free shipping over $${d.policies!.free_shipping_over}. ${d.policies!.returns}.`);
  } else if (d.page === "search") {
    L.push(
      `# Search results (${d.count})`,
      "",
      "Filters: " +
        (Object.entries(d.query!)
          .filter(([, v]) => v != null)
          .map(([k, v]) => `${k}=${v}`)
          .join(", ") || "none"),
      "",
    );
    list(d.results!);
  } else if (d.page === "product") {
    const p = d.product!;
    L.push(
      `# ${p.name}`,
      "",
      `**Brand:** ${p.brand}  `,
      `**Price:** ${money(p.price)}${p.list_price > p.price ? ` (was ${money(p.list_price)})` : ""}  `,
      `**Rating:** ★${p.rating} (${p.reviews} reviews)  `,
      `**Stock:** ${p.stock}  `,
      `**Sizes:** ${p.sizes.join(", ")}  `,
      `**Colors:** ${p.colors.join(", ")}`,
      "",
      p.description,
      "",
      "## How to buy",
    );
    d.how_to_buy!.forEach((s: string, i: number) => L.push(`${i + 1}. ${s}`));
  } else if (d.page === "checkout") {
    L.push("# Checkout", "");
    d.steps!.forEach((s: string, i: number) => L.push(`${i + 1}. ${s}`));
  } else {
    L.push(`# ${d.page}`, "", d.message ?? "");
  }
  L.push(
    "",
    "## Actions",
    `- Search: \`${d.actions.search}\``,
    `- Cart: ${d.actions.cart}`,
    `- Checkout: ${d.actions.checkout}`,
    "",
    `> ${d.actions.note}`,
    "",
    "Formats: add `.md`, `.json` or `.yaml` to any page URL.",
  );
  return L.join("\n");
}

export function serializeDoc(doc: object, format: Format): string {
  if (format === "json") return JSON.stringify(doc, null, 2);
  if (format === "yaml") return stringify(doc);
  const base = toMarkdown(doc as ReturnType<typeof buildDoc>);
  const { task, cart, totals, review } = doc as {
    task?: unknown;
    cart?: unknown;
    totals?: unknown;
    review?: unknown;
  };
  return (
    base +
    (task
      ? "\n\n## Authorized task\n```json\n" +
        JSON.stringify({ task, cart, totals, review }, null, 2) +
        "\n```"
      : "")
  );
}
export function renderAgentDoc(path: string, url: URL, format: Format): Response {
  const doc = buildDoc(path, url);
  return new Response(serializeDoc(doc, format), {
    status: doc.page === "not_found" ? 404 : 200,
    headers: {
      "cache-control": "no-store",
      "content-type":
        format === "md"
          ? "text/markdown; charset=utf-8"
          : format === "json"
            ? "application/json; charset=utf-8"
            : "application/yaml; charset=utf-8",
      "x-agentcart-format": format,
      vary: "accept, user-agent, cookie",
    },
  });
}
