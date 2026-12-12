import { Hono, type Context } from "hono";
import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import {
  all, nowIso, one, run,
  type ConversationRow, type MessageRow, type OrderItemRow, type OrderRow, type StoreRow, type UserRow,
} from "./db.js";
import {
  SESSION_COOKIE, err, jsonBody, publicUser, rateLimited, requireUser, sha, str,
} from "./http.js";
import {
  encryptionConfigured, openRouterConfigured, paymentProviders, sendResetEmail, smtpConfigured,
  telegramSendMessage,
} from "./providers.js";
import { registerStores, ownStore, publicStore } from "./stores.js";
import { registerBilling } from "./billing.js";
import {
  handleTelegramUpdate, humanOffMessage, logMessage, notifyCustomer, orderStatusMessage, storeBotToken,
} from "./bot.js";
import { canTransition, csvEscape, ORDER_STATUSES, PLANS } from "../shared/core.js";

export const app = new Hono();

function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  return `${salt}:${scryptSync(password, salt, 64).toString("hex")}`;
}
function verifyPassword(password: string, stored: string): boolean {
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  const candidate = scryptSync(password, salt, 64);
  const expected = Buffer.from(hash, "hex");
  return candidate.length === expected.length && timingSafeEqual(candidate, expected);
}
function startSession(c: Context, userId: number): void {
  const token = randomBytes(32).toString("hex");
  run("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)",
    sha(token), userId, Date.now() + 30 * 24 * 3600_000);
  const secure = (process.env.APP_URL ?? "").startsWith("https://") ? "; Secure" : "";
  c.header("Set-Cookie",
    `${SESSION_COOKIE}=${token}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${30 * 24 * 3600}${secure}`);
}

app.get("/api/health", (c) => c.json({ ok: true, app: "bivon" }));
app.get("/api/config", (c) => c.json({
  smtpConfigured: smtpConfigured(),
  openRouterConfigured: openRouterConfigured(),
  encryptionConfigured: encryptionConfigured(),
  appUrlConfigured: Boolean(process.env.APP_URL),
  providers: paymentProviders(),
  plans: PLANS,
}));

