import type * as React from "react";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { getProduct } from "./catalog";
import { track } from "./tracker";

export type CartItem = { productId: string; size: string; color: string; qty: number; price: number; name: string; image: string };
type Ctx = {
  items: CartItem[]; count: number;
  add: (i: Omit<CartItem, "price" | "name" | "image">) => void;
  setQty: (productId: string, size: string, color: string, qty: number) => void;
  remove: (productId: string, size: string, color: string) => void;
  clear: () => void;
};
// Keep one context instance across hot reloads so the provider and consumers always match.
const g = globalThis as { __agentcartCartCtx?: React.Context<Ctx | null> };
const CartContext = g.__agentcartCartCtx ?? (g.__agentcartCartCtx = createContext<Ctx | null>(null));
const KEY = "agentcart_cart";
const same = (a: CartItem, id: string, s: string, c: string) => a.productId === id && a.size === s && a.color === c;

export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => { try { setItems(JSON.parse(localStorage.getItem(KEY) || "[]")); } catch { /* empty */ } setLoaded(true); }, []);
  useEffect(() => { if (loaded) localStorage.setItem(KEY, JSON.stringify(items)); }, [items, loaded]);

  const add: Ctx["add"] = ({ productId, size, color, qty }) => {
    const p = getProduct(productId);
    if (!p) throw new Error("Unknown product");
    if (!p.sizes.includes(size)) throw new Error("Invalid size");
    if (!p.colors.includes(color)) throw new Error("Invalid color");
    setItems((prev) => {
      const ex = prev.find((i) => same(i, productId, size, color));
      if (ex) return prev.map((i) => (same(i, productId, size, color) ? { ...i, qty: i.qty + qty } : i));
      return [...prev, { productId, size, color, qty, price: p.price, name: p.name, image: p.image }];
    });
    track("cart_add", { productId, size, color, qty, price: p.price });
  };
  const setQty: Ctx["setQty"] = (productId, size, color, qty) => {
    if (qty <= 0) return remove(productId, size, color);
    setItems((prev) => prev.map((i) => (same(i, productId, size, color) ? { ...i, qty } : i)));
    track("cart_update", { productId, size, color, qty });
  };
  const remove: Ctx["remove"] = (productId, size, color) => {
    setItems((prev) => prev.filter((i) => !same(i, productId, size, color)));
    track("cart_remove", { productId, size, color });
  };
  const clear = () => setItems([]);
  return <CartContext.Provider value={{ items, count: items.reduce((s, i) => s + i.qty, 0), add, setQty, remove, clear }}>{children}</CartContext.Provider>;
}
export function useCart() { const c = useContext(CartContext); if (!c) throw new Error("CartProvider missing"); return c; }
