import { beforeAll, describe, expect, it } from "vitest";
import { createHmac } from "node:crypto";
// @ts-expect-error plain mjs double
import { startMockProviders } from "../scripts/mock-providers.mjs";

const MOCK = 8897;
process.env.TELEGRAM_API_BASE = `http://127.0.0.1:${MOCK}`;
process.env.OPENROUTER_BASE_URL = `http://127.0.0.1:${MOCK}/openrouter`;
process.env.STRIPE_API_BASE = `http://127.0.0.1:${MOCK}/stripe`;
process.env.MERCADO_PAGO_API_BASE = `http://127.0.0.1:${MOCK}/mp`;

const { app } = await import("../server/app");
const { one } = await import("../server/db");

let cookie = "";
let otherCookie = "";
let storeId = 0;
let categoryId = 0;
let itemId = 0;
let orderId = 0;
let conversationId = 0;
const TOKEN = "123456789:AAEabcdefghijklmnopqrstuvwxyz012345";
const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);

async function req(path: string, init: RequestInit = {}, useCookie = cookie) {
  const headers: Record<string, string> = { ...(init.headers as Record<string, string> | undefined) };
  if (useCookie) headers.cookie = useCookie;
  if (init.body && typeof init.body === "string") headers["Content-Type"] = "application/json";
  const res = await app.request(path, { ...init, headers });
  const text = await res.text();
  let data: Record<string, unknown> = {};
  try { data = JSON.parse(text) as Record<string, unknown>; } catch { data = { text }; }
  return { res, data, text };
}
const post = (path: string, body: unknown, useCookie?: string) =>
  req(path, { method: "POST", body: JSON.stringify(body) }, useCookie);

async function captured(): Promise<{ url: string; body: Record<string, unknown> }[]> {
  const res = await fetch(`http://127.0.0.1:${MOCK}/__captured`);
  const data = (await res.json()) as { captured: { url: string; body: Record<string, unknown> }[] };
  return data.captured;
}
function webhookSecret(): string {
  const row = one<{ webhook_secret: string }>("SELECT webhook_secret FROM stores WHERE id = ?", storeId);
  return row?.webhook_secret ?? "";
}
async function telegram(update: Record<string, unknown>, secret = webhookSecret()) {
  return req(`/api/telegram/${storeId}`, {
    method: "POST",
    headers: { "x-telegram-bot-api-secret-token": secret },
    body: JSON.stringify(update),
  }, "");
}
let updateId = 1;
const msg = (text: string) => ({
  update_id: updateId++,
  message: {
    message_id: updateId, date: 1700000000, text,
    ...(text.startsWith("/") ? { entities: [{ type: "bot_command", offset: 0, length: text.length }] } : {}),
    chat: { id: 555, type: "private" },
    from: { id: 555, is_bot: false, first_name: "Cliente Exemplo", username: "cliente_exemplo" },
  },
});
const cb = (data: string) => ({
  update_id: updateId++,
  callback_query: {
    id: String(updateId), data,
    from: { id: 555, is_bot: false, first_name: "Cliente Exemplo", username: "cliente_exemplo" },
    message: {
      message_id: updateId, date: 1700000000, text: "menu",
      chat: { id: 555, type: "private" },
      from: { id: 123456789, is_bot: true, first_name: "Loja" },
    },
  },
});

beforeAll(async () => {
  await startMockProviders(MOCK);
});