// --- account ---
app.post("/api/auth/register", async (c) => {
  if (rateLimited(c, "register", 10)) return err(c, "rate-limited", 429);
  const body = await jsonBody(c);
  const name = str(body["name"]);
  const email = str(body["email"]).toLowerCase();
  const password = str(body["password"]);
  if (name.length < 2) return err(c, "name-required", 400);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return err(c, "email-invalid", 400);
  if (password.length < 8) return err(c, "password-short", 400);
  if (one("SELECT id FROM users WHERE email = ?", email)) return err(c, "email-taken", 409);
  const id = run("INSERT INTO users (name, email, pass_hash, created_at) VALUES (?, ?, ?, ?)",
    name, email, hashPassword(password), nowIso());
  startSession(c, id);
  const user = one<UserRow>("SELECT * FROM users WHERE id = ?", id) as UserRow;
  return c.json({ user: publicUser(user) }, 201);
});
app.post("/api/auth/login", async (c) => {
  if (rateLimited(c, "login", 20)) return err(c, "rate-limited", 429);
  const body = await jsonBody(c);
  const email = str(body["email"]).toLowerCase();
  const password = str(body["password"]);
  const user = one<UserRow>("SELECT * FROM users WHERE email = ?", email);
  if (!user || !verifyPassword(password, user.pass_hash)) return err(c, "credentials-invalid", 401);
  startSession(c, user.id);
  return c.json({ user: publicUser(user) });
});
app.post("/api/auth/logout", (c) => {
  const cookie = c.req.header("cookie") ?? "";
  const match = cookie.split(";").map((p) => p.trim()).find((p) => p.startsWith(`${SESSION_COOKIE}=`));
  if (match) run("DELETE FROM sessions WHERE token_hash = ?", sha(match.slice(SESSION_COOKIE.length + 1)));
  c.header("Set-Cookie", `${SESSION_COOKIE}=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0`);
  return c.json({ ok: true });
});
app.get("/api/auth/me", (c) => {
  const user = requireUser(c);
  if (!user) return c.json({ user: null, stores: [] });
  const stores = all<StoreRow>("SELECT * FROM stores WHERE owner_id = ? ORDER BY id", user.id);
  return c.json({ user: publicUser(user), stores: stores.map(publicStore) });
});
app.post("/api/auth/forgot", async (c) => {
  if (rateLimited(c, "forgot", 10)) return err(c, "rate-limited", 429);
  if (!smtpConfigured()) return err(c, "smtp-not-configured", 503);
  const body = await jsonBody(c);
  const email = str(body["email"]).toLowerCase();
  const user = one<UserRow>("SELECT * FROM users WHERE email = ?", email);
  if (user) {
    const token = randomBytes(32).toString("hex");
    run("INSERT INTO reset_tokens (token_hash, user_id, expires_at) VALUES (?, ?, ?)",
      sha(token), user.id, Date.now() + 3600_000);
    const appUrl = process.env.APP_URL ?? "http://localhost:8787";
    try {
      await sendResetEmail(email, `${appUrl}/?reset=${token}`);
    } catch {
      return err(c, "smtp-failed", 502);
    }
  }
  return c.json({ ok: true });
});
app.post("/api/auth/reset", async (c) => {
  if (rateLimited(c, "reset", 10)) return err(c, "rate-limited", 429);
  const body = await jsonBody(c);
  const token = str(body["token"]);
  const password = str(body["password"]);
  if (password.length < 8) return err(c, "password-short", 400);
  const row = one<{ user_id: number; expires_at: number; used: number }>(
    "SELECT user_id, expires_at, used FROM reset_tokens WHERE token_hash = ?", sha(token));
  if (!row || row.used === 1 || row.expires_at < Date.now()) return err(c, "reset-invalid", 400);
  run("UPDATE reset_tokens SET used = 1 WHERE token_hash = ?", sha(token));
  run("UPDATE users SET pass_hash = ? WHERE id = ?", hashPassword(password), row.user_id);
  run("DELETE FROM sessions WHERE user_id = ?", row.user_id);
  return c.json({ ok: true });
});

// --- Telegram webhook (secret_token verified) ---
app.post("/api/telegram/:storeId", async (c) => {
  const store = one<StoreRow>("SELECT * FROM stores WHERE id = ?", Number(c.req.param("storeId")));
  if (!store || !store.webhook_secret) return err(c, "not-found", 404);
  const secret = c.req.header("x-telegram-bot-api-secret-token") ?? "";
  const a = Buffer.from(secret);
  const b = Buffer.from(store.webhook_secret);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return err(c, "signature-invalid", 401);
  const token = storeBotToken(store);
  if (!token) return err(c, "bot-not-configured", 409);
  const update = await jsonBody(c);
  try {
    await handleTelegramUpdate(store, token, update);
  } catch {
    return err(c, "telegram-update-failed", 502);
  }
  return c.json({ ok: true });
});

