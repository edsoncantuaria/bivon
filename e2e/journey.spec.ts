import { expect, test } from "@playwright/test";
import { DatabaseSync } from "node:sqlite";

const TOKEN = "123456789:AAEabcdefghijklmnopqrstuvwxyz012345";
let updateId = 9000;
const from = { id: 888, is_bot: false, first_name: "Cliente Jornada", username: "cliente_j" };
const cb = (data: string) => ({
  update_id: updateId++,
  callback_query: { id: String(updateId), data, from,
    message: { message_id: updateId, date: 1700000000, text: "menu", chat: { id: 888, type: "private" },
      from: { id: 123456789, is_bot: true, first_name: "Loja" } } },
});

test("landing: a prova aplica mínimo e taxa e o painel avança o status", async ({ page }) => {
  await page.goto("/");
  const confirm = page.getByRole("button", { name: "Confirmar pedido — exemplo" });
  await expect(confirm).toBeDisabled();
  await page.getByRole("button", { name: "Café coado +" }).click();
  await expect(page.getByText(/Faltam R\$\s*8,00/)).toBeVisible();
  await page.getByRole("button", { name: "Pão de queijo +" }).click();
  await expect(page.getByText("Mínimo atingido")).toBeVisible();
  await expect(page.locator(".plate-total .money")).toHaveText(/26,00/);
  await page.getByRole("button", { name: "Retirada" }).click();
  await expect(page.locator(".plate-total .money")).toHaveText(/21,00/);
  await confirm.click();
  await page.getByRole("button", { name: "Avançar status" }).click();
  await expect(page.locator(".plate .stage[aria-label='Preparando']")).toHaveCount(1);
  await page.getByRole("button", { name: "Avançar status" }).click();
  await page.getByRole("button", { name: "Avançar status" }).click();
  await expect(page.getByRole("button", { name: "Novo pedido de exemplo" })).toBeVisible();
});

test("landing com reduced-motion mostra o painel pronto, sem animar", async ({ browser }) => {
  const ctx = await browser.newContext({ reducedMotion: "reduce" });
  const page = await ctx.newPage();
  await page.goto("/");
  await expect(page.locator(".board .stage")).toHaveCount(4);
  await expect(page.locator(".board .stage[aria-label='Saiu para entrega']")).toHaveCount(1);
  await page.waitForTimeout(3200);
  await expect(page.locator(".board .stage[aria-label='Saiu para entrega']")).toHaveCount(1);
  await expect(page.locator(".board .stage[aria-label='Entregue']")).toHaveCount(0);
  const hidden = await page.locator(".hero-board").evaluate((el) => getComputedStyle(el).opacity);
  expect(hidden).toBe("1");
  await ctx.close();
});

test("idiomas: seletor por bandeira troca landing e app, sem nome escrito", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /Idioma/ }).first().click();
  await page.getByRole("option", { name: "English" }).click();
  await expect(page.getByRole("heading", { name: /Orders on WhatsApp and Telegram/ })).toBeVisible();
  await page.getByRole("button", { name: /Language/ }).first().click();
  await page.getByRole("option", { name: "Español" }).click();
  await expect(page.getByRole("heading", { name: /Pedidos en WhatsApp y Telegram/ })).toBeVisible();
});

