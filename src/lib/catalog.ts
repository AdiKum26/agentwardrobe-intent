import tee from "@/assets/p-tee.jpg";
import hoodie from "@/assets/p-hoodie.jpg";
import jeans from "@/assets/p-jeans.jpg";
import dress from "@/assets/p-dress.jpg";
import jacket from "@/assets/p-jacket.jpg";
import sneakers from "@/assets/p-sneakers.jpg";
import bag from "@/assets/p-bag.jpg";
import kids from "@/assets/p-kids.jpg";

export const CATEGORIES = ["men", "women", "kids", "shoes", "accessories"] as const;
export type Category = (typeof CATEGORIES)[number];
export const CATEGORY_LABEL: Record<Category, string> = {
  men: "Men", women: "Women", kids: "Kids", shoes: "Shoes", accessories: "Accessories",
};

export type Product = {
  id: string; name: string; brand: string; category: Category; type: string;
  price: number; listPrice: number; rating: number; reviews: number;
  colors: string[]; sizes: string[]; stock: number; image: string; description: string;
};

const BASES = [
  { type: "T-Shirt", category: "men", image: tee, price: 24, sizes: ["XS","S","M","L","XL","XXL"], colors: ["Cream","Black","Heather Grey","Navy"], desc: "Heavyweight 240gsm organic cotton tee with a relaxed fit and ribbed crew neck." },
  { type: "Hoodie", category: "men", image: hoodie, price: 58, sizes: ["S","M","L","XL","XXL"], colors: ["Navy","Charcoal","Forest","Oat"], desc: "Brushed-back fleece hoodie with a kangaroo pocket and double-lined hood." },
  { type: "Jeans", category: "women", image: jeans, price: 79, sizes: ["24","26","28","30","32","34"], colors: ["Indigo","Washed Blue","Black"], desc: "Straight-leg denim in rigid 13oz cotton that softens with every wear." },
  { type: "Midi Dress", category: "women", image: dress, price: 96, sizes: ["XS","S","M","L","XL"], colors: ["Terracotta","Sage","Black","Ivory"], desc: "Breathable European linen midi with a gathered waist and side pockets." },
  { type: "Overcoat", category: "women", image: jacket, price: 229, sizes: ["XS","S","M","L","XL"], colors: ["Camel","Charcoal","Navy"], desc: "Wool-blend tailored overcoat with notch lapels and full lining." },
  { type: "Sneakers", category: "shoes", image: sneakers, price: 110, sizes: ["6","7","8","9","10","11","12"], colors: ["White","Black","Bone"], desc: "Minimal full-grain leather low-tops on a cushioned rubber cupsole." },
  { type: "Tote Bag", category: "accessories", image: bag, price: 145, sizes: ["One Size"], colors: ["Black","Cognac","Olive"], desc: "Pebbled leather everyday tote that fits a 15\" laptop." },
  { type: "Knit Sweater", category: "kids", image: kids, price: 34, sizes: ["2T","3T","4T","5","6","7"], colors: ["Mustard","Rose","Sky","Cream"], desc: "Soft cotton-merino knit with shoulder buttons for easy dressing." },
] as const;

const BRANDS = ["Northloom", "Kestrel & Co", "Halden", "Marrow", "Oaklet"];
const STYLES = ["Essential", "Classic", "Relaxed", "Studio", "Weekend"];

function rand(seed: number) { const x = Math.sin(seed * 9301 + 49297) * 233280; return x - Math.floor(x); }

export const PRODUCTS: Product[] = BASES.flatMap((b, bi) =>
  STYLES.map((style, si) => {
    const seed = bi * 10 + si + 1;
    const price = Math.round(b.price * (0.85 + rand(seed) * 0.4)) - 0.01;
    const onSale = rand(seed + 3) > 0.6;
    return {
      id: `${b.type.toLowerCase().replace(/[^a-z]+/g, "-")}-${style.toLowerCase()}`,
      name: `${style} ${b.type}`,
      brand: BRANDS[(bi + si) % BRANDS.length]!,
      category: b.category as Category,
      type: b.type,
      price,
      listPrice: onSale ? Math.round(price * 1.3) - 0.01 : price,
      rating: Math.round((3.6 + rand(seed + 7) * 1.4) * 10) / 10,
      reviews: Math.floor(40 + rand(seed + 11) * 2400),
      colors: [...b.colors],
      sizes: [...b.sizes],
      stock: Math.floor(rand(seed + 13) * 40),
      image: b.image,
      description: b.desc,
    };
  }),
);

export function getProduct(id: string) { return PRODUCTS.find((p) => p.id === id); }

export type SearchParams = {
  q?: string | undefined; category?: Category | undefined; size?: string | undefined; color?: string | undefined;
  min?: number | undefined; max?: number | undefined; sort?: "relevance" | "price-asc" | "price-desc" | "rating" | undefined;
};

export function searchProducts(s: SearchParams): Product[] {
  const q = s.q?.trim().toLowerCase();
  let out = PRODUCTS.filter((p) =>
    (!q || `${p.name} ${p.brand} ${p.type} ${p.category} ${p.colors.join(" ")}`.toLowerCase().includes(q)) &&
    (!s.category || p.category === s.category) &&
    (!s.size || p.sizes.includes(s.size)) &&
    (!s.color || p.colors.some((c) => c.toLowerCase() === s.color!.toLowerCase())) &&
    (s.min == null || p.price >= s.min) && (s.max == null || p.price <= s.max),
  );
  if (s.sort === "price-asc") out = [...out].sort((a, b) => a.price - b.price);
  if (s.sort === "price-desc") out = [...out].sort((a, b) => b.price - a.price);
  if (s.sort === "rating") out = [...out].sort((a, b) => b.rating - a.rating);
  return out;
}

export function validateSearch(input: Record<string, unknown>): SearchParams {
  const raw = input as { q?: unknown; category?: unknown; size?: unknown; color?: unknown; min?: unknown; max?: unknown; sort?: unknown };
  const num = (v: unknown) => (v === undefined || v === "" || isNaN(Number(v)) ? undefined : Number(v));
  const str = (v: unknown) => (typeof v === "string" && v ? v : typeof v === "number" ? String(v) : undefined);
  const cat = str(raw.category);
  const sort = str(raw.sort);
  return {
    q: str(raw.q), size: str(raw.size), color: str(raw.color), min: num(raw.min), max: num(raw.max),
    category: CATEGORIES.includes(cat as Category) ? (cat as Category) : undefined,
    sort: ["relevance", "price-asc", "price-desc", "rating"].includes(sort ?? "") ? (sort as SearchParams["sort"]) : undefined,
  };
}

export const SHIPPING_FREE_OVER = 75;
export const SHIPPING_FLAT = 6.99;
export const TAX_RATE = 0.08;
export function cartTotals(items: { price: number; qty: number }[]) {
  const subtotal = Math.round(items.reduce((s, i) => s + i.price * i.qty, 0) * 100) / 100;
  const shipping = subtotal === 0 || subtotal >= SHIPPING_FREE_OVER ? 0 : SHIPPING_FLAT;
  const tax = Math.round(subtotal * TAX_RATE * 100) / 100;
  return { subtotal, shipping, tax, total: Math.round((subtotal + shipping + tax) * 100) / 100 };
}
export const money = (n: number) => `$${n.toFixed(2)}`;