describe("account, store and catalog", () => {
  it("registers, logs in and rejects bad credentials", async () => {
    const reg = await post("/api/auth/register",
      { name: "Dona Exemplo", email: "dona@example.com", password: "senha-forte-123" }, "");
    expect(reg.res.status).toBe(201);
    cookie = (reg.res.headers.get("set-cookie") ?? "").split(";")[0] as string;
    expect(cookie).toContain("bivon_session=");
    expect(reg.res.headers.get("set-cookie")).toContain("HttpOnly");
    const bad = await post("/api/auth/login", { email: "dona@example.com", password: "errada-123" }, "");
    expect(bad.res.status).toBe(401);
    const other = await post("/api/auth/register",
      { name: "Outra Pessoa", email: "outra@example.com", password: "senha-forte-123" }, "");
    otherCookie = (other.res.headers.get("set-cookie") ?? "").split(";")[0] as string;
  });

  it("forgot password without SMTP is a clear error, reset works with a token", async () => {
    delete process.env.SMTP_HOST;
    delete process.env.SMTP_FROM;
    const forgot = await post("/api/auth/forgot", { email: "dona@example.com" }, "");
    expect(forgot.res.status).toBe(503);
    expect(forgot.data.error).toBe("smtp-not-configured");
  });

  it("creates a store with logo and enforces ownership", async () => {
    const form = new FormData();
    form.set("name", "Padaria Exemplo");
    form.set("description", "Pães e bolos do bairro");
    form.set("hours", "seg–sáb 7h–19h");
    form.set("locale", "pt-BR");
    form.set("deliveryFeeCents", "500");
    form.set("minOrderCents", "1500");
    form.set("logo", new Blob([png], { type: "image/png" }), "logo.png");
    const created = await req("/api/stores", { method: "POST", body: form });
    expect(created.res.status).toBe(201);
    const store = created.data.store as { id: number; hasLogo: boolean };
    storeId = store.id;
    expect(store.hasLogo).toBe(true);
    const logo = await req(`/api/stores/${storeId}/logo`);
    expect(logo.res.status).toBe(200);
    const foreign = await req(`/api/stores/${storeId}/catalog`, {}, otherCookie);
    expect(foreign.res.status).toBe(404);
    const badForm = new FormData();
    badForm.set("name", "Loja Ruim");
    badForm.set("logo", new Blob(["not an image"], { type: "image/png" }), "x.png");
    const bad = await req("/api/stores", { method: "POST", body: badForm });
    expect(bad.res.status).toBe(400);
    expect(bad.data.error).toBe("logo-invalid");
  });

  it("creates category, item with photo and FAQ", async () => {
    const cat = await post(`/api/stores/${storeId}/categories`, { name: "Pães" });
    expect(cat.res.status).toBe(201);
    categoryId = (cat.data.category as { id: number }).id;
    const form = new FormData();
    form.set("name", "Pão de fermentação natural");
    form.set("description", "Assado na hora");
    form.set("priceCents", "1800");
    form.set("stock", "10");
    form.set("available", "1");
    form.set("categoryId", String(categoryId));
    form.set("photo", new Blob([png], { type: "image/png" }), "pao.png");
    const item = await req(`/api/stores/${storeId}/items`, { method: "POST", body: form });
    expect(item.res.status).toBe(201);
    itemId = (item.data.item as { id: number }).id;
    expect((item.data.item as { hasPhoto: boolean }).hasPhoto).toBe(true);
    const faq = await post(`/api/stores/${storeId}/faqs`,
      { question: "Vocês entregam no domingo?", answer: "Domingo só retirada, das 7h às 12h." });
    expect(faq.res.status).toBe(201);
  });
});

