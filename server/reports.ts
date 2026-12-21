import type { Hono } from "hono";
import {
  all, one,
  type ChannelRow, type ConversationRow, type FaqRow, type ItemRow, type OrderItemRow, type OrderRow, type StoreRow,
} from "./db.js";
import { err, requireUser } from "./http.js";
import { ownStore } from "./stores.js";
import { ORDER_STATUSES } from "../shared/core.js";
import { channelStats } from "./channels/reports.js";

/** Contadores da barra superior e do passo a passo de uma loja nova. */
export function storeCounters(store: StoreRow) {
  const count = (sql: string): number => one<{ n: number }>(sql, store.id)?.n ?? 0;
  return {
    unread: count("SELECT COALESCE(SUM(unread), 0) AS n FROM conversations WHERE store_id = ?"),
    humanWaiting: count("SELECT COUNT(*) AS n FROM conversations WHERE store_id = ? AND mode = 'human'"),
    newOrders: count("SELECT COUNT(*) AS n FROM orders WHERE store_id = ? AND status = 'recebido'"),
    items: count("SELECT COUNT(*) AS n FROM items WHERE store_id = ?"),
    faqs: count("SELECT COUNT(*) AS n FROM faqs WHERE store_id = ?"),
    conversations: count("SELECT COUNT(*) AS n FROM conversations WHERE store_id = ?"),
    orders: count("SELECT COUNT(*) AS n FROM orders WHERE store_id = ?"),
  };
}

/** Resumo por status, receita entregue e itens mais pedidos (cancelados fora). */
export function storeReport(store: StoreRow) {
  const byStatus = Object.fromEntries(ORDER_STATUSES.map((s) => [s, 0])) as Record<string, number>;
  for (const row of all<{ status: string; n: number }>(
    "SELECT status, COUNT(*) AS n FROM orders WHERE store_id = ? GROUP BY status", store.id)) {
    byStatus[row.status] = row.n;
  }
  const sums = one<{ delivered: number; paid: number; open: number }>(
    `SELECT COALESCE(SUM(CASE WHEN status = 'entregue' THEN total_cents END), 0) AS delivered,
            COALESCE(SUM(CASE WHEN status <> 'cancelado' THEN paid_cents END), 0) AS paid,
            COALESCE(SUM(CASE WHEN status IN ('recebido','preparando','saiu') THEN total_cents END), 0) AS open
     FROM orders WHERE store_id = ?`, store.id);
  const topItems = all<{ name: string; qty: number }>(
    `SELECT oi.name AS name, SUM(oi.qty) AS qty FROM order_items oi
     JOIN orders o ON o.id = oi.order_id WHERE o.store_id = ? AND o.status <> 'cancelado'
     GROUP BY oi.name ORDER BY qty DESC, oi.name LIMIT 5`, store.id);
  return {
    byStatus,
    deliveredCents: sums?.delivered ?? 0,
    paidCents: sums?.paid ?? 0,
    openCents: sums?.open ?? 0,
    topItems,
    byChannel: channelStats(store.id),
  };
}

const b64 = (bytes: Uint8Array | null, mime: string | null): string | null =>
  bytes && mime ? `data:${mime};base64,${Buffer.from(bytes).toString("base64")}` : null;

/** Cópia completa da loja para backup: nunca inclui token do bot nem segredo do webhook. */
export function storeBackup(store: StoreRow) {
  const conversations = all<ConversationRow>(
    "SELECT * FROM conversations WHERE store_id = ? ORDER BY id", store.id);
  return {
    app: "bivon", version: 1, exportedAt: new Date().toISOString(),
    store: {
      name: store.name, description: store.description, hours: store.hours, locale: store.locale,
      deliveryFeeCents: store.delivery_fee_cents, minOrderCents: store.min_order_cents,
      paused: store.paused === 1, botUsername: store.bot_username,
      channels: all<ChannelRow>("SELECT * FROM channels WHERE store_id = ? ORDER BY id", store.id)
        .map((ch) => ({ type: ch.type, status: ch.status, publicId: ch.public_id })), logo: b64(store.logo, store.logo_mime),
    },
    categories: all<{ id: number; name: string; sort: number }>(
      "SELECT id, name, sort FROM categories WHERE store_id = ? ORDER BY sort, id", store.id),
    items: all<ItemRow>("SELECT * FROM items WHERE store_id = ? ORDER BY id", store.id).map((i) => ({
      id: i.id, categoryId: i.category_id, name: i.name, description: i.description,
      priceCents: i.price_cents, stock: i.stock, available: i.available === 1,
      photo: b64(i.photo, i.photo_mime),
    })),
    faqs: all<FaqRow>("SELECT * FROM faqs WHERE store_id = ? ORDER BY id", store.id)
      .map((f) => ({ question: f.question, answer: f.answer })),
    orders: all<OrderRow>("SELECT * FROM orders WHERE store_id = ? ORDER BY id", store.id).map((o) => ({
      id: o.id, channel: o.channel, customerName: o.customer_name, status: o.status, fulfillment: o.fulfillment,
      address: o.address, subtotalCents: o.subtotal_cents, feeCents: o.fee_cents,
      totalCents: o.total_cents, paidCents: o.paid_cents, note: o.note, createdAt: o.created_at,
      items: all<OrderItemRow>("SELECT * FROM order_items WHERE order_id = ?", o.id)
        .map((l) => ({ name: l.name, priceCents: l.price_cents, qty: l.qty })),
    })),
    conversations: conversations.map((c) => ({
      id: c.id, channel: c.channel, externalId: c.chat_id, customerName: c.customer_name, username: c.username, mode: c.mode, createdAt: c.created_at,
      messages: all<{ direction: string; sender: string; text: string; created_at: string }>(
        "SELECT direction, sender, text, created_at FROM messages WHERE conversation_id = ? ORDER BY id", c.id)
        .map((m) => ({ direction: m.direction, sender: m.sender, text: m.text, createdAt: m.created_at })),
    })),
  };
}

export function registerReports(app: Hono): void {
  app.get("/api/stores/:id/counters", (c) => {
    const user = requireUser(c);
    if (!user) return err(c, "unauthorized", 401);
    const store = ownStore(c, user.id);
    if (!store) return err(c, "not-found", 404);
    return c.json(storeCounters(store));
  });
  app.get("/api/stores/:id/report", (c) => {
    const user = requireUser(c);
    if (!user) return err(c, "unauthorized", 401);
    const store = ownStore(c, user.id);
    if (!store) return err(c, "not-found", 404);
    return c.json(storeReport(store));
  });
  app.get("/api/stores/:id/export.json", (c) => {
    const user = requireUser(c);
    if (!user) return err(c, "unauthorized", 401);
    const store = ownStore(c, user.id);
    if (!store) return err(c, "not-found", 404);
    return new Response(JSON.stringify(storeBackup(store), null, 2), {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": 'attachment; filename="bivon-loja.json"',
      },
    });
  });
}
