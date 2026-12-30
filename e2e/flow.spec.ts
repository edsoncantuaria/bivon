import { expect, test, type APIRequestContext } from "@playwright/test";
import { DatabaseSync } from "node:sqlite";

const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
const TOKEN = "123456789:AAEabcdefghijklmnopqrstuvwxyz012345";
let updateId = 100;
function msg(text: string) {
  return {
    update_id: updateId++,
    message: {
      message_id: updateId, date: 1700000000, text,
    ...(text.startsWith("/") ? { entities: [{ type: "bot_command", offset: 0, length: text.length }] } : {}),
      chat: { id: 777, type: "private" },
      from: { id: 777, is_bot: false, first_name: "Cliente Exemplo", username: "cliente_exemplo" },
    },
  };
}
function cb(data: string) {
  return {
    update_id: updateId++,
    callback_query: {
      id: String(updateId), data,
      from: { id: 777, is_bot: false, first_name: "Cliente Exemplo", username: "cliente_exemplo" },
      message: {
        message_id: updateId, date: 1700000000, text: "menu",
        chat: { id: 777, type: "private" },
        from: { id: 123456789, is_bot: true, first_name: "Loja" },
      },
    },
  };
}
async function telegram(request: APIRequestContext, storeId: number, secret: string, update: unknown) {
  const res = await request.post(`/api/telegram/${storeId}`, {
    headers: { "x-telegram-bot-api-secret-token": secret },
    data: update as Record<string, unknown>,
  });
  expect(res.ok()).toBeTruthy();
}

