import type * as React from "react";
import { createContext, useContext, useRef, useState, type ReactNode } from "react";
import { useLocation } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { browserTask, mutateCart } from "./tasks.functions";
import type { PublicTask, ResolvedLine, TaskLine } from "./task-types";

export type CartItem = ResolvedLine;
type Ctx = {
  items: CartItem[];
  count: number;
  task: PublicTask | undefined;
  pending: boolean;
  error: string | null;
  add: (line: TaskLine) => Promise<void>;
  setQty: (productId: string, size: string, color: string, qty: number) => Promise<void>;
  remove: (productId: string, size: string, color: string) => Promise<void>;
  clear: () => Promise<void>;
  refresh: () => Promise<unknown>;
};
// Keep the provider and consumers on one context across hot reloads.
const g = globalThis as { __agentcartCartCtx?: React.Context<Ctx | null> };
const CartContext =
  g.__agentcartCartCtx ?? (g.__agentcartCartCtx = createContext<Ctx | null>(null));

export function CartProvider({ children }: { children: ReactNode }) {
  const pathname = useLocation({ select: (location) => location.pathname });
  const enabled = /^\/(?:|search|product\/[^/]+|cart|checkout|agent-view)$/i.test(
    pathname.replace(/\/+$/, "") || "/",
  );
  const queryClient = useQueryClient();
  const [saving, setSaving] = useState(false);
  const mutationBusy = useRef(false);
  const query = useQuery({
    queryKey: ["browser-task", pathname],
    queryFn: ({ signal }) => browserTask({ signal }),
    enabled: enabled && !saving,
    retry: false,
  });
  const [mutationError, setMutationError] = useState<string | null>(null);
  const update = async (operation: "add" | "set" | "remove" | "clear", line?: TaskLine) => {
    if (mutationBusy.current) throw new Error("Wait for the current cart change to finish");
    mutationBusy.current = true;
    setSaving(true);
    setMutationError(null);
    try {
      // Cancel stale reads before writing so they cannot overwrite the new server cart.
      await queryClient.cancelQueries({ queryKey: ["browser-task"] });
      const task = await mutateCart({ data: { operation, line } });
      queryClient.setQueriesData({ queryKey: ["browser-task"] }, task);
    } catch (error) {
      setMutationError(error instanceof Error ? error.message : "Could not update cart");
      throw error;
    } finally {
      mutationBusy.current = false;
      setSaving(false);
    }
  };
  const items = enabled ? (query.data?.items ?? []) : [];
  return (
    <CartContext.Provider
      value={{
        items,
        count: items.reduce((count, item) => count + item.qty, 0),
        task: enabled ? query.data : undefined,
        pending: saving || (enabled && query.isLoading),
        error: mutationError ?? (enabled && query.error ? query.error.message : null),
        add: (line) => update("add", line),
        setQty: (productId, size, color, qty) =>
          update(qty <= 0 ? "remove" : "set", { productId, size, color, qty: Math.max(1, qty) }),
        remove: (productId, size, color) => update("remove", { productId, size, color, qty: 1 }),
        clear: () => update("clear"),
        refresh: () => query.refetch(),
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const context = useContext(CartContext);
  if (!context) throw new Error("CartProvider missing");
  return context;
}
