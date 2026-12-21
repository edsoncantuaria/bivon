import type { Hono } from "hono";
import { timingSafeEqual } from "node:crypto";
import { all, one, type ChannelRow, type StoreRow } from "../db.js";
import { err, jsonBody, rateLimited, requireUser, str } from "../http.js";
import { ownStore } from "../stores.js";
import { handleInbound } from "../engine/engine.js";
import {
  channelOf, claimEvent, publicChannel, releaseEvent, saveChannel, whatsappTransport,
} from "./registry.js";
import { handleTelegramUpdate, storeBotToken } from "./telegram.js";
import {
  parseWebhook, verifyChallenge, verifySignature, whatsappEnv, whatsappPhone,
} from "./whatsapp.js";

const appUrl = (): string => (process.env["APP_URL"] ?? "").replace(/\/$/, "");

function registerTelegramWebhook(app: Hono): void {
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
    const updateId = typeof update["update_id"] === "number" ? String(update["update_id"]) : "";
    if (updateId && !claimEvent(store.id, "telegram", updateId)) return c.json({ ok: true, duplicate: true });
    try {
      await handleTelegramUpdate(store, channelOf(store.id, "telegram"), token, update);
    } catch {
      if (updateId) releaseEvent(store.id, "telegram", updateId);
      return err(c, "telegram-update-failed", 502);
    }
    return c.json({ ok: true });
  });
}

function registerWhatsAppWebhook(app: Hono): void {
  app.get("/api/whatsapp/webhook", (c) => {
    const challenge = verifyChallenge(c.req.query());
    if (challenge === null) return err(c, "signature-invalid", 403);
    return c.text(challenge);
  });
  app.post("/api/whatsapp/webhook", async (c) => {
    const secret = process.env["WHATSAPP_APP_SECRET"] ?? "";
    if (!secret) return err(c, "whatsapp-not-configured", 503);
    const raw = await c.req.text();
    if (!verifySignature(raw, c.req.header("x-hub-signature-256"), secret)) return err(c, "signature-invalid", 401);
    let payload: unknown = {};
    try { payload = JSON.parse(raw); } catch { return err(c, "payload-invalid", 400); }
    let processed = 0;
    let duplicates = 0;
    let failed = false;
    for (const event of parseWebhook(payload)) {
      const channel = one<ChannelRow>(
        "SELECT * FROM channels WHERE type = 'whatsapp' AND external_id = ?", event.phoneNumberId);
      const store = channel ? one<StoreRow>("SELECT * FROM stores WHERE id = ?", channel.store_id) : undefined;
      if (!channel || !store || channel.status === "disconnected" || !event.input) continue;
      if (!claimEvent(store.id, "whatsapp", event.messageId)) { duplicates += 1; continue; }
      try {
        await handleInbound(store, channel, whatsappTransport(store, channel, event.from),
          { chatId: event.from, name: event.name, username: "" }, event.input);
        processed += 1;
      } catch {
        releaseEvent(store.id, "whatsapp", event.messageId);
        failed = true;
      }
    }
    if (failed) return err(c, "whatsapp-update-failed", 502);
    return c.json({ ok: true, processed, duplicates });
  });
}

export function registerChannels(app: Hono): void {
  registerTelegramWebhook(app);
  registerWhatsAppWebhook(app);

  app.get("/api/stores/:id/channels", (c) => {
    const user = requireUser(c);
    if (!user) return err(c, "unauthorized", 401);
    const store = ownStore(c, user.id);
    if (!store) return err(c, "not-found", 404);
    const rows = all<ChannelRow>("SELECT * FROM channels WHERE store_id = ?", store.id);
    return c.json({
      channels: (["whatsapp", "telegram"] as const).map((t) => publicChannel(t, rows.find((r) => r.type === t))),
      whatsappEnv: whatsappEnv(),
      whatsappDefaultPhoneNumberId: Boolean(process.env["WHATSAPP_PHONE_NUMBER_ID"]),
      webhookUrl: appUrl() ? `${appUrl()}/api/whatsapp/webhook` : "",
    });
  });

  app.post("/api/stores/:id/channels/whatsapp", async (c) => {
    const user = requireUser(c);
    if (!user) return err(c, "unauthorized", 401);
    if (rateLimited(c, "wa-connect", 20)) return err(c, "rate-limited", 429);
    const store = ownStore(c, user.id);
    if (!store) return err(c, "not-found", 404);
    const env = whatsappEnv();
    if (!env.token || !env.appSecret || !env.verifyToken) return err(c, "whatsapp-not-configured", 503);
    const body = await jsonBody(c);
    const phoneNumberId = str(body["phoneNumberId"]) || (process.env["WHATSAPP_PHONE_NUMBER_ID"] ?? "");
    if (!/^\d{5,25}$/.test(phoneNumberId)) return err(c, "whatsapp-phone-required", 400);
    const taken = one<ChannelRow>(
      "SELECT * FROM channels WHERE type = 'whatsapp' AND external_id = ? AND store_id <> ?", phoneNumberId, store.id);
    if (taken) return err(c, "whatsapp-number-taken", 409);
    let display = "";
    try {
      display = (await whatsappPhone(phoneNumberId)).display_phone_number ?? "";
    } catch {
      return err(c, "whatsapp-rejected", 400);
    }
    saveChannel(store.id, "whatsapp", { status: "connected", publicId: display, externalId: phoneNumberId });
    return c.json({ channel: publicChannel("whatsapp", channelOf(store.id, "whatsapp")) });
  });

  app.delete("/api/stores/:id/channels/whatsapp", (c) => {
    const user = requireUser(c);
    if (!user) return err(c, "unauthorized", 401);
    const store = ownStore(c, user.id);
    if (!store) return err(c, "not-found", 404);
    saveChannel(store.id, "whatsapp", { status: "disconnected", publicId: "", externalId: "" });
    return c.json({ ok: true });
  });

  app.post("/api/stores/:id/channels/:type/pause", async (c) => {
    const user = requireUser(c);
    if (!user) return err(c, "unauthorized", 401);
    const store = ownStore(c, user.id);
    if (!store) return err(c, "not-found", 404);
    const type = c.req.param("type");
    if (type !== "whatsapp" && type !== "telegram") return err(c, "not-found", 404);
    const channel = channelOf(store.id, type);
    if (!channel || channel.status === "disconnected") return err(c, "channel-not-connected", 409);
    const body = await jsonBody(c);
    saveChannel(store.id, type, { status: body["paused"] === true ? "paused" : "connected" });
    return c.json({ channel: publicChannel(type, channelOf(store.id, type)) });
  });
}
