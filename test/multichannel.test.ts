import { beforeAll, describe, expect, it } from "vitest";
import { createHmac } from "node:crypto";
// @ts-expect-error plain mjs double
import { startMockProviders } from "../scripts/mock-providers.mjs";

const MOCK = 8898;
const SECRET = "wa-app-secret-for-tests";
const PHONE_A = "100000000000001";
const PHONE_B = "100000000000002";
const TG_TOKEN = "123456789:AAEabcdefghijklmnopqrstuvwxyz012345";
process.env.TELEGRAM_API_BASE = `http://127.0.0.1:${MOCK}`;
process.env.OPENROUTER_BASE_URL = `http://127.0.0.1:${MOCK}/openrouter`;
process.env.OPENROUTER_API_KEY = "test-key";
process.env.WHATSAPP_API_BASE = `http://127.0.0.1:${MOCK}`;
process.env.WHATSAPP_TOKEN = "wa-token-for-tests";
process.env.WHATSAPP_APP_SECRET = SECRET;
process.env.WHATSAPP_VERIFY_TOKEN = "wa-verify-for-tests";
process.env.APP_ENCRYPTION_KEY = "multichannel-encryption-key-32-chars-min";
process.env.APP_URL = "https://loja.example.com";
process.env.BIVON_DB = ":memory:";

const { app } = await import("../server/app");
const { one, db } = await import("../server/db");
const { assertSeedAllowed, seedDemo } = await import("../server/seed");

let cookieA = "";
let cookieB = "";
let storeA = 0;
let storeB = 0;
let catId = 0;
let itemId = 0;
const FROM = "5521999990001";

async function req(path: string, init: RequestInit = {}, cookie = cookieA) {
  const headers: Record<string, string> = { ...(init.headers as Record<string, string> | undefined) };
  if (cookie) headers.cookie = cookie;
  if (init.body && typeof init.body === "string") headers["Content-Type"] = "application/json";
  const res = await app.request(path, { ...init, headers });
  const text = await res.text();
  let data: Record<string, unknown> = {};
  try { data = JSON.parse(text) as Record<string, unknown>; } catch { data = { text }; }
  return { res, data, text };
}
const post = (path: string, body: unknown, cookie?: string) =>
  req(path, { method: "POST", body: JSON.stringify(body) }, cookie);

type Sent = { url: string; body: Record<string, unknown> };
async function captured(): Promise<Sent[]> {
  const res = await fetch(`http://127.0.0.1:${MOCK}/__captured`);
  return ((await res.json()) as { captured: Sent[] }).captured;
}
const reset = () => fetch(`http://127.0.0.1:${MOCK}/__reset`);
const waSent = async (phoneId = PHONE_A) =>
  (await captured()).filter((c) => c.url.endsWith(`/${phoneId}/messages`)).map((c) => c.body);
const interactive = (b: Record<string, unknown>) => b.interactive as {
  type: string; body: { text: string };
  action: { buttons?: { reply: { id: string; title: string } }[]; button?: string; sections?: { rows: { id: string; title: string; description?: string }[] }[] };
};
const rowsOf = (b: Record<string, unknown>) => interactive(b).action.sections?.[0]?.rows ?? [];
const buttonsOf = (b: Record<string, unknown>) => interactive(b).action.buttons ?? [];

let waSeq = 1;
function signed(raw: string): Record<string, string> {
  return { "x-hub-signature-256": `sha256=${createHmac("sha256", SECRET).update(raw).digest("hex")}` };
}
function waBody(phoneId: string, from: string, message: Record<string, unknown>, name = "Cliente Zap") {
  return JSON.stringify({
    object: "whatsapp_business_account",
    entry: [{ id: "waba", changes: [{ field: "messages", value: {
      messaging_product: "whatsapp", metadata: { phone_number_id: phoneId },
      contacts: [{ wa_id: from, profile: { name } }], messages: [{ from, ...message }] } }] }],
  });
}
const waText = (text: string, id = `wamid.in.${waSeq++}`) => ({ id, type: "text", text: { body: text } });
const waAction = (actionId: string, kind: "button_reply" | "list_reply" = "list_reply", id = `wamid.in.${waSeq++}`) =>
  ({ id, type: "interactive", interactive: { type: kind, [kind]: { id: actionId, title: actionId } } });
