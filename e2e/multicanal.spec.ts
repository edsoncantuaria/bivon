import { expect, test } from "@playwright/test";
import { DatabaseSync } from "node:sqlite";
import { whatsappInbound, waAction, waText } from "./whatsapp";

const TOKEN = "123456789:AAEabcdefghijklmnopqrstuvwxyz012345";
const PHONE_ID = "200000000000007";
const FROM = "5521988887777";
let updateId = 4000;
const tgFrom = { id: 321, is_bot: false, first_name: "Cliente Gram", username: "cliente_gram" };
const tgCb = (data: string) => ({
  update_id: updateId++,
  callback_query: { id: String(updateId), data, from: tgFrom,
    message: { message_id: updateId, date: 1700000000, text: "menu", chat: { id: 321, type: "private" },
      from: { id: 123456789, is_bot: true, first_name: "Loja" } } },
});

test("multicanal: conectar WhatsApp pelo painel, pedido nos dois canais, filtro e relatório por canal", async ({ page, request }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Abrir loja no WhatsApp" }).click();
  await page.getByLabel("Nome", { exact: true }).fill("Dona Multicanal");
  await page.getByLabel("E-mail").fill("multicanal-e2e@example.com");
  await page.getByLabel("Senha").fill("senha-forte-123");
  await page.getByRole("button", { name: "Criar conta" }).last().click();
  await page.getByLabel("Nome da loja").fill("Loja Multicanal");
  await page.getByLabel("Taxa de entrega (R$)").fill("5,00");
  await page.getByLabel("Pedido mínimo (R$)").fill("10,00");
  await page.getByRole("button", { name: "Criar loja" }).click();
  await expect(page.getByText("Loja salva.")).toBeVisible();

  // estado vazio guiado: WhatsApp é o primeiro passo pendente
  await page.getByRole("button", { name: /Conversas/ }).first().click();
  await expect(page.getByText("Conectar o WhatsApp")).toBeVisible();

  await page.getByRole("button", { name: /Catálogo/ }).first().click();
  await page.getByRole("button", { name: "Novo item" }).click();
  await page.getByLabel("Nome do item").fill("Café coado");
  await page.getByLabel("Preço (R$)").fill("12,00");
  await page.getByRole("button", { name: "Salvar", exact: true }).click();
  await expect(page.getByText("Item salvo no catálogo.")).toBeVisible();

  // Loja → Canais: WhatsApp primeiro, Telegram opcional depois
  await page.getByRole("button", { name: "Loja", exact: true }).click();
  const channels = page.locator(".channels-card");
  await expect(channels.locator(".channel-block").first()).toContainText("WhatsApp");
  await expect(channels.getByText(/WHATSAPP_TOKEN/)).toHaveCount(0);
  await channels.getByLabel("ID do número (Phone number ID)").fill(PHONE_ID);
  await channels.getByRole("button", { name: "Conectar WhatsApp" }).click();
  await expect(page.getByText("Canal conectado.")).toBeVisible();
  await expect(channels.getByText("+55 21 99999-0001")).toBeVisible();
  await expect(channels.locator(".url-out")).toContainText("/api/whatsapp/webhook");
  await channels.getByLabel("Token do BotFather").fill(TOKEN);
  await channels.getByRole("button", { name: "Conectar bot" }).click();
  await expect(page.getByText("Webhook ativo").first()).toBeVisible();

  const me = await page.evaluate(async () => (await (await fetch("/api/auth/me")).json()) as { stores: { id: number }[] });
  const storeId = (me.stores[0] as { id: number }).id;
  const catalog = await page.evaluate(async (id) =>
    (await (await fetch(`/api/stores/${id}/catalog`)).json()) as { items: { id: number }[] }, storeId);
  const itemId = (catalog.items[0] as { id: number }).id;
  const db = new DatabaseSync("/tmp/bivon-e2e.db", { readOnly: true });
  const secret = (db.prepare("SELECT webhook_secret FROM stores WHERE id = ?").get(storeId) as { webhook_secret: string }).webhook_secret;
  db.close();

  // pedido pelo WhatsApp (assinado) e pelo Telegram
  for (const action of [`item:${itemId}`, "menu:checkout", "ful:pickup", "menu:confirm"]) {
    const res = await whatsappInbound(request, PHONE_ID, FROM, waAction(action));
    expect(res.ok()).toBeTruthy();
  }
  expect((await whatsappInbound(request, PHONE_ID, FROM, waText("oi"))).ok()).toBeTruthy();
  for (const data of [`item:${itemId}`, "menu:checkout", "ful:pickup", "menu:confirm"]) {
    const res = await request.post(`/api/telegram/${storeId}`, {
      headers: { "x-telegram-bot-api-secret-token": secret }, data: tgCb(data) });
    expect(res.ok()).toBeTruthy();
  }
  const forged = await request.post("/api/whatsapp/webhook", {
    headers: { "content-type": "application/json", "x-hub-signature-256": `sha256=${"0".repeat(64)}` },
    data: "{}" });
  expect(forged.status()).toBe(401);

  // inbox unificada com selo por canal e filtro em combobox próprio
  await page.getByRole("button", { name: /Conversas/ }).first().click();
  await expect(page.locator(".conv-item")).toHaveCount(2);
  await expect(page.locator(".conv-item .channel-mark.wa")).toHaveCount(1);
  await page.locator(".conv-rail .picker-btn").click();
  await page.getByRole("option", { name: "Telegram" }).click();
  await expect(page.locator(".conv-item")).toHaveCount(1);
  await expect(page.locator(".conv-item")).toContainText("Cliente Gram");
  await page.locator(".conv-rail .picker-btn").click();
  await page.getByRole("option", { name: "WhatsApp" }).click();
  await expect(page.locator(".conv-item")).toHaveCount(1);
  await expect(page.locator(".conv-item")).toContainText("Cliente Zap");

  // tabela de pedidos com coluna de canal e relatório por canal
  await page.getByRole("button", { name: /Pedidos/ }).first().click();
  await expect(page.locator(".dense-table tbody tr")).toHaveCount(2);
  await expect(page.locator(".dense-table tbody .channel-mark.wa")).toHaveCount(1);
  await page.getByRole("button", { name: "Canal", exact: true }).click();
  await page.getByRole("option", { name: "Telegram" }).click();
  await expect(page.locator(".dense-table tbody tr")).toHaveCount(1);
  await page.getByRole("button", { name: "Relatório" }).click();
  await expect(page.getByRole("heading", { name: "Por canal" })).toBeVisible();
  const rows = page.locator(".channel-report tbody tr");
  await expect(rows).toHaveCount(2);
  await expect(rows.first()).toContainText("WhatsApp");
  await page.getByRole("button", { name: "×" }).click();

  // pausar o canal WhatsApp pelo painel
  await page.getByRole("button", { name: "Loja", exact: true }).click();
  await page.getByRole("switch", { name: "Pausar este canal" }).first().click();
  await expect(page.getByText("Pedidos pausados.")).toBeVisible();
  await expect(page.locator(".channel-block").first().locator(".status-badge").first()).toHaveText("Pausado");

  // mobile 390 sem rolagem horizontal, nas telas novas
  await page.setViewportSize({ width: 390, height: 844 });
  for (const tab of ["Loja", "Conversas", "Pedidos"]) {
    await page.locator(".bottom-bar").getByRole("button", { name: new RegExp(tab) }).click();
    await page.waitForTimeout(200);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, tab).toBeLessThanOrEqual(1);
  }
});

test("landing multicanal: WhatsApp primeiro, prova de interface e idiomas por bandeira", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("WhatsApp e no Telegram");
  const shot = page.locator(".channels-shot img");
  await shot.scrollIntoViewIfNeeded();
  await expect.poll(() => shot.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
  const marks = page.locator(".channel-facts .channel-mark");
  await expect(marks.first()).toContainText("WhatsApp");
  await expect(marks.nth(1)).toContainText("Telegram");
  await expect(page.locator(".site-links")).not.toContainText(/\d/);
  for (const [name, heading] of [["English", /Orders on WhatsApp and Telegram/], ["Español", /Pedidos en WhatsApp y Telegram/]] as const) {
    await page.getByRole("button", { name: /Idioma|Language|Idioma/ }).first().click();
    await page.getByRole("option", { name }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(heading);
  }
});
