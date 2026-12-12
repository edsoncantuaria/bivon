export interface Plan { id: string; priceCents: number; storeLimit: number }
export const PLANS: Plan[] = [
  { id: "free", priceCents: 0, storeLimit: 1 },
  { id: "essencial", priceCents: 5900, storeLimit: 3 },
  { id: "loja", priceCents: 11900, storeLimit: 10 },
];
export function planById(id: string): Plan {
  return PLANS.find((p) => p.id === id) ?? (PLANS[0] as Plan);
}

export const ORDER_STATUSES = ["recebido", "preparando", "saiu", "entregue", "cancelado"] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];
const NEXT: Record<OrderStatus, OrderStatus[]> = {
  recebido: ["preparando", "cancelado"],
  preparando: ["saiu", "cancelado"],
  saiu: ["entregue", "cancelado"],
  entregue: [],
  cancelado: [],
};
export function canTransition(from: string, to: string): boolean {
  return (NEXT[from as OrderStatus] ?? []).includes(to as OrderStatus);
}

export interface CartLine { itemId: number; name: string; priceCents: number; qty: number }
export function cartSubtotal(lines: CartLine[]): number {
  return lines.reduce((sum, l) => sum + l.priceCents * l.qty, 0);
}
export function orderTotal(subtotalCents: number, feeCents: number, fulfillment: string): number {
  return subtotalCents + (fulfillment === "delivery" ? feeCents : 0);
}
export function clampInstallments(value: number): number {
  if (!Number.isFinite(value)) return 1;
  return Math.min(12, Math.max(1, Math.round(value)));
}
export function partialAmount(requested: number, remaining: number): number {
  if (!Number.isFinite(requested) || requested <= 0) return remaining;
  return Math.min(remaining, Math.max(100, Math.round(requested)));
}
export function formatMoney(cents: number, locale = "pt-BR"): string {
  return new Intl.NumberFormat(locale, { style: "currency", currency: "BRL" }).format(cents / 100);
}
export function parseMoneyToCents(value: string): number | null {
  if (!/\d/.test(value)) return null;
  const clean = value.replace(/[^\d,.-]/g, "").replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", ".");
  const n = Number(clean);
  if (!Number.isFinite(n) || n < 0) return null;
  return Math.round(n * 100);
}
export function csvEscape(value: string): string {
  return /[";\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}
export function isBotTokenShape(token: string): boolean {
  return /^\d{6,}:[A-Za-z0-9_-]{30,}$/.test(token.trim());
}
export const LOCALES = ["pt-BR", "en", "es"] as const;
export type Locale = (typeof LOCALES)[number];
export function normalizeLocale(value: string): Locale {
  return (LOCALES as readonly string[]).includes(value) ? (value as Locale) : "pt-BR";
}