async function wa(message: Record<string, unknown>, opts: { phone?: string; from?: string; sig?: boolean } = {}) {
  const raw = waBody(opts.phone ?? PHONE_A, opts.from ?? FROM, message);
  return req("/api/whatsapp/webhook", { method: "POST", body: raw, headers: opts.sig === false ? {} : signed(raw) }, "");
}

let tgUpdate = 1;
async function tgSecret(): Promise<string> {
  return one<{ webhook_secret: string }>("SELECT webhook_secret FROM stores WHERE id = ?", storeA)?.webhook_secret ?? "";
}
async function tg(kind: "text" | "cb", value: string, chat = 777) {
  const from = { id: chat, is_bot: false, first_name: "Cliente Gram", username: "cliente_gram" };
  const update = kind === "text"
    ? { update_id: tgUpdate++, message: { message_id: tgUpdate, date: 1, text: value, chat: { id: chat, type: "private" }, from } }
    : { update_id: tgUpdate++, callback_query: { id: String(tgUpdate), data: value, from,
      message: { message_id: tgUpdate, date: 1, text: "m", chat: { id: chat, type: "private" }, from: { id: 1, is_bot: true, first_name: "L" } } } };
  return req(`/api/telegram/${storeA}`, {
    method: "POST", headers: { "x-telegram-bot-api-secret-token": await tgSecret() }, body: JSON.stringify(update),
  }, "");
}
const tgUpdateId = () => tgUpdate - 1;
const tgSent = async () => (await captured()).filter((c) => c.url.endsWith("/sendMessage")).map((c) => c.body);

async function createStore(cookie: string, name: string): Promise<number> {
  const form = new FormData();
  form.set("name", name);
  form.set("locale", "pt-BR");
  form.set("deliveryFeeCents", "500");
  form.set("minOrderCents", "1500");
  const res = await req("/api/stores", { method: "POST", body: form }, cookie);
  return (res.data.store as { id: number }).id;
}
async function addItem(store: number, name: string, priceCents: number, category: number | null, stock = 5) {
  const form = new FormData();
  form.set("name", name);
  form.set("priceCents", String(priceCents));
  form.set("stock", String(stock));
  if (category) form.set("categoryId", String(category));
  const res = await req(`/api/stores/${store}/items`, { method: "POST", body: form });
  return (res.data.item as { id: number }).id;
}
const stockOf = (id: number) => one<{ stock: number }>("SELECT stock FROM items WHERE id = ?", id)?.stock;

beforeAll(async () => {
  await startMockProviders(MOCK);
  const a = await post("/api/auth/register", { name: "Dona A", email: "a@example.com", password: "senha-forte-123" }, "");
  cookieA = (a.res.headers.get("set-cookie") ?? "").split(";")[0] as string;
  const b = await post("/api/auth/register", { name: "Dono B", email: "b@example.com", password: "senha-forte-123" }, "");
  cookieB = (b.res.headers.get("set-cookie") ?? "").split(";")[0] as string;
  storeA = await createStore(cookieA, "Padaria A");
  storeB = await createStore(cookieB, "Loja B");
});

