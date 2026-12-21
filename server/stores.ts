import type { Context, Hono } from "hono";
import { randomBytes } from "node:crypto";
import {
  all, nowIso, one, run,
  type CategoryRow, type FaqRow, type ItemRow, type StoreRow,
} from "./db.js";
import { err, jsonBody, rateLimited, readImageField, requireUser, str } from "./http.js";
import {
  encryptSecret, encryptionConfigured, telegramDeleteWebhook, telegramGetMe, telegramSetWebhook,
} from "./providers.js";
import { channelOf, channelSummary, saveChannel } from "./channels/registry.js";
import { storeBotToken } from "./channels/telegram.js";
import { isBotTokenShape, normalizeLocale, planById } from "../shared/core.js";

export function publicStore(s: StoreRow) {
  return {
    id: s.id, name: s.name, description: s.description, hours: s.hours, locale: s.locale,
    deliveryFeeCents: s.delivery_fee_cents, minOrderCents: s.min_order_cents,
    hasLogo: Boolean(s.logo), botConfigured: Boolean(s.bot_token_enc),
    botUsername: s.bot_username, webhookStatus: s.webhook_status, paused: s.paused === 1,
    channels: channelSummary(s.id), createdAt: s.created_at,
  };
}
export function ownStore(c: Context, userId: number, param = "id"): StoreRow | undefined {
  return one<StoreRow>("SELECT * FROM stores WHERE id = ? AND owner_id = ?",
    Number(c.req.param(param)), userId);
}
const publicCategory = (cat: CategoryRow) => ({ id: cat.id, storeId: cat.store_id, name: cat.name, sort: cat.sort });
const publicItem = (i: ItemRow) => ({
  id: i.id, storeId: i.store_id, categoryId: i.category_id, name: i.name,
  description: i.description, priceCents: i.price_cents, stock: i.stock,
  available: i.available === 1, hasPhoto: Boolean(i.photo),
});
const publicFaq = (f: FaqRow) => ({ id: f.id, storeId: f.store_id, question: f.question, answer: f.answer });

async function readStoreForm(c: Context) {
  const form = await c.req.formData();
  const image = await readImageField(form, "logo");
  return {
    name: str(form.get("name")),
    description: str(form.get("description")).slice(0, 500),
    hours: str(form.get("hours")).slice(0, 200),
    locale: normalizeLocale(str(form.get("locale"))),
    deliveryFeeCents: Math.max(0, Math.round(Number(form.get("deliveryFeeCents") ?? 0)) || 0),
    minOrderCents: Math.max(0, Math.round(Number(form.get("minOrderCents") ?? 0)) || 0),
    removeLogo: form.get("removeLogo") === "1",
    image,
  };
}

async function activateWebhook(store: StoreRow, token: string): Promise<string> {
  const appUrl = (process.env.APP_URL ?? "").replace(/\/$/, "");
  if (!appUrl) return "pending-app-url";
  await telegramSetWebhook(token, `${appUrl}/api/telegram/${store.id}`, store.webhook_secret);
  return "active";
}

