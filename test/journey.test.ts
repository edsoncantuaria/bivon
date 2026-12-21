import { beforeAll, describe, expect, it } from "vitest";
// @ts-expect-error plain mjs double
import { startMockProviders } from "../scripts/mock-providers.mjs";

// Jornada entre telas: o que é criado num lugar precisa aparecer e funcionar nos outros.
const MOCK = 8887;
process.env.TELEGRAM_API_BASE = `http://127.0.0.1:${MOCK}`;
process.env.OPENROUTER_BASE_URL = `http://127.0.0.1:${MOCK}/openrouter`;
process.env.OPENROUTER_API_KEY = "journey-key";

const { app } = await import("../server/app");
const { productionWarnings } = await import("../server/env");

const TOKEN = "123456789:AAEabcdefghijklmnopqrstuvwxyz012345";
const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
let cookie = "";
let otherCookie = "";
let storeId = 0;
let catId = 0;
let itemId = 0;
let updateId = 1;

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
  return ((await res.json()) as { captured: { url: string; body: Record<string, unknown> }[] }).captured;
}
async function sentTexts(): Promise<string[]> {
  return (await captured()).filter((c) => c.url.endsWith("/sendMessage")).map((c) => String(c.body.text));
}
async function telegram(update: Record<string, unknown>) {
  const { one } = await import("../server/db");
  const row = one<{ webhook_secret: string }>("SELECT webhook_secret FROM stores WHERE id = ?", storeId);
  return req(`/api/telegram/${storeId}`, {
    method: "POST", headers: { "x-telegram-bot-api-secret-token": row?.webhook_secret ?? "" },
    body: JSON.stringify(update),
  }, "");
}
const from = { id: 901, is_bot: false, first_name: "Cliente Jornada", username: "cliente_jornada" };
const msg = (text: string) => ({
  update_id: updateId++,
  message: {
    message_id: updateId, date: 1700000000, text,
    ...(text.startsWith("/") ? { entities: [{ type: "bot_command", offset: 0, length: text.length }] } : {}),
    chat: { id: 901, type: "private" }, from,
  },
});
const cb = (data: string) => ({
  update_id: updateId++,
  callback_query: {
    id: String(updateId), data, from,
    message: { message_id: updateId, date: 1700000000, text: "menu", chat: { id: 901, type: "private" },
      from: { id: 123456789, is_bot: true, first_name: "Loja" } },
  },
});
async function buy(): Promise<void> {
  await telegram(cb("menu:catalog"));
  await telegram(cb(`cat:${catId}`));
  await telegram(cb(`item:${itemId}`));
  await telegram(cb("menu:checkout"));
  await telegram(cb("ful:pickup"));
  await telegram(cb("menu:confirm"));
}
const counters = async () => (await req(`/api/stores/${storeId}/counters`)).data as Record<string, number>;
const cookieOf = (res: Response) => (res.headers.get("set-cookie") ?? "").split(";")[0] as string;

beforeAll(async () => { await startMockProviders(MOCK); });