describe("conexão dos canais", () => {
  it("sem as variáveis do WhatsApp a conexão falha de forma visível", async () => {
    const saved = process.env.WHATSAPP_TOKEN;
    delete process.env.WHATSAPP_TOKEN;
    const res = await post(`/api/stores/${storeA}/channels/whatsapp`, { phoneNumberId: PHONE_A });
    process.env.WHATSAPP_TOKEN = saved;
    expect(res.res.status).toBe(503);
    expect(res.data.error).toBe("whatsapp-not-configured");
    const list = await req(`/api/stores/${storeA}/channels`);
    expect(JSON.stringify(list.data)).not.toContain("wa-token-for-tests");
    expect(JSON.stringify(list.data)).not.toContain(SECRET);
  });

  it("conecta o WhatsApp, rejeita número inválido e número de outra loja", async () => {
    const bad = await post(`/api/stores/${storeA}/channels/whatsapp`, { phoneNumberId: "999000" });
    expect(bad.res.status).toBe(400);
    expect(bad.data.error).toBe("whatsapp-rejected");
    const short = await post(`/api/stores/${storeA}/channels/whatsapp`, { phoneNumberId: "abc" });
    expect(short.data.error).toBe("whatsapp-phone-required");
    const ok = await post(`/api/stores/${storeA}/channels/whatsapp`, { phoneNumberId: PHONE_A });
    expect(ok.res.status).toBe(200);
    expect((ok.data.channel as { publicId: string }).publicId).toBe("+55 21 99999-0001");
    const other = await post(`/api/stores/${storeB}/channels/whatsapp`, { phoneNumberId: PHONE_A }, cookieB);
    expect(other.data.error).toBe("whatsapp-number-taken");
    const okB = await post(`/api/stores/${storeB}/channels/whatsapp`, { phoneNumberId: PHONE_B }, cookieB);
    expect(okB.res.status).toBe(200);
  });

  it("conecta o Telegram (opcional) e os dois canais aparecem no painel", async () => {
    const res = await post(`/api/stores/${storeA}/bot`, { token: TG_TOKEN });
    expect(res.res.status).toBe(200);
    const list = await req(`/api/stores/${storeA}/channels`);
    const channels = list.data.channels as { type: string; status: string }[];
    expect(channels.map((c) => `${c.type}:${c.status}`)).toEqual(["whatsapp:connected", "telegram:connected"]);
    expect(list.data.webhookUrl).toBe("https://loja.example.com/api/whatsapp/webhook");
  });

  it("isolamento: outra conta não vê nem altera os canais da loja", async () => {
    expect((await req(`/api/stores/${storeA}/channels`, {}, cookieB)).res.status).toBe(404);
    expect((await post(`/api/stores/${storeA}/channels/whatsapp/pause`, { paused: true }, cookieB)).res.status).toBe(404);
    expect((await req(`/api/stores/${storeA}/conversations`, {}, cookieB)).res.status).toBe(404);
  });
});

describe("webhook do WhatsApp", () => {
  it("verificação GET devolve o desafio só com o token certo", async () => {
    const ok = await req("/api/whatsapp/webhook?hub.mode=subscribe&hub.verify_token=wa-verify-for-tests&hub.challenge=abc123", {}, "");
    expect(ok.res.status).toBe(200);
    expect(ok.text).toBe("abc123");
    const bad = await req("/api/whatsapp/webhook?hub.mode=subscribe&hub.verify_token=errado&hub.challenge=abc123", {}, "");
    expect(bad.res.status).toBe(403);
  });

  it("recusa assinatura inválida ou ausente e não processa nada", async () => {
    await reset();
    const raw = waBody(PHONE_A, FROM, waText("oi"));
    const noSig = await req("/api/whatsapp/webhook", { method: "POST", body: raw }, "");
    expect(noSig.res.status).toBe(401);
    const forged = await req("/api/whatsapp/webhook", {
      method: "POST", body: raw, headers: { "x-hub-signature-256": `sha256=${"0".repeat(64)}` } }, "");
    expect(forged.res.status).toBe(401);
    expect(await waSent()).toHaveLength(0);
    expect(one("SELECT id FROM conversations WHERE store_id = ?", storeA)).toBeUndefined();
  });

  it("primeiro contato abre o menu em lista (4 opções) com o limite de caracteres da API", async () => {
    const res = await wa(waText("oi"));
    expect(res.res.status).toBe(200);
    const sent = await waSent();
    expect(sent).toHaveLength(1);
    const msg = sent[0] as Record<string, unknown>;
    expect(msg.to).toBe(FROM);
    expect(interactive(msg).type).toBe("list");
    expect(rowsOf(msg).map((r) => r.id)).toEqual(["menu:catalog", "menu:order", "menu:help", "menu:human"]);
    expect(rowsOf(msg).every((r) => r.title.length <= 24)).toBe(true);
  });
});

