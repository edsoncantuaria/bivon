import { all, nowIso, one, run, type ChannelType, type ConversationRow, type ItemRow, type StoreRow } from "../db.js";
import { cartSubtotal, formatMoney, type CartLine } from "../../shared/core.js";
import type { Identity } from "./types.js";
import type { Texts } from "./texts.js";

export interface BotState {
  cart: Record<string, number>;
  step: string;
  fulfillment: string;
  address: string;
}
export const emptyState = (): BotState => ({ cart: {}, step: "idle", fulfillment: "pickup", address: "" });

export function loadState(conv: ConversationRow): BotState {
  try {
    const parsed = JSON.parse(conv.state_json) as Partial<BotState>;
    return { ...emptyState(), ...parsed, cart: parsed.cart ?? {} };
  } catch {
    return emptyState();
  }
}
export function saveState(conv: ConversationRow, state: BotState): void {
  run("UPDATE conversations SET state_json = ?, last_at = ? WHERE id = ?", JSON.stringify(state), nowIso(), conv.id);
}
export function logMessage(convId: number, direction: string, sender: string, text: string): void {
  run("INSERT INTO messages (conversation_id, direction, sender, text, created_at) VALUES (?, ?, ?, ?, ?)",
    convId, direction, sender, text, nowIso());
  run("UPDATE conversations SET last_at = ? WHERE id = ?", nowIso(), convId);
}
export const refreshConversation = (id: number): ConversationRow =>
  one<ConversationRow>("SELECT * FROM conversations WHERE id = ?", id) as ConversationRow;

/** Cliente = loja + canal + id externo. Mensagem do cliente abre a janela de 24 h do WhatsApp. */
export function upsertConversation(
  store: StoreRow, channel: ChannelType, who: Identity,
): { conv: ConversationRow; isNew: boolean } {
  const existing = one<ConversationRow>(
    "SELECT * FROM conversations WHERE store_id = ? AND channel = ? AND chat_id = ?", store.id, channel, who.chatId);
  const now = nowIso();
  if (existing) {
    run("UPDATE conversations SET customer_name = ?, username = ?, last_at = ?, last_inbound_at = ? WHERE id = ?",
      who.name || existing.customer_name, who.username || existing.username, now, now, existing.id);
    return { conv: refreshConversation(existing.id), isNew: false };
  }
  const id = run(`INSERT INTO conversations
    (store_id, channel, chat_id, customer_name, username, last_at, last_inbound_at, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)`, store.id, channel, who.chatId, who.name, who.username, now, now, now);
  return { conv: refreshConversation(id), isNew: true };
}

export function cartLines(store: StoreRow, state: BotState): CartLine[] {
  const lines: CartLine[] = [];
  for (const [id, qty] of Object.entries(state.cart)) {
    const item = one<ItemRow>("SELECT * FROM items WHERE id = ? AND store_id = ?", Number(id), store.id);
    if (item && qty > 0) lines.push({ itemId: item.id, name: item.name, priceCents: item.price_cents, qty });
  }
  return lines;
}
export function cartText(store: StoreRow, state: BotState, t: Texts): string {
  const lines = cartLines(store, state);
  if (lines.length === 0) return t.cartEmpty;
  const body = lines.map((l) => `${l.qty}× ${l.name} — ${formatMoney(l.priceCents * l.qty, store.locale)}`).join("\n");
  return `${t.cart}\n${body}\n${t.subtotal}: ${formatMoney(cartSubtotal(lines), store.locale)}`;
}
export const availableItems = (storeId: number, where: string, ...params: (number | string)[]): ItemRow[] =>
  all<ItemRow>(`SELECT * FROM items WHERE store_id = ? AND available = 1 ${where} ORDER BY name`, storeId, ...params);