test("jornada: conta nova guiada, pausar, relatório, cancelar com modal, backup e relogar", async ({ page, request }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Abrir loja no WhatsApp" }).click();
  await page.getByLabel("Nome").fill("Dona Jornada");
  await page.getByLabel("E-mail").fill("jornada-e2e@example.com");
  await page.getByLabel("Senha").fill("senha-forte-123");
  await page.getByRole("button", { name: "Criar conta" }).last().click();
  await page.getByLabel("Nome da loja").fill("Loja Jornada");
  await page.getByLabel("Pedido mínimo (R$)").fill("5,00");
  await page.getByRole("button", { name: "Criar loja" }).click();
  await expect(page.getByText("Loja salva.")).toBeVisible();

  // estado vazio guiado na tela de conversas
  await page.getByRole("button", { name: /Conversas/ }).first().click();
  await expect(page.getByText("Passo a passo da loja")).toBeVisible();
  await expect(page.getByText("Conectar o WhatsApp")).toBeVisible();

  await page.getByRole("button", { name: /Catálogo/ }).first().click();
  await page.getByRole("button", { name: "Novo item" }).click();
  await page.getByLabel("Nome do item").fill("Café coado");
  await page.getByLabel("Preço (R$)").fill("12,00");
  await page.getByRole("button", { name: "Salvar", exact: true }).click();
  await expect(page.getByText("Item salvo no catálogo.")).toBeVisible();

  // editar o item criado
  await page.getByRole("button", { name: "Editar" }).first().click();
  await page.getByLabel("Preço (R$)").fill("13,00");
  await page.getByRole("button", { name: "Salvar", exact: true }).click();
  await expect(page.locator(".dense-table tbody")).toContainText("13,00");

  await page.getByRole("button", { name: "Loja", exact: true }).click();
  await page.getByLabel("Token do BotFather").fill(TOKEN);
  await page.getByRole("button", { name: "Conectar bot" }).click();
  await expect(page.getByText("Webhook ativo")).toBeVisible();

  const me = await page.evaluate(async () => (await (await fetch("/api/auth/me")).json()) as { stores: { id: number }[] });
  const storeId = (me.stores[0] as { id: number }).id;
  const catalog = await page.evaluate(async (id) =>
    (await (await fetch(`/api/stores/${id}/catalog`)).json()) as { items: { id: number }[] }, storeId);
  const db = new DatabaseSync("/tmp/bivon-e2e.db", { readOnly: true });
  const secret = (db.prepare("SELECT webhook_secret FROM stores WHERE id = ?").get(storeId) as { webhook_secret: string }).webhook_secret;
  db.close();
  const send = async (data: string) => {
    const res = await request.post(`/api/telegram/${storeId}`, {
      headers: { "x-telegram-bot-api-secret-token": secret }, data: cb(data) });
    expect(res.ok()).toBeTruthy();
  };
  const buy = async () => {
    await send(`item:${(catalog.items[0] as { id: number }).id}`);
    await send("menu:checkout"); await send("ful:pickup"); await send("menu:confirm");
  };

  // pausar: o pedido do bot não entra
  await page.getByRole("switch", { name: "Pausar pedidos" }).click();
  await expect(page.getByText("Pedidos pausados: o catálogo segue aberto")).toBeVisible();
  await buy();
  await page.getByRole("button", { name: /Pedidos/ }).first().click();
  await expect(page.getByText("Nenhum pedido ainda.")).toBeVisible();

  // retomar: o pedido aparece na tabela, o ponto de atenção acende na aba e a ficha abre
  await page.getByRole("button", { name: "Loja", exact: true }).click();
  await page.getByRole("switch", { name: "Retomar pedidos" }).click();
  await expect(page.getByText("Pedidos retomados.")).toBeVisible();
  await buy();
  await page.getByRole("button", { name: /Pedidos/ }).first().click();
  await expect(page.locator(".dense-table tbody tr")).toHaveCount(1);
  // navegação sem número: ponto de atenção visível e nenhum dígito nas abas
  await expect(page.locator(".tabs .attention").first()).toBeVisible();
  await expect(page.locator(".tabs")).not.toContainText(/\d/);
  const pedidosTab = page.locator(".tabs .tab", { hasText: "Pedidos" });
  await expect(pedidosTab).toHaveAttribute("aria-label", "Pedidos · pedidos novos");
  await expect(page.locator(".bottom-bar .attention").first()).toBeAttached();

  // editar o pedido: nota interna salva e persiste
  await page.getByLabel("Nota interna do pedido").fill("Sem açúcar");
  await page.getByLabel("Nota interna do pedido").press("Tab");
  await expect(page.locator(".toast", { hasText: "Status atualizado." })).toBeVisible();

  // falha de rede não desloga: erro com nova tentativa
  await page.route("**/api/stores/*/orders*", (route) => route.abort());
  await page.getByRole("button", { name: /Catálogo/ }).first().click();
  await page.getByRole("button", { name: /Pedidos/ }).first().click();
  await expect(page.getByRole("alert")).toContainText("Sem conexão com o servidor");
  await page.unroute("**/api/stores/*/orders*");
  await page.getByRole("button", { name: "Tentar de novo" }).click();
  await expect(page.locator(".dense-table tbody tr")).toHaveCount(1);
  await expect(page.getByLabel("Nota interna do pedido")).toHaveValue("Sem açúcar");

  // relatório sob demanda
  await page.getByRole("button", { name: "Relatório" }).click();
  await expect(page.getByText("Mais pedidos")).toBeVisible();
  await page.getByRole("button", { name: "×" }).click();

  // cancelar pede confirmação própria; manter não cancela
  await page.getByRole("button", { name: "Cancelar pedido" }).click();
  await expect(page.getByRole("dialog", { name: "Cancelar este pedido?" })).toBeVisible();
  await page.getByRole("button", { name: "Manter pedido" }).click();
  await expect(page.locator(".ticket .stage[aria-label='Recebido']")).toHaveCount(1);
  await page.getByRole("button", { name: "Cancelar pedido" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Cancelar pedido" }).click();
  await expect(page.locator(".ticket .stage[aria-label='Cancelado']")).toHaveCount(1);

  // backup baixa JSON sem token
  const backup = await page.evaluate(async (id) => (await fetch(`/api/stores/${id}/export.json`)).text(), storeId);
  expect(backup).toContain("Café coado");
  expect(backup).not.toContain(TOKEN);

  // sair e entrar mantém a loja
  await page.getByRole("button", { name: /Conta:/ }).click();
  await page.getByRole("menuitem", { name: "Sair" }).click();
  await page.getByRole("button", { name: "Acessar conta" }).click();
  await page.getByLabel("E-mail").fill("jornada-e2e@example.com");
  await page.getByLabel("Senha").fill("senha-forte-123");
  await page.getByRole("button", { name: "Entrar" }).last().click();
  await page.getByRole("button", { name: /Pedidos/ }).first().click();
  await expect(page.locator(".dense-table tbody tr")).toHaveCount(1);

  // mobile 390: barra inferior com as tarefas principais, sem rolagem horizontal
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator(".bottom-bar")).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
});