// --- conversations / human handoff ---
const publicConversation = (conv: ConversationRow) => ({
  id: conv.id, storeId: conv.store_id, chatId: conv.chat_id,
  customerName: conv.customer_name, username: conv.username, mode: conv.mode,
  unread: conv.unread, lastAt: conv.last_at, createdAt: conv.created_at,
});
app.get("/api/stores/:id/conversations", (c) => {
  const user = requireUser(c);
  if (!user) return err(c, "unauthorized", 401);
  const store = ownStore(c, user.id);
  if (!store) return err(c, "not-found", 404);
  const rows = all<ConversationRow>(
    "SELECT * FROM conversations WHERE store_id = ? ORDER BY last_at DESC LIMIT 100", store.id);
  return c.json({ conversations: rows.map(publicConversation) });
});
function ownConversation(c: Context, userId: number): ConversationRow | undefined {
  return one<ConversationRow>(
    `SELECT conv.* FROM conversations conv JOIN stores s ON s.id = conv.store_id
     WHERE conv.id = ? AND s.owner_id = ?`, Number(c.req.param("id")), userId);
}
app.get("/api/conversations/:id", (c) => {
  const user = requireUser(c);
  if (!user) return err(c, "unauthorized", 401);
  const conv = ownConversation(c, user.id);
  if (!conv) return err(c, "not-found", 404);
  run("UPDATE conversations SET unread = 0 WHERE id = ?", conv.id);
  const messages = all<MessageRow>(
    "SELECT * FROM messages WHERE conversation_id = ? ORDER BY id LIMIT 300", conv.id);
  const orders = all<OrderRow>(
    "SELECT * FROM orders WHERE conversation_id = ? ORDER BY id DESC LIMIT 10", conv.id);
  return c.json({
    conversation: publicConversation({ ...conv, unread: 0 }),
    messages: messages.map((m) => ({
      id: m.id, direction: m.direction, sender: m.sender, text: m.text, createdAt: m.created_at,
    })),
    orders: orders.map(publicOrder),
  });
});
app.post("/api/conversations/:id/reply", async (c) => {
  const user = requireUser(c);
  if (!user) return err(c, "unauthorized", 401);
  if (rateLimited(c, "reply", 60)) return err(c, "rate-limited", 429);
  const conv = ownConversation(c, user.id);
  if (!conv) return err(c, "not-found", 404);
  const body = await jsonBody(c);
  const text = str(body["text"]).slice(0, 4000);
  if (!text) return err(c, "message-required", 400);
  const store = one<StoreRow>("SELECT * FROM stores WHERE id = ?", conv.store_id) as StoreRow;
  const token = storeBotToken(store);
  if (!token) return err(c, "bot-not-configured", 409);
  try {
    await telegramSendMessage(token, conv.chat_id, text);
  } catch {
    return err(c, "telegram-send-failed", 502);
  }
  run("UPDATE conversations SET mode = 'human' WHERE id = ?", conv.id);
  logMessage(conv.id, "out", "owner", text);
  return c.json({ ok: true });
});
app.post("/api/conversations/:id/mode", async (c) => {
  const user = requireUser(c);
  if (!user) return err(c, "unauthorized", 401);
  const conv = ownConversation(c, user.id);
  if (!conv) return err(c, "not-found", 404);
  const body = await jsonBody(c);
  const mode = str(body["mode"]) === "human" ? "human" : "bot";
  run("UPDATE conversations SET mode = ? WHERE id = ?", mode, conv.id);
  let notification = "not-needed";
  if (mode === "bot" && conv.mode === "human") {
    const store = one<StoreRow>("SELECT * FROM stores WHERE id = ?", conv.store_id) as StoreRow;
    notification = await notifyCustomer(store, conv.chat_id, humanOffMessage(store));
    if (notification === "sent") logMessage(conv.id, "out", "bot", humanOffMessage(store));
  }
  return c.json({ ok: true, mode, notification });
});