describe("catálogo e FAQ criados no painel chegam aos dois canais", () => {
  it("produto e FAQ novos aparecem no WhatsApp e no Telegram, e a IA recebe o mesmo contexto", async () => {
    const cat = await post(`/api/stores/${storeA}/categories`, { name: "Pães" });
    catId = (cat.data.category as { id: number }).id;
    itemId = await addItem(storeA, "Pão de fermentação natural", 1800, catId, 10);
    await post(`/api/stores/${storeA}/faqs`, { question: "Aceitam encomenda?", answer: "Encomendas com 48 h de antecedência." });
    await reset();

    await wa(waAction("menu:catalog"));
    await wa(waAction(`cat:${catId}`));
    const items = (await waSent()).at(-1) as Record<string, unknown>;
    const row = rowsOf(items).find((r) => r.id === `item:${itemId}`);
    expect(row?.title).toBe("Pão de fermentação natu…");
    expect(row?.title.length).toBe(24);
    expect(row?.description?.replace(/\s/g, " ")).toBe("R$ 18,00");

    await tg("cb", "menu:catalog");
    await tg("cb", `cat:${catId}`);
    const tgItems = (await tgSent()).at(-1) as { reply_markup: { inline_keyboard: { text: string }[][] } };
    expect(tgItems.reply_markup.inline_keyboard.flat().some((b) => b.text.replace(/\s/g, " ") === "Pão de fermentação natural · R$ 18,00")).toBe(true);

    await wa(waText("Vocês aceitam encomenda?"));
    await tg("text", "Vocês aceitam encomenda?");
    const prompts = (await captured()).filter((c) => c.url.includes("chat/completions"))
      .map((c) => (c.body.messages as { content: string }[])[0]?.content ?? "");
    expect(prompts).toHaveLength(2);
    expect(prompts[0]).toContain("no WhatsApp");
    expect(prompts[1]).toContain("no Telegram");
    for (const p of prompts) {
      expect(p).toContain("Encomendas com 48 h de antecedência.");
      expect(p).toContain("Pão de fermentação natural");
    }
  });
});