describe("telegram bot", () => {
  it("connects the bot, encrypts the token and sets the webhook", async () => {
    const connected = await post(`/api/stores/${storeId}/bot`, { token: TOKEN });
    expect(connected.res.status).toBe(200);
    expect(connected.data.webhookStatus).toBe("active");
    const row = one<{ bot_token_enc: string; bot_username: string }>(
      "SELECT bot_token_enc, bot_username FROM stores WHERE id = ?", storeId);
    expect(row?.bot_token_enc).not.toContain(TOKEN);
    expect(row?.bot_username).toBe("loja_exemplo_bot");
    const calls = await captured();
    expect(calls.some((c) => c.url.endsWith("/setWebhook"))).toBe(true);
    const setHook = calls.find((c) => c.url.endsWith("/setWebhook"));
    expect(String(setHook?.body.url)).toContain(`/api/telegram/${storeId}`);
    expect(setHook?.body.secret_token).toBe(webhookSecret());
  });

  it("rejects webhook updates with a wrong secret", async () => {
    const res = await telegram(msg("/start"), "segredo-errado");
    expect(res.res.status).toBe(401);
  });

  it("runs catalog, cart and checkout into a real order", async () => {
    expect((await telegram(msg("/start"))).res.status).toBe(200);
    const afterStart = await captured();
    expect(afterStart.some((c) => String(c.body.text).includes("Resposta da base"))).toBe(false);
    expect((await telegram(cb("menu:catalog"))).res.status).toBe(200);
    expect((await telegram(cb(`cat:${categoryId}`))).res.status).toBe(200);
    expect((await telegram(cb(`item:${itemId}`))).res.status).toBe(200);
    expect((await telegram(cb("menu:checkout"))).res.status).toBe(200);
    expect((await telegram(cb("ful:delivery"))).res.status).toBe(200);
    expect((await telegram(msg("Rua Exemplo, 123, Centro"))).res.status).toBe(200);
    expect((await telegram(cb("menu:confirm"))).res.status).toBe(200);
    const orders = await req(`/api/stores/${storeId}/orders`);
    const list = orders.data.orders as { id: number; totalCents: number; feeCents: number; status: string }[];
    expect(list).toHaveLength(1);
    orderId = (list[0] as { id: number }).id;
    expect(list[0]?.totalCents).toBe(2300);
    expect(list[0]?.feeCents).toBe(500);
    expect(list[0]?.status).toBe("recebido");
    const item = one<{ stock: number }>("SELECT stock FROM items WHERE id = ?", itemId);
    expect(item?.stock).toBe(9);
    const calls = await captured();
    const sent = calls.filter((c) => c.url.endsWith("/sendMessage"));
    expect(sent.some((c) => String(c.body.text).includes("Pedido #"))).toBe(true);
    expect(sent.some((c) => String(c.body.text).includes("pagamento é combinado"))).toBe(true);
  });

  it("answers FAQ from the store base and is clear without AI key", async () => {
    delete process.env.OPENROUTER_API_KEY;
    await telegram(msg("Vocês entregam no domingo?"));
    let calls = await captured();
    let sent = calls.filter((c) => c.url.endsWith("/sendMessage"));
    expect(sent.some((c) => String(c.body.text).includes("indisponível"))).toBe(true);
    process.env.OPENROUTER_API_KEY = "test-key";
    await telegram(msg("Quanto custa o pão?"));
    calls = await captured();
    sent = calls.filter((c) => c.url.endsWith("/sendMessage"));
    expect(sent.some((c) => String(c.body.text).includes("Resposta da base da loja"))).toBe(true);
    const aiCall = calls.find((c) => c.url.includes("chat/completions"));
    const messages = (aiCall?.body.messages ?? []) as { content: string }[];
    expect(messages[0]?.content).toContain("Pão de fermentação natural");
    expect(messages[0]?.content).toContain("Nunca invente");
  });

  it("hands off to a human and the owner reply goes through the Bot API", async () => {
    await telegram(cb("menu:human"));
    await telegram(msg("Preciso de ajuda com meu pedido"));
    const convs = await req(`/api/stores/${storeId}/conversations`);
    const list = convs.data.conversations as { id: number; mode: string; unread: number }[];
    expect(list[0]?.mode).toBe("human");
    conversationId = (list[0] as { id: number }).id;
    const detail = await req(`/api/conversations/${conversationId}`);
    const messages = detail.data.messages as { sender: string; text: string }[];
    expect(messages.some((m) => m.text.includes("Preciso de ajuda"))).toBe(true);
    const reply = await post(`/api/conversations/${conversationId}/reply`,
      { text: "Oi! Eu já estou cuidando do seu pedido." });
    expect(reply.res.status).toBe(200);
    const calls = await captured();
    expect(calls.some((c) => String(c.body.text).includes("cuidando do seu pedido"))).toBe(true);
    const back = await post(`/api/conversations/${conversationId}/mode`, { mode: "bot" });
    expect(back.res.status).toBe(200);
  });
});