describe("dado criado no fluxo aparece nas outras telas", () => {
  it("conta nova começa vazia e guiada: sem loja, sem contadores", async () => {
    const reg = await post("/api/auth/register",
      { name: "Dona Jornada", email: "jornada@example.com", password: "senha-forte-123" }, "");
    cookie = cookieOf(reg.res);
    const me = await req("/api/auth/me");
    expect(me.data.stores).toEqual([]);
    const other = await post("/api/auth/register",
      { name: "Outro Lojista", email: "outro-lojista@example.com", password: "senha-forte-123" }, "");
    otherCookie = cookieOf(other.res);
  });

  it("loja, categoria, item com foto e FAQ criados pelo painel chegam ao bot", async () => {
    const form = new FormData();
    form.set("name", "Loja Jornada");
    form.set("minOrderCents", "1000");
    const created = await req("/api/stores", { method: "POST", body: form });
    storeId = (created.data.store as { id: number }).id;
    expect(await counters()).toMatchObject({ items: 0, faqs: 0, orders: 0, unread: 0 });
    catId = ((await post(`/api/stores/${storeId}/categories`, { name: "Cafés" })).data.category as { id: number }).id;
    const item = new FormData();
    item.set("name", "Café coado"); item.set("priceCents", "1200"); item.set("stock", "5");
    item.set("categoryId", String(catId)); item.set("photo", new Blob([png], { type: "image/png" }), "c.png");
    itemId = ((await req(`/api/stores/${storeId}/items`, { method: "POST", body: item })).data.item as { id: number }).id;
    await post(`/api/stores/${storeId}/faqs`, { question: "Tem açúcar mascavo?", answer: "Temos, sem custo extra." });
    expect(await counters()).toMatchObject({ items: 1, faqs: 1 });
    expect((await post(`/api/stores/${storeId}/bot`, { token: TOKEN })).res.status).toBe(200);
    await telegram(cb("menu:catalog"));
    const catalog = (await captured()).filter((c) => c.url.endsWith("/sendMessage")).pop();
    expect(JSON.stringify(catalog?.body.reply_markup)).toContain("Cafés");
    await telegram(msg("Tem açúcar mascavo?"));
    const ai = (await captured()).find((c) => c.url.includes("chat/completions"));
    const system = ((ai?.body.messages ?? []) as { content: string }[])[0]?.content ?? "";
    expect(system).toContain("Tem açúcar mascavo?");
    expect(system).toContain("Café coado");
  });

  it("pedido criado no bot aparece em conversas, pedidos, contadores e relatório", async () => {
    await buy();
    const orders = (await req(`/api/stores/${storeId}/orders`)).data.orders as { id: number; conversationId: number }[];
    expect(orders).toHaveLength(1);
    const conv = await req(`/api/conversations/${orders[0]?.conversationId}`);
    expect((conv.data.orders as { id: number }[])[0]?.id).toBe(orders[0]?.id);
    expect(await counters()).toMatchObject({ newOrders: 1, orders: 1, conversations: 1 });
    const report = (await req(`/api/stores/${storeId}/report`)).data as {
      byStatus: Record<string, number>; openCents: number; topItems: { name: string; qty: number }[];
    };
    expect(report.byStatus.recebido).toBe(1);
    expect(report.openCents).toBe(1200);
    expect(report.topItems[0]).toEqual({ name: "Café coado", qty: 1 });
  });

  it("cliente cancela pelo bot enquanto recebido: estoque volta e o painel enxerga", async () => {
    const order = ((await req(`/api/stores/${storeId}/orders`)).data.orders as { id: number }[])[0] as { id: number };
    const { one } = await import("../server/db");
    expect(one<{ stock: number }>("SELECT stock FROM items WHERE id = ?", itemId)?.stock).toBe(4);
    await telegram(cb(`ord:cancel:${order.id}`));
    expect(one<{ stock: number }>("SELECT stock FROM items WHERE id = ?", itemId)?.stock).toBe(5);
    const after = (await req(`/api/orders/${order.id}`)).data.order as { status: string };
    expect(after.status).toBe("cancelado");
    expect((await sentTexts()).some((t) => t.includes("cancelado. Os itens voltaram"))).toBe(true);
    expect(await counters()).toMatchObject({ newOrders: 0 });
    const report = (await req(`/api/stores/${storeId}/report`)).data as { byStatus: Record<string, number>; topItems: unknown[] };
    expect(report.byStatus.cancelado).toBe(1);
    expect(report.topItems).toEqual([]);
  });

  it("cliente não cancela sozinho pedido que já está em preparo", async () => {
    await buy();
    const orders = (await req(`/api/stores/${storeId}/orders`)).data.orders as { id: number }[];
    const open = orders[0] as { id: number };
    await req(`/api/orders/${open.id}`, { method: "PATCH", body: JSON.stringify({ status: "preparando" }) });
    await telegram(cb(`ord:cancel:${open.id}`));
    expect(((await req(`/api/orders/${open.id}`)).data.order as { status: string }).status).toBe("preparando");
    expect((await sentTexts()).some((t) => t.includes("já está em preparo"))).toBe(true);
  });
});