describe("pedidos nos dois canais", () => {
  let waOrder = 0;
  let tgOrder = 0;
  it("pedido pelo WhatsApp: carrinho, retirada, confirmação e pagamento combinado", async () => {
    await reset();
    await wa(waAction(`item:${itemId}`));
    const afterAdd = (await waSent()).at(-1) as Record<string, unknown>;
    expect(interactive(afterAdd).type).toBe("button");
    expect(buttonsOf(afterAdd).map((b) => b.reply.id)).toEqual([`dec:${itemId}`, `inc:${itemId}`, "menu:cart"]);
    await wa(waAction("menu:checkout"));
    const ful = (await waSent()).at(-1) as Record<string, unknown>;
    expect(buttonsOf(ful).map((b) => b.reply.id)).toEqual(["ful:delivery", "ful:pickup"]);
    await wa(waAction("ful:pickup", "button_reply"));
    await wa(waAction("menu:confirm", "button_reply"));
    const orders = await req(`/api/stores/${storeA}/orders`);
    const list = orders.data.orders as { id: number; channel: string; totalCents: number; customerName: string }[];
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ channel: "whatsapp", totalCents: 1800, customerName: "Cliente Zap" });
    waOrder = (list[0] as { id: number }).id;
    expect(stockOf(itemId)).toBe(9);
    const texts = (await waSent()).map((b) => (b.text as { body: string } | undefined)?.body ?? interactive(b).body.text);
    expect(texts.some((t) => t.includes(`Pedido #${waOrder} recebido`))).toBe(true);
    expect(texts.some((t) => t.includes("pagamento é combinado"))).toBe(true);
  });

  it("webhook duplicado (mesmo id de mensagem) não duplica pedido nem resposta", async () => {
    await reset();
    await wa(waAction(`item:${itemId}`));
    await wa(waAction("menu:checkout"));
    await wa(waAction("ful:pickup", "button_reply"));
    const confirm = waAction("menu:confirm", "button_reply", "wamid.in.confirm-dup");
    const first = await wa(confirm);
    expect(first.data.processed).toBe(1);
    const sentAfterFirst = (await waSent()).length;
    const again = await wa(confirm);
    expect(again.res.status).toBe(200);
    expect(again.data).toMatchObject({ processed: 0, duplicates: 1 });
    expect((await waSent()).length).toBe(sentAfterFirst);
    const list = (await req(`/api/stores/${storeA}/orders`)).data.orders as unknown[];
    expect(list).toHaveLength(2);
    expect(stockOf(itemId)).toBe(8);
  });

  it("pedido pelo Telegram aparece ao lado do WhatsApp; update repetido é ignorado", async () => {
    await tg("cb", `item:${itemId}`);
    await tg("cb", "menu:checkout");
    await tg("cb", "ful:pickup");
    await tg("cb", "menu:confirm");
    const before = ((await req(`/api/stores/${storeA}/orders`)).data.orders as unknown[]).length;
    const raw = JSON.stringify({ update_id: tgUpdateId(), callback_query: { id: "x", data: "menu:confirm",
      from: { id: 777, is_bot: false, first_name: "Cliente Gram" },
      message: { message_id: 1, date: 1, chat: { id: 777, type: "private" }, text: "m" } } });
    const dup = await req(`/api/telegram/${storeA}`, { method: "POST",
      headers: { "x-telegram-bot-api-secret-token": await tgSecret() }, body: raw }, "");
    expect(dup.data.duplicate).toBe(true);
    const all = (await req(`/api/stores/${storeA}/orders`)).data.orders as { id: number; channel: string }[];
    expect(all).toHaveLength(before);
    expect(all.map((o) => o.channel).sort()).toEqual(["telegram", "telegram".replace("telegram", "whatsapp"), "whatsapp"].sort());
    tgOrder = (all.find((o) => o.channel === "telegram") as { id: number }).id;
    const tgOnly = (await req(`/api/stores/${storeA}/orders?channel=telegram`)).data.orders as { channel: string }[];
    expect(tgOnly.every((o) => o.channel === "telegram")).toBe(true);
    expect(tgOnly).toHaveLength(1);
  });

  it("conversas: selo e filtro por canal; mesmo id externo em canais diferentes não se mistura", async () => {
    const all = (await req(`/api/stores/${storeA}/conversations`)).data.conversations as { channel: string; chatId: string }[];
    expect(all.map((c) => c.channel).sort()).toEqual(["telegram", "whatsapp"]);
    const onlyWa = (await req(`/api/stores/${storeA}/conversations?channel=whatsapp`)).data.conversations as { chatId: string }[];
    expect(onlyWa).toHaveLength(1);
    expect(onlyWa[0]?.chatId).toBe(FROM);
    // mesmo chat id usado como telefone no WhatsApp e como chat no Telegram: duas conversas distintas
    await tg("text", "oi", Number(FROM));
    const count = one<{ n: number }>("SELECT COUNT(*) AS n FROM conversations WHERE store_id = ? AND chat_id = ?", storeA, FROM)?.n;
    expect(count).toBe(2);
  });

  it("relatório por canal: conversas, pedidos, receita entregue e conversão", async () => {
    await req(`/api/orders/${waOrder}`, { method: "PATCH", body: JSON.stringify({ status: "preparando" }) });
    await req(`/api/orders/${waOrder}`, { method: "PATCH", body: JSON.stringify({ status: "saiu" }) });
    await req(`/api/orders/${waOrder}`, { method: "PATCH", body: JSON.stringify({ status: "entregue" }) });
    const report = (await req(`/api/stores/${storeA}/report`)).data.byChannel as
      { channel: string; conversations: number; orders: number; deliveredCents: number; conversionPct: number }[];
    const w = report.find((r) => r.channel === "whatsapp");
    const t = report.find((r) => r.channel === "telegram");
    expect(w).toMatchObject({ conversations: 1, orders: 2, deliveredCents: 1800, conversionPct: 100 });
    expect(t?.orders).toBe(1);
    expect(t?.deliveredCents).toBe(0);
    expect(t?.conversations).toBe(2);
    expect(t?.conversionPct).toBe(50);
    const csv = await req(`/api/stores/${storeA}/orders.csv`);
    expect(csv.text).toContain("criado_em;canal");
    expect(csv.text).toMatch(/;whatsapp\n/);
    expect(csv.text).toMatch(/;telegram\n/);
    void tgOrder;
  });

  it("cancelar devolve o estoque: pelo cliente (WhatsApp) e pelo painel (Telegram)", async () => {
    const orders = (await req(`/api/stores/${storeA}/orders`)).data.orders as { id: number; channel: string; status: string }[];
    const waOpen = orders.find((o) => o.channel === "whatsapp" && o.status === "recebido") as { id: number };
    const stockBefore = stockOf(itemId) as number;
    await wa(waAction(`ord:cancel:${waOpen.id}`, "button_reply"));
    expect(stockOf(itemId)).toBe(stockBefore + 1);
    const tgOpen = orders.find((o) => o.channel === "telegram") as { id: number };
    const patched = await req(`/api/orders/${tgOpen.id}`, { method: "PATCH", body: JSON.stringify({ status: "cancelado" }) });
    expect(patched.data.notification).toBe("sent");
    expect(stockOf(itemId)).toBe(stockBefore + 2);
  });
});