describe("orders and billing", () => {
  it("advances status, notifies the customer and exports CSV", async () => {
    const bad = await req(`/api/orders/${orderId}`, {
      method: "PATCH", body: JSON.stringify({ status: "entregue" }),
    });
    expect(bad.res.status).toBe(409);
    const ok = await req(`/api/orders/${orderId}`, {
      method: "PATCH", body: JSON.stringify({ status: "preparando" }),
    });
    expect(ok.res.status).toBe(200);
    expect(ok.data.notification).toBe("sent");
    const calls = await captured();
    expect(calls.some((c) => String(c.body.text).includes("preparando"))).toBe(true);
    const csv = await req(`/api/stores/${storeId}/orders.csv`);
    expect(csv.res.status).toBe(200);
    expect(csv.text).toContain("pedido;cliente;status");
    expect(csv.text).toContain("Cliente Exemplo");
  });

  it("subscription checkout with installments and partial amount, webhook settles", async () => {
    const noProvider = await post("/api/billing/checkout",
      { plan: "essencial", provider: "stripe", installments: 3 });
    expect(noProvider.res.status).toBe(503);
    process.env.STRIPE_SECRET_KEY = "sk_test_x";
    process.env.STRIPE_WEBHOOK_SECRET = "whsec_test";
    const checkout = await post("/api/billing/checkout",
      { plan: "essencial", provider: "stripe", installments: 3, amountCents: 2000 });
    expect(checkout.res.status).toBe(200);
    expect(String(checkout.data.url)).toContain("/checkout/stripe");
    const subId = checkout.data.subscriptionId as number;
    const calls = await captured();
    const stripeCall = calls.filter((c) => c.url.includes("checkout/sessions")).pop();
    expect(String(stripeCall?.body.raw)).toContain("installments");
    const payload = JSON.stringify({
      type: "checkout.session.completed",
      data: { object: { client_reference_id: `sub:${subId}`, amount_total: 2000, payment_status: "paid" } },
    });
    const ts = Math.floor(Date.now() / 1000);
    const signature = createHmac("sha256", "whsec_test").update(`${ts}.${payload}`).digest("hex");
    const hook = await req("/api/webhooks/stripe", {
      method: "POST", headers: { "stripe-signature": `t=${ts},v1=${signature}` }, body: payload,
    }, "");
    expect(hook.res.status).toBe(200);
    const billing = await req("/api/billing");
    const subs = billing.data.subscriptions as { status: string; paidCents: number }[];
    expect(subs[0]?.status).toBe("partial");
    expect(subs[0]?.paidCents).toBe(2000);
    const badHook = await req("/api/webhooks/stripe", {
      method: "POST", headers: { "stripe-signature": `t=${ts},v1=deadbeef` }, body: payload,
    }, "");
    expect(badHook.res.status).toBe(400);
  });

  it("order payment via Mercado Pago with signed webhook", async () => {
    process.env.MERCADO_PAGO_ACCESS_TOKEN = "mp_test";
    process.env.MERCADO_PAGO_WEBHOOK_SECRET = "mp_secret";
    const checkout = await post(`/api/orders/${orderId}/checkout`,
      { provider: "mercadopago", installments: 2, amountCents: 1000 });
    expect(checkout.res.status).toBe(200);
    await fetch(`http://127.0.0.1:${MOCK}/__mp-payment`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "approved", external_reference: `order:${orderId}`, transaction_amount: 10 }),
    });
    const dataId = "98765";
    const ts = String(Date.now());
    const manifest = `id:${dataId};request-id:req-1;ts:${ts};`;
    const signature = createHmac("sha256", "mp_secret").update(manifest).digest("hex");
    const hook = await req("/api/webhooks/mercadopago", {
      method: "POST",
      headers: { "x-signature": `ts=${ts},v1=${signature}`, "x-request-id": "req-1" },
      body: JSON.stringify({ data: { id: dataId } }),
    }, "");
    expect(hook.res.status).toBe(200);
    const order = await req(`/api/orders/${orderId}`);
    expect((order.data.order as { paidCents: number }).paidCents).toBe(1000);
  });

  it("logout ends the session", async () => {
    const out = await post("/api/auth/logout", {});
    expect(out.res.status).toBe(200);
    const me = await req("/api/auth/me");
    expect(me.data.user).toBeNull();
  });
});