export function registerStores(app: Hono): void {
  app.get("/api/stores", (c) => {
    const user = requireUser(c);
    if (!user) return err(c, "unauthorized", 401);
    const rows = all<StoreRow>("SELECT * FROM stores WHERE owner_id = ? ORDER BY id", user.id);
    return c.json({ stores: rows.map(publicStore) });
  });

  app.post("/api/stores", async (c) => {
    const user = requireUser(c);
    if (!user) return err(c, "unauthorized", 401);
    const f = await readStoreForm(c);
    if (f.name.length < 2) return err(c, "store-name-required", 400);
    if (f.image.invalid) return err(c, "logo-invalid", 400);
    const count = one<{ n: number }>("SELECT COUNT(*) AS n FROM stores WHERE owner_id = ?", user.id)?.n ?? 0;
    if (count >= planById(user.plan).storeLimit) return err(c, "plan-limit", 403);
    const id = run(`INSERT INTO stores
      (owner_id, name, description, hours, locale, delivery_fee_cents, min_order_cents,
       logo_mime, logo, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      user.id, f.name, f.description, f.hours, f.locale, f.deliveryFeeCents, f.minOrderCents,
      f.image.mime, f.image.bytes, nowIso());
    const store = one<StoreRow>("SELECT * FROM stores WHERE id = ?", id) as StoreRow;
    return c.json({ store: publicStore(store) }, 201);
  });

  app.put("/api/stores/:id", async (c) => {
    const user = requireUser(c);
    if (!user) return err(c, "unauthorized", 401);
    const store = ownStore(c, user.id);
    if (!store) return err(c, "not-found", 404);
    const f = await readStoreForm(c);
    if (f.name.length < 2) return err(c, "store-name-required", 400);
    if (f.image.invalid) return err(c, "logo-invalid", 400);
    run(`UPDATE stores SET name = ?, description = ?, hours = ?, locale = ?,
         delivery_fee_cents = ?, min_order_cents = ? WHERE id = ?`,
      f.name, f.description, f.hours, f.locale, f.deliveryFeeCents, f.minOrderCents, store.id);
    if (f.image.bytes) {
      run("UPDATE stores SET logo_mime = ?, logo = ? WHERE id = ?", f.image.mime, f.image.bytes, store.id);
    } else if (f.removeLogo) {
      run("UPDATE stores SET logo_mime = NULL, logo = NULL WHERE id = ?", store.id);
    }
    const updated = one<StoreRow>("SELECT * FROM stores WHERE id = ?", store.id) as StoreRow;
    return c.json({ store: publicStore(updated) });
  });

  app.post("/api/stores/:id/pause", async (c) => {
    const user = requireUser(c);
    if (!user) return err(c, "unauthorized", 401);
    const store = ownStore(c, user.id);
    if (!store) return err(c, "not-found", 404);
    const body = await jsonBody(c);
    run("UPDATE stores SET paused = ? WHERE id = ?", body["paused"] === true ? 1 : 0, store.id);
    const updated = one<StoreRow>("SELECT * FROM stores WHERE id = ?", store.id) as StoreRow;
    return c.json({ store: publicStore(updated) });
  });

  app.delete("/api/stores/:id", (c) => {
    const user = requireUser(c);
    if (!user) return err(c, "unauthorized", 401);
    const store = ownStore(c, user.id);
    if (!store) return err(c, "not-found", 404);
    const orders = one<{ n: number }>("SELECT COUNT(*) AS n FROM orders WHERE store_id = ?", store.id)?.n ?? 0;
    if (orders > 0) return err(c, "store-has-orders", 409);
    run("DELETE FROM channels WHERE store_id = ?", store.id);
    run("DELETE FROM webhook_events WHERE store_id = ?", store.id);
    run("DELETE FROM messages WHERE conversation_id IN (SELECT id FROM conversations WHERE store_id = ?)", store.id);
    run("DELETE FROM conversations WHERE store_id = ?", store.id);
    run("DELETE FROM faqs WHERE store_id = ?", store.id);
    run("DELETE FROM items WHERE store_id = ?", store.id);
    run("DELETE FROM categories WHERE store_id = ?", store.id);
    run("DELETE FROM stores WHERE id = ?", store.id);
    return c.json({ ok: true });
  });

  app.get("/api/stores/:id/logo", (c) => {
    const user = requireUser(c);
    if (!user) return err(c, "unauthorized", 401);
    const store = ownStore(c, user.id);
    if (!store?.logo || !store.logo_mime) return err(c, "not-found", 404);
    return new Response(new Uint8Array(store.logo), {
      headers: { "Content-Type": store.logo_mime, "Cache-Control": "private, max-age=60" },
    });
  });

  // --- Telegram bot connection per store ---
  app.post("/api/stores/:id/bot", async (c) => {
    const user = requireUser(c);
    if (!user) return err(c, "unauthorized", 401);
    if (rateLimited(c, "bot-connect", 20)) return err(c, "rate-limited", 429);
    const store = ownStore(c, user.id);
    if (!store) return err(c, "not-found", 404);
    if (!encryptionConfigured()) return err(c, "encryption-not-configured", 503);
    const body = await jsonBody(c);
    const token = str(body["token"]);
    if (!isBotTokenShape(token)) return err(c, "bot-token-invalid", 400);
    let username = "";
    try {
      const me = await telegramGetMe(token);
      username = me.username ?? "";
    } catch {
      return err(c, "bot-token-rejected", 400);
    }
    const secret = store.webhook_secret || randomBytes(24).toString("hex");
    run("UPDATE stores SET bot_token_enc = ?, bot_username = ?, webhook_secret = ? WHERE id = ?",
      encryptSecret(token), username, secret, store.id);
    const fresh = one<StoreRow>("SELECT * FROM stores WHERE id = ?", store.id) as StoreRow;
    let status: string;
    try {
      status = await activateWebhook(fresh, token);
    } catch {
      status = "webhook-failed";
    }
    run("UPDATE stores SET webhook_status = ? WHERE id = ?", status, store.id);
    const prior = channelOf(store.id, "telegram");
    saveChannel(store.id, "telegram", {
      status: prior?.status === "paused" ? "paused" : "connected", publicId: username,
    });
    const updated = one<StoreRow>("SELECT * FROM stores WHERE id = ?", store.id) as StoreRow;
    return c.json({ store: publicStore(updated), webhookStatus: status });
  });

  app.post("/api/stores/:id/bot/webhook", async (c) => {
    const user = requireUser(c);
    if (!user) return err(c, "unauthorized", 401);
    const store = ownStore(c, user.id);
    if (!store) return err(c, "not-found", 404);
    const token = storeBotToken(store);
    if (!token) return err(c, "bot-not-configured", 409);
    try {
      const status = await activateWebhook(store, token);
      run("UPDATE stores SET webhook_status = ? WHERE id = ?", status, store.id);
      return c.json({ webhookStatus: status });
    } catch {
      run("UPDATE stores SET webhook_status = 'webhook-failed' WHERE id = ?", store.id);
      return err(c, "webhook-failed", 502);
    }
  });

  app.delete("/api/stores/:id/bot", async (c) => {
    const user = requireUser(c);
    if (!user) return err(c, "unauthorized", 401);
    const store = ownStore(c, user.id);
    if (!store) return err(c, "not-found", 404);
    const token = storeBotToken(store);
    if (token) await telegramDeleteWebhook(token).catch(() => undefined);
    run(`UPDATE stores SET bot_token_enc = NULL, bot_username = '', webhook_secret = '',
         webhook_status = 'not-configured' WHERE id = ?`, store.id);
    saveChannel(store.id, "telegram", { status: "disconnected", publicId: "" });
    return c.json({ ok: true });
  });

  // --- catalog ---
  app.get("/api/stores/:id/catalog", (c) => {
    const user = requireUser(c);
    if (!user) return err(c, "unauthorized", 401);
    const store = ownStore(c, user.id);
    if (!store) return err(c, "not-found", 404);
    const categories = all<CategoryRow>(
      "SELECT * FROM categories WHERE store_id = ? ORDER BY sort, name", store.id);
    const items = all<ItemRow>("SELECT * FROM items WHERE store_id = ? ORDER BY name", store.id);
    const faqs = all<FaqRow>("SELECT * FROM faqs WHERE store_id = ? ORDER BY id", store.id);
    return c.json({
      categories: categories.map(publicCategory),
      items: items.map(publicItem),
      faqs: faqs.map(publicFaq),
    });
  });

  app.post("/api/stores/:id/categories", async (c) => {
    const user = requireUser(c);
    if (!user) return err(c, "unauthorized", 401);
    const store = ownStore(c, user.id);
    if (!store) return err(c, "not-found", 404);
    const body = await jsonBody(c);
    const name = str(body["name"]);
    if (name.length < 2) return err(c, "category-name-required", 400);
    const id = run("INSERT INTO categories (store_id, name, sort, created_at) VALUES (?, ?, ?, ?)",
      store.id, name, Math.round(Number(body["sort"] ?? 0)) || 0, nowIso());
    const cat = one<CategoryRow>("SELECT * FROM categories WHERE id = ?", id) as CategoryRow;
    return c.json({ category: publicCategory(cat) }, 201);
  });

  app.put("/api/categories/:id", async (c) => {
    const user = requireUser(c);
    if (!user) return err(c, "unauthorized", 401);
    const cat = one<CategoryRow>(
      `SELECT cat.* FROM categories cat JOIN stores s ON s.id = cat.store_id
       WHERE cat.id = ? AND s.owner_id = ?`, Number(c.req.param("id")), user.id);
    if (!cat) return err(c, "not-found", 404);
    const body = await jsonBody(c);
    const name = str(body["name"]);
    if (name.length < 2) return err(c, "category-name-required", 400);
    run("UPDATE categories SET name = ?, sort = ? WHERE id = ?",
      name, Math.round(Number(body["sort"] ?? cat.sort)) || 0, cat.id);
    const updated = one<CategoryRow>("SELECT * FROM categories WHERE id = ?", cat.id) as CategoryRow;
    return c.json({ category: publicCategory(updated) });
  });

  app.delete("/api/categories/:id", (c) => {
    const user = requireUser(c);
    if (!user) return err(c, "unauthorized", 401);
    const cat = one<CategoryRow>(
      `SELECT cat.* FROM categories cat JOIN stores s ON s.id = cat.store_id
       WHERE cat.id = ? AND s.owner_id = ?`, Number(c.req.param("id")), user.id);
    if (!cat) return err(c, "not-found", 404);
    run("UPDATE items SET category_id = NULL WHERE category_id = ?", cat.id);
    run("DELETE FROM categories WHERE id = ?", cat.id);
    return c.json({ ok: true });
  });

  async function readItemForm(c: Context, store: StoreRow) {
    const form = await c.req.formData();
    const image = await readImageField(form, "photo");
    const categoryId = Number(form.get("categoryId") ?? 0) || null;
    const category = categoryId
      ? one<CategoryRow>("SELECT * FROM categories WHERE id = ? AND store_id = ?", categoryId, store.id)
      : undefined;
    return {
      name: str(form.get("name")),
      description: str(form.get("description")).slice(0, 500),
      priceCents: Math.round(Number(form.get("priceCents") ?? -1)),
      stock: Math.round(Number(form.get("stock") ?? -1)),
      available: form.get("available") === "0" ? 0 : 1,
      categoryId: category ? category.id : null,
      removePhoto: form.get("removePhoto") === "1",
      image,
    };
  }

  app.post("/api/stores/:id/items", async (c) => {
    const user = requireUser(c);
    if (!user) return err(c, "unauthorized", 401);
    const store = ownStore(c, user.id);
    if (!store) return err(c, "not-found", 404);
    const f = await readItemForm(c, store);
    if (f.name.length < 2) return err(c, "item-name-required", 400);
    if (!Number.isFinite(f.priceCents) || f.priceCents < 0) return err(c, "item-price-invalid", 400);
    if (f.image.invalid) return err(c, "photo-invalid", 400);
    const id = run(`INSERT INTO items
      (store_id, category_id, name, description, price_cents, stock, available, photo_mime, photo, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      store.id, f.categoryId, f.name, f.description, f.priceCents,
      Number.isFinite(f.stock) ? Math.max(-1, f.stock) : -1, f.available,
      f.image.mime, f.image.bytes, nowIso());
    const item = one<ItemRow>("SELECT * FROM items WHERE id = ?", id) as ItemRow;
    return c.json({ item: publicItem(item) }, 201);
  });

  app.put("/api/items/:id", async (c) => {
    const user = requireUser(c);
    if (!user) return err(c, "unauthorized", 401);
    const item = one<ItemRow>(
      `SELECT i.* FROM items i JOIN stores s ON s.id = i.store_id
       WHERE i.id = ? AND s.owner_id = ?`, Number(c.req.param("id")), user.id);
    if (!item) return err(c, "not-found", 404);
    const store = one<StoreRow>("SELECT * FROM stores WHERE id = ?", item.store_id) as StoreRow;
    const f = await readItemForm(c, store);
    if (f.name.length < 2) return err(c, "item-name-required", 400);
    if (!Number.isFinite(f.priceCents) || f.priceCents < 0) return err(c, "item-price-invalid", 400);
    if (f.image.invalid) return err(c, "photo-invalid", 400);
    run(`UPDATE items SET category_id = ?, name = ?, description = ?, price_cents = ?,
         stock = ?, available = ? WHERE id = ?`,
      f.categoryId, f.name, f.description, f.priceCents,
      Number.isFinite(f.stock) ? Math.max(-1, f.stock) : -1, f.available, item.id);
    if (f.image.bytes) {
      run("UPDATE items SET photo_mime = ?, photo = ? WHERE id = ?", f.image.mime, f.image.bytes, item.id);
    } else if (f.removePhoto) {
      run("UPDATE items SET photo_mime = NULL, photo = NULL WHERE id = ?", item.id);
    }
    const updated = one<ItemRow>("SELECT * FROM items WHERE id = ?", item.id) as ItemRow;
    return c.json({ item: publicItem(updated) });
  });

  app.delete("/api/items/:id", (c) => {
    const user = requireUser(c);
    if (!user) return err(c, "unauthorized", 401);
    const item = one<ItemRow>(
      `SELECT i.* FROM items i JOIN stores s ON s.id = i.store_id
       WHERE i.id = ? AND s.owner_id = ?`, Number(c.req.param("id")), user.id);
    if (!item) return err(c, "not-found", 404);
    run("UPDATE order_items SET item_id = NULL WHERE item_id = ?", item.id);
    run("DELETE FROM items WHERE id = ?", item.id);
    return c.json({ ok: true });
  });

  app.get("/api/items/:id/photo", (c) => {
    const user = requireUser(c);
    if (!user) return err(c, "unauthorized", 401);
    const item = one<ItemRow>(
      `SELECT i.* FROM items i JOIN stores s ON s.id = i.store_id
       WHERE i.id = ? AND s.owner_id = ?`, Number(c.req.param("id")), user.id);
    if (!item?.photo || !item.photo_mime) return err(c, "not-found", 404);
    return new Response(new Uint8Array(item.photo), {
      headers: { "Content-Type": item.photo_mime, "Cache-Control": "private, max-age=60" },
    });
  });

  // --- FAQ entries feeding the assistant ---
  app.post("/api/stores/:id/faqs", async (c) => {
    const user = requireUser(c);
    if (!user) return err(c, "unauthorized", 401);
    const store = ownStore(c, user.id);
    if (!store) return err(c, "not-found", 404);
    const body = await jsonBody(c);
    const question = str(body["question"]);
    const answer = str(body["answer"]);
    if (question.length < 3 || answer.length < 2) return err(c, "faq-required", 400);
    const id = run("INSERT INTO faqs (store_id, question, answer, created_at) VALUES (?, ?, ?, ?)",
      store.id, question, answer, nowIso());
    const faq = one<FaqRow>("SELECT * FROM faqs WHERE id = ?", id) as FaqRow;
    return c.json({ faq: publicFaq(faq) }, 201);
  });

  app.put("/api/faqs/:id", async (c) => {
    const user = requireUser(c);
    if (!user) return err(c, "unauthorized", 401);
    const faq = one<FaqRow>(
      `SELECT f.* FROM faqs f JOIN stores s ON s.id = f.store_id
       WHERE f.id = ? AND s.owner_id = ?`, Number(c.req.param("id")), user.id);
    if (!faq) return err(c, "not-found", 404);
    const body = await jsonBody(c);
    const question = str(body["question"]);
    const answer = str(body["answer"]);
    if (question.length < 3 || answer.length < 2) return err(c, "faq-required", 400);
    run("UPDATE faqs SET question = ?, answer = ? WHERE id = ?", question, answer, faq.id);
    const updated = one<FaqRow>("SELECT * FROM faqs WHERE id = ?", faq.id) as FaqRow;
    return c.json({ faq: publicFaq(updated) });
  });

  app.delete("/api/faqs/:id", (c) => {
    const user = requireUser(c);
    if (!user) return err(c, "unauthorized", 401);
    const faq = one<FaqRow>(
      `SELECT f.* FROM faqs f JOIN stores s ON s.id = f.store_id
       WHERE f.id = ? AND s.owner_id = ?`, Number(c.req.param("id")), user.id);
    if (!faq) return err(c, "not-found", 404);
    run("DELETE FROM faqs WHERE id = ?", faq.id);
    return c.json({ ok: true });
  });
}