// --- orders ---
function publicOrder(o: OrderRow) {
  const items = all<OrderItemRow>("SELECT * FROM order_items WHERE order_id = ? ORDER BY id", o.id);
  return {
    id: o.id, storeId: o.store_id, conversationId: o.conversation_id, chatId: o.chat_id,
    customerName: o.customer_name, status: o.status, fulfillment: o.fulfillment,
    address: o.address, subtotalCents: o.subtotal_cents, feeCents: o.fee_cents,
    totalCents: o.total_cents, paidCents: o.paid_cents, note: o.note,
    createdAt: o.created_at, updatedAt: o.updated_at,
    items: items.map((i) => ({ id: i.id, itemId: i.item_id, name: i.name, priceCents: i.price_cents, qty: i.qty })),
  };
}
app.get("/api/stores/:id/orders", (c) => {
  const user = requireUser(c);
  if (!user) return err(c, "unauthorized", 401);
  const store = ownStore(c, user.id);
  if (!store) return err(c, "not-found", 404);
  const status = c.req.query("status") ?? "";
  const rows = (ORDER_STATUSES as readonly string[]).includes(status)
    ? all<OrderRow>("SELECT * FROM orders WHERE store_id = ? AND status = ? ORDER BY id DESC LIMIT 200", store.id, status)
    : all<OrderRow>("SELECT * FROM orders WHERE store_id = ? ORDER BY id DESC LIMIT 200", store.id);
  return c.json({ orders: rows.map(publicOrder) });
});
app.get("/api/stores/:id/orders.csv", (c) => {
  const user = requireUser(c);
  if (!user) return err(c, "unauthorized", 401);
  const store = ownStore(c, user.id);
  if (!store) return err(c, "not-found", 404);
  const rows = all<OrderRow>("SELECT * FROM orders WHERE store_id = ? ORDER BY id DESC", store.id);
  const header = "pedido;cliente;status;entrega;endereco;subtotal;taxa;total;pago;criado_em";
  const lines = rows.map((o) => [
    String(o.id), o.customer_name, o.status, o.fulfillment, o.address,
    (o.subtotal_cents / 100).toFixed(2), (o.fee_cents / 100).toFixed(2),
    (o.total_cents / 100).toFixed(2), (o.paid_cents / 100).toFixed(2), o.created_at,
  ].map(csvEscape).join(";"));
  return new Response(`\uFEFF${header}\n${lines.join("\n")}\n`, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="bivon-pedidos.csv"',
    },
  });
});
app.get("/api/orders/:id", (c) => {
  const user = requireUser(c);
  if (!user) return err(c, "unauthorized", 401);
  const order = one<OrderRow>(
    `SELECT o.* FROM orders o JOIN stores s ON s.id = o.store_id
     WHERE o.id = ? AND s.owner_id = ?`, Number(c.req.param("id")), user.id);
  if (!order) return err(c, "not-found", 404);
  return c.json({ order: publicOrder(order) });
});
app.patch("/api/orders/:id", async (c) => {
  const user = requireUser(c);
  if (!user) return err(c, "unauthorized", 401);
  const order = one<OrderRow>(
    `SELECT o.* FROM orders o JOIN stores s ON s.id = o.store_id
     WHERE o.id = ? AND s.owner_id = ?`, Number(c.req.param("id")), user.id);
  if (!order) return err(c, "not-found", 404);
  const body = await jsonBody(c);
  const status = str(body["status"]);
  const note = typeof body["note"] === "string" ? body["note"].slice(0, 1000) : order.note;
  let notification = "not-needed";
  if (status && status !== order.status) {
    if (!(ORDER_STATUSES as readonly string[]).includes(status)) return err(c, "status-invalid", 400);
    if (!canTransition(order.status, status)) return err(c, "status-transition-invalid", 409);
    run("UPDATE orders SET status = ?, note = ?, updated_at = ? WHERE id = ?",
      status, note, nowIso(), order.id);
    if (status === "cancelado") {
      const lines = all<OrderItemRow>("SELECT * FROM order_items WHERE order_id = ?", order.id);
      for (const line of lines) {
        if (line.item_id) run("UPDATE items SET stock = stock + ? WHERE id = ? AND stock >= 0", line.qty, line.item_id);
      }
    }
    const updated = one<OrderRow>("SELECT * FROM orders WHERE id = ?", order.id) as OrderRow;
    const store = one<StoreRow>("SELECT * FROM stores WHERE id = ?", order.store_id) as StoreRow;
    const message = orderStatusMessage(store, updated);
    notification = await notifyCustomer(store, order.chat_id, message);
    if (notification === "sent" && order.conversation_id) {
      logMessage(order.conversation_id, "out", "bot", message);
    }
  } else {
    run("UPDATE orders SET note = ?, updated_at = ? WHERE id = ?", note, nowIso(), order.id);
  }
  const fresh = one<OrderRow>("SELECT * FROM orders WHERE id = ?", order.id) as OrderRow;
  return c.json({ order: publicOrder(fresh), notification });
});

registerStores(app);
registerBilling(app, { requireUser, err, rateLimited, jsonBody, str });
