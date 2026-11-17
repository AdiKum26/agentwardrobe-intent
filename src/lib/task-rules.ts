import { cartTotals, getProduct } from "./catalog";
import {
  lineSchema,
  type TaskLine,
  type TaskState,
  type ResolvedLine,
  type Policy,
} from "./task-types";

export function resolveCart(lines: TaskLine[]): ResolvedLine[] {
  if (!Array.isArray(lines) || lines.length > 40) throw new Error("Invalid cart");
  const seen = new Set<string>();
  return lines.map((raw) => {
    const line = lineSchema.parse(raw);
    const p = getProduct(line.productId);
    const key = JSON.stringify([line.productId, line.size, line.color]);
    if (seen.has(key)) throw new Error("Duplicate cart variant");
    seen.add(key);
    if (!p || !p.sizes.includes(line.size) || !p.colors.includes(line.color))
      throw new Error("Invalid product, size or color");
    if (
      line.qty > p.stock ||
      lines.filter((i) => i.productId === p.id).reduce((n, i) => n + i.qty, 0) > p.stock
    )
      throw new Error(`${p.name} exceeds available stock`);
    return { ...line, price: p.price, name: p.name, image: p.image };
  });
}
export function requirePermission(
  state: TaskState,
  policy: Policy,
  receipt = false,
  now = Date.now(),
) {
  if (!policy.allowed) throw new Error("Merchant has blocked ChatGPT — demo identity");
  if (state.status !== "approved" && !(receipt && state.status === "completed"))
    throw new Error("Shopper confirmation required");
  if (Date.parse(state.expiresAt) <= now || !Number.isFinite(Date.parse(state.expiresAt)))
    throw new Error("Shopping permission expired; ask the shopper to confirm again");
}
export function cartFindings(state: TaskState): string[] {
  let items: ResolvedLine[];
  try {
    items = resolveCart(state.cart);
  } catch (e) {
    return [e instanceof Error ? e.message : "Invalid cart"];
  }
  const c = state.constraints;
  const findings: string[] = [];
  if (!items.length) findings.push("Cart is empty. Add the requested item.");
  if (items.reduce((n, i) => n + i.qty, 0) !== c.quantity)
    findings.push(`Permission is for exactly ${c.quantity} item(s).`);
  for (const i of items) {
    const p = getProduct(i.productId)!;
    if (p.category !== c.category || p.type.toLowerCase() !== c.type.toLowerCase())
      findings.push(`Choose ${c.type} in ${c.category}.`);
    if (i.size.toLowerCase() !== c.size.toLowerCase()) findings.push(`Choose size ${c.size}.`);
    if (i.color.toLowerCase() !== c.color.toLowerCase()) findings.push(`Choose color ${c.color}.`);
  }
  const total = cartTotals(items).total;
  if (Math.round(total * 100) > Math.round(c.maxTotal * 100))
    findings.push(
      `Total $${total.toFixed(2)} exceeds the $${c.maxTotal.toFixed(2)} limit including tax and shipping. Choose a less expensive item.`,
    );
  return findings;
}
export function canonicalCart(lines: TaskLine[]) {
  return JSON.stringify(
    resolveCart(lines)
      .map(({ productId, size, color, qty, price }) => ({ productId, size, color, qty, price }))
      .sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b))),
  );
}
export function scrub(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(scrub);
  if (value && typeof value === "object")
    return Object.fromEntries(
      Object.entries(value)
        .filter(
          ([k]) =>
            !/capability|cookie|passcode|password|secret|token|card|cvc|browserHash|launchHash|authorization/i.test(
              k,
            ),
        )
        .map(([k, v]) => [k, scrub(v)]),
    );
  if (typeof value !== "string") return value;
  return value
    .replace(/https?:\/\/[^\s"<>]+/g, (raw) => {
      try {
        const url = new URL(raw);
        url.hash = "";
        for (const key of [...url.searchParams.keys()])
          if (
            !["q", "category", "size", "color", "min", "max", "sort", "format", "view"].includes(
              key,
            )
          )
            url.searchParams.delete(key);
        return url.toString();
      } catch {
        return "[redacted URL]";
      }
    })
    .replace(/(?:Bearer\s+)[\w.~-]+/gi, "[redacted]")
    .replace(/\b(?:sk-|sb_secret_)[\w-]+/g, "[redacted]");
}