describe("ciclo de vida da loja", () => {
  it("pausar bloqueia pedidos novos, retomar libera", async () => {
    const paused = await post(`/api/stores/${storeId}/pause`, { paused: true });
    expect((paused.data.store as { paused: boolean }).paused).toBe(true);
    const before = ((await req(`/api/stores/${storeId}/orders`)).data.orders as unknown[]).length;
    await buy();
    expect(((await req(`/api/stores/${storeId}/orders`)).data.orders as unknown[]).length).toBe(before);
    expect((await sentTexts()).some((t) => t.includes("pausou os pedidos"))).toBe(true);
    await post(`/api/stores/${storeId}/pause`, { paused: false });
    await buy();
    expect(((await req(`/api/stores/${storeId}/orders`)).data.orders as unknown[]).length).toBe(before + 1);
  });

  it("concluir o pedido soma na receita entregue", async () => {
    const orders = (await req(`/api/stores/${storeId}/orders`)).data.orders as { id: number; status: string }[];
    const preparing = orders.find((o) => o.status === "preparando") as { id: number };
    for (const status of ["saiu", "entregue"]) {
      expect((await req(`/api/orders/${preparing.id}`, { method: "PATCH", body: JSON.stringify({ status }) })).res.status).toBe(200);
    }
    const report = (await req(`/api/stores/${storeId}/report`)).data as { deliveredCents: number };
    expect(report.deliveredCents).toBe(1200);
  });

  it("apagar categoria mantém o item disponível no bot, sem categoria", async () => {
    expect((await req(`/api/categories/${catId}`, { method: "DELETE" })).res.status).toBe(200);
    await telegram(cb("menu:catalog"));
    const last = (await captured()).filter((c) => c.url.endsWith("/sendMessage")).pop();
    expect(JSON.stringify(last?.body.reply_markup)).toContain("Café coado");
  });
});

describe("backup, isolamento e sessão", () => {
  it("export.json leva catálogo, FAQ, pedidos e conversas, nunca o token", async () => {
    const out = await req(`/api/stores/${storeId}/export.json`);
    expect(out.res.status).toBe(200);
    expect(out.res.headers.get("content-disposition")).toContain("bivon-loja.json");
    const backup = JSON.parse(out.text) as {
      items: { name: string; photo: string | null }[]; faqs: unknown[]; orders: unknown[];
      conversations: { messages: unknown[] }[];
    };
    expect(backup.items[0]?.name).toBe("Café coado");
    expect(backup.items[0]?.photo?.startsWith("data:image/png;base64,")).toBe(true);
    expect(backup.faqs).toHaveLength(1);
    expect(backup.orders.length).toBeGreaterThanOrEqual(3);
    expect(backup.conversations[0]?.messages.length).toBeGreaterThan(5);
    expect(out.text).not.toContain(TOKEN);
    expect(out.text).not.toContain("webhook_secret");
  });

  it("outra conta não lê nem altera nada desta loja", async () => {
    for (const path of ["counters", "report", "export.json", "orders", "catalog", "conversations"]) {
      expect((await req(`/api/stores/${storeId}/${path}`, {}, otherCookie)).res.status).toBe(404);
    }
    expect((await post(`/api/stores/${storeId}/pause`, { paused: true }, otherCookie)).res.status).toBe(404);
    expect(((await req(`/api/stores/${storeId}/orders`)).res.status)).toBe(200);
  });

  it("sair e entrar de novo mantém loja, pedidos e pausa", async () => {
    await post("/api/auth/logout", {});
    const login = await post("/api/auth/login", { email: "jornada@example.com", password: "senha-forte-123" }, "");
    const fresh = cookieOf(login.res);
    const me = await req("/api/auth/me", {}, fresh);
    expect((me.data.stores as { id: number; paused: boolean }[])[0]).toMatchObject({ id: storeId, paused: false });
    expect(((await req(`/api/stores/${storeId}/orders`, {}, fresh)).data.orders as unknown[]).length).toBeGreaterThan(2);
  });

  it("sem sessão os endpoints novos respondem 401", async () => {
    for (const path of ["counters", "report", "export.json"]) {
      expect((await req(`/api/stores/${storeId}/${path}`, {}, "")).res.status).toBe(401);
    }
  });
});

describe("env de produção", () => {
  it("avisa de https, chave curta, dublês e SMTP ausente", () => {
    const bad = productionWarnings({
      APP_URL: "http://loja.example.com", APP_ENCRYPTION_KEY: "curta",
      TELEGRAM_API_BASE: "http://127.0.0.1:9", STRIPE_API_BASE: "http://127.0.0.1:9",
    });
    expect(bad.join("\n")).toMatch(/https/);
    expect(bad.join("\n")).toMatch(/APP_ENCRYPTION_KEY/);
    expect(bad.join("\n")).toMatch(/TELEGRAM_API_BASE/);
    expect(bad.join("\n")).toMatch(/STRIPE_API_BASE/);
    expect(bad.join("\n")).toMatch(/SMTP_HOST/);
  });
  it("instalação correta não gera aviso", () => {
    expect(productionWarnings({
      APP_URL: "https://loja.example.com", APP_ENCRYPTION_KEY: "x".repeat(40), SMTP_HOST: "smtp.example.com",
    })).toEqual([]);
  });
});