test("complete flow: account, store, catalog, bot order, handoff, status, billing", async ({ page, request }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: /Pedido no WhatsApp e no Telegram/ })).toBeVisible();
  await page.getByRole("button", { name: "Abrir loja no WhatsApp" }).click();
  await page.getByLabel("Nome").fill("Dona Exemplo");
  await page.getByLabel("E-mail").fill("e2e@example.com");
  await page.getByLabel("Senha").fill("senha-forte-123");
  await page.getByRole("button", { name: "Criar conta" }).last().click();

  await expect(page.getByRole("heading", { name: "Criar a loja" })).toBeVisible();
  await page.locator('input[type="file"]').first().setInputFiles(
    { name: "logo.png", mimeType: "image/png", buffer: png });
  await page.getByLabel("Nome da loja").fill("Padaria Exemplo");
  await page.getByLabel("Horário de funcionamento").fill("seg–sáb 7h–19h");
  await page.getByLabel("Taxa de entrega (R$)").fill("5,00");
  await page.getByLabel("Pedido mínimo (R$)").fill("15,00");
  await page.getByRole("button", { name: "Criar loja" }).click();
  await expect(page.getByText("Loja salva.")).toBeVisible();

  await page.getByRole("button", { name: /Catálogo/ }).first().click();
  await page.getByLabel("Nome da categoria").fill("Pães");
  await page.getByRole("button", { name: "Nova categoria" }).click();
  await expect(page.getByText("Categoria salva.")).toBeVisible();
  await page.getByRole("button", { name: "Novo item" }).click();
  await page.locator('.modal input[type="file"]').setInputFiles(
    { name: "pao.png", mimeType: "image/png", buffer: png });
  await page.getByLabel("Nome do item").fill("Pão de fermentação natural");
  await page.getByLabel("Preço (R$)").fill("18,00");
  await page.getByLabel("Estoque (-1 = sem controle)").fill("10");
  await page.locator(".modal .picker-btn").click();
  await page.getByRole("option", { name: "Pães" }).click();
  await page.getByRole("button", { name: "Salvar", exact: true }).click();
  await expect(page.getByText("Item salvo no catálogo.")).toBeVisible();
  await expect(page.getByText("Pão de fermentação natural")).toBeVisible();

  await page.getByRole("button", { name: /Loja/ }).first().click();
  await page.getByLabel("Token do BotFather").fill(TOKEN);
  await page.getByRole("button", { name: "Conectar bot" }).click();
  await expect(page.locator(".toast", { hasText: "Bot conectado" })).toBeVisible();
  await expect(page.getByText("Webhook ativo")).toBeVisible();

  const me = await page.evaluate(async () => {
    const res = await fetch("/api/auth/me");
    return res.json() as Promise<{ stores: { id: number }[] }>;
  });
  const storeId = (me.stores[0] as { id: number }).id;
  const catalog = await page.evaluate(async (id) => {
    const res = await fetch(`/api/stores/${id}/catalog`);
    return res.json() as Promise<{ categories: { id: number }[]; items: { id: number }[] }>;
  }, storeId);
  const db = new DatabaseSync("/tmp/bivon-e2e.db", { readOnly: true });
  const row = db.prepare("SELECT webhook_secret FROM stores WHERE id = ?").get(storeId) as
    { webhook_secret: string };
  db.close();
  const secret = row.webhook_secret;

  await telegram(request, storeId, secret, msg("/start"));
  await telegram(request, storeId, secret, cb("menu:catalog"));
  await telegram(request, storeId, secret, cb(`cat:${(catalog.categories[0] as { id: number }).id}`));
  await telegram(request, storeId, secret, cb(`item:${(catalog.items[0] as { id: number }).id}`));
  await telegram(request, storeId, secret, cb("menu:checkout"));
  await telegram(request, storeId, secret, cb("ful:delivery"));
  await telegram(request, storeId, secret, msg("Rua Exemplo, 123, Centro"));
  await telegram(request, storeId, secret, cb("menu:confirm"));
  await telegram(request, storeId, secret, cb("menu:human"));
  await telegram(request, storeId, secret, msg("Preciso de ajuda com meu pedido"));

  await page.getByRole("button", { name: /Conversas/ }).first().click();
  await expect(page.getByText("Cliente Exemplo").first()).toBeVisible();
  await page.getByRole("button", { name: /Ver pedido/ }).click();
  await expect(page.getByText("Pedidos desta conversa")).toBeVisible();
  await expect(page.getByText("Pedido #1", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Fechar" }).click();
  await expect(page.getByText("Atendimento humano").first()).toBeVisible();
  await page.getByPlaceholder(/Responder aqui/).fill("Oi! Eu já estou cuidando do seu pedido.");
  await page.getByRole("button", { name: "Enviar resposta" }).click();
  await expect(page.getByText("Resposta enviada.")).toBeVisible();

  await page.getByRole("button", { name: /Pedidos/ }).first().click();
  await expect(page.getByText("Recebido").first()).toBeVisible();
  await page.getByRole("button", { name: "Começar a preparar" }).click();
  await expect(page.getByText("Cliente avisado pelo canal da conversa.")).toBeVisible();
  await expect(page.getByText("Preparando").first()).toBeVisible();

  // Cobrança vive no menu da conta, fora das abas operacionais
  await expect(page.locator(".tabs, .bottom-bar").getByRole("button", { name: /Cobrança/ })).toHaveCount(0);
  const account = page.getByRole("button", { name: /Conta:/ });
  await account.click();
  await expect(account).toHaveAttribute("aria-expanded", "true");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(0);
  await expect(account).toBeFocused();
  await account.press("Enter");
  await page.getByRole("menuitem", { name: "Cobrança" }).click();
  await expect(page.locator('.tabs [aria-current="page"]')).toHaveCount(0);
  await expect(page.getByText("Assinatura e recebimentos")).toBeVisible();
  await page.getByRole("button", { name: "Assinar este plano" }).first().click();
  const popupPromise = page.waitForEvent("popup");
  await page.getByRole("button", { name: "Assinar este plano" }).last().click();
  const popup = await popupPromise;
  await expect(popup.getByText("checkout")).toBeVisible();
  await popup.close();

  for (const width of [390, 768, 1024, 1180, 1366, 1440]) {
    await page.setViewportSize({ width, height: width < 800 ? 844 : 900 });
    await page.waitForTimeout(250);
    const overflow = await page.evaluate(() =>
      document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, `overflow at ${width}`).toBeLessThanOrEqual(1);
    // colapso das abas: ícones puros na faixa intermediária, rótulos no desktop, barra inferior no mobile
    if (width === 1024 || width === 1180) {
      await expect(page.locator(".tabs .tab-label").first()).toBeHidden();
      await expect(page.locator(".tabs .tab").first()).toBeVisible();
    } else if (width === 1366 || width === 1440) {
      await expect(page.locator(".tabs .tab-label").first()).toBeVisible();
      await expect(page.locator(".bottom-bar")).toBeHidden();
    } else {
      await expect(page.locator(".bottom-bar")).toBeVisible();
    }
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator(".bottom-bar")).toBeVisible();
  await page.locator(".bottom-bar").getByRole("button", { name: /Conversas/ }).click();
  await expect(page.getByText("Cliente Exemplo").first()).toBeVisible();
  await page.getByRole("button", { name: /Conta:/ }).click();
  await page.getByRole("menuitem", { name: "Cobrança" }).click();
  await expect(page.getByText("Assinatura e recebimentos")).toBeVisible();
});