describe("pausa por canal, janela de 24 h e falhas visíveis", () => {
  it("canal pausado fecha pedidos só nele; o outro segue vendendo", async () => {
    const paused = await post(`/api/stores/${storeA}/channels/whatsapp/pause`, { paused: true });
    expect((paused.data.channel as { status: string }).status).toBe("paused");
    await reset();
    await wa(waAction(`item:${itemId}`));
    await wa(waAction("menu:checkout"));
    const closed = (await waSent()).at(-1) as Record<string, unknown>;
    expect(interactive(closed).body.text).toContain("pausou os pedidos");
    await tg("cb", `item:${itemId}`);
    await tg("cb", "menu:checkout");
    const tgLast = (await tgSent()).at(-1) as { text: string };
    expect(tgLast.text).not.toContain("pausou os pedidos");
    await post(`/api/stores/${storeA}/channels/whatsapp/pause`, { paused: false });
    expect((await post(`/api/stores/${storeA}/channels/telegram/pause`, { paused: true })).res.status).toBe(200);
    await post(`/api/stores/${storeA}/channels/telegram/pause`, { paused: false });
  });

  it("resposta do dono fora das 24 h falha com aviso; com modelo aprovado envia o template", async () => {
    const conv = one<{ id: number }>("SELECT id FROM conversations WHERE store_id = ? AND channel = 'whatsapp'", storeA) as { id: number };
    db.prepare("UPDATE conversations SET last_inbound_at = ? WHERE id = ?")
      .run(new Date(Date.now() - 30 * 3600_000).toISOString(), conv.id);
    const closed = await post(`/api/conversations/${conv.id}/reply`, { text: "Olá, seu pedido saiu." });
    expect(closed.res.status).toBe(409);
    expect(closed.data.error).toBe("whatsapp-window-closed");
    process.env.WHATSAPP_STATUS_TEMPLATE = "status_pedido";
    await reset();
    const open = await post(`/api/conversations/${conv.id}/reply`, { text: "Olá, seu pedido saiu." });
    delete process.env.WHATSAPP_STATUS_TEMPLATE;
    expect(open.res.status).toBe(200);
    const sent = (await waSent())[0] as { type: string; template: { name: string; language: { code: string } } };
    expect(sent.type).toBe("template");
    expect(sent.template).toMatchObject({ name: "status_pedido", language: { code: "pt_BR" } });
    db.prepare("UPDATE conversations SET last_inbound_at = ? WHERE id = ?").run(new Date().toISOString(), conv.id);
    await reset();
    await post(`/api/conversations/${conv.id}/reply`, { text: "Dentro da janela." });
    expect(((await waSent())[0] as { type: string }).type).toBe("text");
  });

  it("catálogo grande respeita 10 linhas por mensagem no WhatsApp e pagina", async () => {
    const big = await post(`/api/stores/${storeA}/categories`, { name: "Doces" });
    const bigId = (big.data.category as { id: number }).id;
    for (let i = 1; i <= 14; i += 1) await addItem(storeA, `Doce número ${i}`, 500, bigId, 50);
    await reset();
    await wa(waAction(`cat:${bigId}`));
    const page1 = (await waSent()).at(-1) as Record<string, unknown>;
    expect(rowsOf(page1).length).toBeLessThanOrEqual(10);
    expect(rowsOf(page1).map((r) => r.id)).toContain("page:cat:" + bigId + ":1");
    await wa(waAction(`page:cat:${bigId}:2`));
    const page3 = (await waSent()).at(-1) as Record<string, unknown>;
    expect(rowsOf(page3).filter((r) => r.id.startsWith("item:"))).toHaveLength(2);
  });

  it("falha do provedor devolve 502 e libera o reenvio do mesmo evento", async () => {
    const saved = process.env.WHATSAPP_API_BASE;
    process.env.WHATSAPP_API_BASE = "http://127.0.0.1:1";
    const msg = waAction("menu:home", "list_reply", "wamid.in.retry");
    const failed = await wa(msg);
    process.env.WHATSAPP_API_BASE = saved;
    expect(failed.res.status).toBe(502);
    const retry = await wa(msg);
    expect(retry.res.status).toBe(200);
    expect(retry.data.processed).toBe(1);
  });
});

describe("loja B, backup, seed e sessão", () => {
  it("a mesma pessoa falando com outra loja gera conversa separada e pedidos não vazam", async () => {
    const res = await wa(waText("oi"), { phone: PHONE_B });
    expect(res.data.processed).toBe(1);
    const convB = (await req(`/api/stores/${storeB}/conversations`, {}, cookieB)).data.conversations as { chatId: string }[];
    expect(convB).toHaveLength(1);
    expect(convB[0]?.chatId).toBe(FROM);
    const ordersB = (await req(`/api/stores/${storeB}/orders`, {}, cookieB)).data.orders as unknown[];
    expect(ordersB).toHaveLength(0);
    const wrongId = await wa(waText("oi"), { phone: "555555555555" });
    expect(wrongId.data.processed).toBe(0);
  });

  it("backup inclui canal em conversas e pedidos e nunca traz credencial", async () => {
    const backup = await req(`/api/stores/${storeA}/export.json`);
    const data = JSON.parse(backup.text) as {
      store: { channels: { type: string }[] }; orders: { channel: string }[]; conversations: { channel: string }[];
    };
    expect(data.store.channels.map((c) => c.type)).toEqual(["whatsapp", "telegram"]);
    expect(new Set(data.orders.map((o) => o.channel))).toEqual(new Set(["whatsapp", "telegram"]));
    expect(new Set(data.conversations.map((c) => c.channel))).toEqual(new Set(["whatsapp", "telegram"]));
    for (const secret of ["wa-token-for-tests", SECRET, TG_TOKEN]) expect(backup.text).not.toContain(secret);
  });

  it("seed demo é travado em produção e sem a flag", () => {
    expect(() => assertSeedAllowed({ NODE_ENV: "production", BIVON_ALLOW_SEED: "1" })).toThrow("seed-blocked-in-production");
    expect(() => assertSeedAllowed({})).toThrow("seed-needs-BIVON_ALLOW_SEED=1");
    expect(() => seedDemo({ NODE_ENV: "production", BIVON_ALLOW_SEED: "1" })).toThrow();
    const demo = seedDemo({ BIVON_ALLOW_SEED: "1" });
    expect(demo.storeId).toBeGreaterThan(0);
    expect(seedDemo({ BIVON_ALLOW_SEED: "1" }).storeId).toBe(demo.storeId);
  });

  it("relogar mantém canais, conversas e pedidos", async () => {
    await post("/api/auth/logout", {});
    expect((await req(`/api/stores/${storeA}/channels`)).res.status).toBe(401);
    const login = await post("/api/auth/login", { email: "a@example.com", password: "senha-forte-123" }, "");
    const fresh = (login.res.headers.get("set-cookie") ?? "").split(";")[0] as string;
    const me = await req("/api/auth/me", {}, fresh);
    const stores = me.data.stores as { id: number; channels: { whatsapp: string; telegram: string } }[];
    expect(stores.find((s) => s.id === storeA)?.channels).toEqual({ whatsapp: "connected", telegram: "connected" });
    const orders = (await req(`/api/stores/${storeA}/orders`, {}, fresh)).data.orders as unknown[];
    expect(orders.length).toBeGreaterThanOrEqual(3);
  });
});
