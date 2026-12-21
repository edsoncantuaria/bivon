import { chromium } from "@playwright/test";
import { spawn } from "node:child_process";
import { copyFileSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";
import { DatabaseSync } from "node:sqlite";
import { createHmac } from "node:crypto";

const PORT = 8898;
const MOCK_PORT = 8899;
const base = `http://127.0.0.1:${PORT}`;
const dbFile = "/tmp/bivon-screenshots.db";
rmSync(dbFile, { force: true });
const OUT = process.env.SHOTS_DIR ?? "capturas";
mkdirSync(OUT, { recursive: true });
mkdirSync("docs/assets", { recursive: true });

const server = spawn("node", ["scripts/e2e-server.mjs"], {
  env: { ...process.env, PORT: String(PORT), MOCK_PORT: String(MOCK_PORT), BIVON_DB: dbFile },
  stdio: "ignore",
});

async function waitHealth() {
  for (let i = 0; i < 80; i += 1) {
    try {
      const r = await fetch(`${base}/api/health`);
      if (r.ok) return;
    } catch { /* retry */ }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error("server did not start");
}

function makePng(kind) {
  const size = 240;
  const rows = [];
  for (let y = 0; y < size; y += 1) {
    const row = Buffer.alloc(1 + size * 4);
    for (let x = 0; x < size; x += 1) {
      let rgb;
      if (kind === "logo") {
        const dx = x - 120; const dy = y - 120;
        const ring = dx * dx + dy * dy;
        rgb = Math.abs(x - 120) < 5 ? [227, 230, 234]
          : ring < 26 * 26 ? [29, 78, 137]
          : ring < 62 * 62 && y < 120 ? [248, 247, 250]
          : ring < 98 * 98 ? [95, 107, 122]
          : [247, 248, 250];
      } else {
        const dx = (x - 120) / 92; const dy = (y - 132) / 58;
        const loaf = dx * dx + dy * dy < 1;
        const score = loaf && Math.abs((x - 120) - (y - 132) * 0.6) < 7 && y < 140;
        rgb = score ? [243, 214, 170]
          : loaf ? [196, 116, 52]
          : y > 178 ? [247, 248, 250] : [247, 248, 250];
      }
      row.set([rgb[0], rgb[1], rgb[2], 255], 1 + x * 4);
    }
    rows.push(row);
  }
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const chunk = (type, data) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type), data]);
    let crc = 0xffffffff;
    for (const byte of body) crc = crcTable[(crc ^ byte) & 0xff] ^ (crc >>> 8);
    const crcBuf = Buffer.alloc(4); crcBuf.writeUInt32BE((crc ^ 0xffffffff) >>> 0);
    return Buffer.concat([len, body, crcBuf]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr), chunk("IDAT", deflateSync(Buffer.concat(rows))), chunk("IEND", Buffer.alloc(0)),
  ]);
}

let updateId = 500;
const msg = (text) => ({
  update_id: updateId++,
  message: {
    message_id: updateId, date: 1700000000, text,
    ...(text.startsWith("/") ? { entities: [{ type: "bot_command", offset: 0, length: text.length }] } : {}),
    chat: { id: 777, type: "private" },
    from: { id: 777, is_bot: false, first_name: "Cliente Exemplo", username: "cliente_exemplo" },
  },
});
const cb = (data) => ({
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
});

try {
  await waitHealth();
  const browser = await chromium.launch();
  const widths = [390, 768, 1366, 1440];

  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.goto(base);
  await page.getByRole("button", { name: "Abrir loja no WhatsApp" }).click();
  await page.getByLabel("Nome").fill("Dona Exemplo");
  await page.getByLabel("E-mail").fill("capturas@bivon.example.com");
  await page.getByLabel("Senha").fill("senha-forte-123");
  await page.getByRole("button", { name: "Criar conta" }).last().click();
  writeFileSync("/tmp/bivon-logo.png", makePng("logo"));
  writeFileSync("/tmp/bivon-item.png", makePng("item"));
  await page.locator('input[type="file"]').first().setInputFiles("/tmp/bivon-logo.png");
  await page.getByLabel("Nome da loja").fill("Padaria Exemplo");
  await page.getByLabel("Descrição da loja").fill("Pães de fermentação natural e bolos do bairro");
  await page.getByLabel("Horário de funcionamento").fill("seg–sáb 7h–19h");
  await page.getByLabel("Taxa de entrega (R$)").fill("5,00");
  await page.getByLabel("Pedido mínimo (R$)").fill("15,00");
  await page.getByRole("button", { name: "Criar loja" }).click();
  await page.getByText("Loja salva.").waitFor();

  await page.getByRole("button", { name: /Catálogo/ }).first().click();
  await page.getByLabel("Nome da categoria").fill("Pães");
  await page.getByRole("button", { name: "Nova categoria" }).click();
  await page.getByText("Categoria salva.").waitFor();
  const items = [
    ["Pão de fermentação natural", "Assado na hora, casca crocante", "18,00", "12"],
    ["Bolo de cenoura com chocolate", "Fatia generosa do dia", "14,00", "8"],
  ];
  for (const [name, desc, price, stock] of items) {
    await page.getByRole("button", { name: "Novo item" }).click();
    await page.locator('.modal input[type="file"]').setInputFiles("/tmp/bivon-item.png");
    await page.getByLabel("Nome do item").fill(name);
    await page.getByLabel("Descrição do item").fill(desc);
    await page.getByLabel("Preço (R$)").fill(price);
    await page.getByLabel("Estoque (-1 = sem controle)").fill(stock);
    await page.locator(".modal .picker-btn").click();
    await page.getByRole("option", { name: "Pães" }).click();
    await page.getByRole("button", { name: "Salvar", exact: true }).click();
    await page.getByText("Item salvo no catálogo.").waitFor();
    await page.waitForTimeout(300);
  }
  await page.waitForTimeout(4700);
  await page.screenshot({ path: `${OUT}/catalogo-1440.png` });

  await page.getByRole("button", { name: "Loja", exact: true }).click();
  await page.getByLabel("ID do número (Phone number ID)").fill("200000000000007");
  await page.getByRole("button", { name: "Conectar WhatsApp" }).click();
  await page.getByText("Canal conectado.").waitFor();
  await page.getByLabel("Token do BotFather").fill("123456789:AAEabcdefghijklmnopqrstuvwxyz012345");
  await page.getByRole("button", { name: "Conectar bot" }).click();
  await page.getByText("Webhook ativo").waitFor();
  await page.getByLabel("Pergunta do cliente").fill("Vocês entregam no domingo?");
  await page.getByLabel("Resposta").fill("Domingo só retirada, das 7h às 12h.");
  await page.getByRole("button", { name: "Nova pergunta" }).click();
  await page.getByText("Pergunta salva na base.").waitFor();

  const me = await page.evaluate(async () => (await (await fetch("/api/auth/me")).json()));
  const storeId = me.stores[0].id;
  const catalog = await page.evaluate(async (id) => (await (await fetch(`/api/stores/${id}/catalog`)).json()), storeId);
  const db = new DatabaseSync(dbFile, { readOnly: true });
  const secret = db.prepare("SELECT webhook_secret FROM stores WHERE id = ?").get(storeId).webhook_secret;
  db.close();
  const send = async (update) => {
    const res = await fetch(`${base}/api/telegram/${storeId}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-telegram-bot-api-secret-token": secret },
      body: JSON.stringify(update),
    });
    if (!res.ok) throw new Error(`webhook ${res.status}`);
  };
  await send(msg("/start"));
  await send(cb("menu:catalog"));
  await send(cb(`cat:${catalog.categories[0].id}`));
  await send(cb(`item:${catalog.items[0].id}`));
  await send(cb(`item:${catalog.items[1].id}`));
  await send(cb("menu:checkout"));
  await send(cb("ful:delivery"));
  await send(msg("Rua Exemplo, 123, Centro"));
  await send(cb("menu:confirm"));
  await send(msg("Vocês entregam no domingo?"));

  let waSeq = 1;
  const waSend = async (message) => {
    const raw = JSON.stringify({ object: "whatsapp_business_account", entry: [{ id: "waba", changes: [{ field: "messages", value: { messaging_product: "whatsapp", metadata: { phone_number_id: "200000000000007" }, contacts: [{ wa_id: "5521988887777", profile: { name: "Cliente Zap" } }], messages: [{ from: "5521988887777", id: `wamid.shot.${waSeq++}`, ...message }] } }] }] });
    const sig = `sha256=${createHmac("sha256", "e2e-whatsapp-app-secret").update(raw).digest("hex")}`;
    const res = await fetch(`${base}/api/whatsapp/webhook`, { method: "POST", headers: { "Content-Type": "application/json", "x-hub-signature-256": sig }, body: raw });
    if (!res.ok) throw new Error(`whatsapp webhook ${res.status}`);
  };
  const waAct = (id) => ({ type: "interactive", interactive: { type: "list_reply", list_reply: { id, title: id } } });
  await waSend({ type: "text", text: { body: "oi" } });
  await waSend(waAct("menu:catalog"));
  await waSend(waAct(`cat:${catalog.categories[0].id}`));
  await waSend(waAct(`item:${catalog.items[0].id}`));
  await waSend(waAct(`item:${catalog.items[0].id}`));
  await waSend(waAct("menu:checkout"));
  await waSend(waAct("ful:pickup"));
  await waSend(waAct("menu:confirm"));

  await page.getByRole("button", { name: /Conversas/ }).first().click();
  await page.getByText("Cliente Exemplo").first().waitFor();
  await page.waitForTimeout(4700);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: `${OUT}/conversas-1440.png` });
  await page.locator(".conversas").first().screenshot({ path: "public/inbox-proof.png" });
  for (const width of widths) {
    const lp = await browser.newPage({ viewport: { width, height: width < 800 ? 844 : 900 } });
    await lp.goto(base);
    await lp.waitForTimeout(900);
    await lp.screenshot({ path: `${OUT}/landing-${width}.png` });
    await lp.close();
  }

  await page.getByRole("button", { name: /Pedidos/ }).first().click();
  await page.getByText("Recebido").first().waitFor();
  await page.waitForTimeout(400);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: `${OUT}/pedidos-1440.png` });

  for (const width of widths) {
    await page.setViewportSize({ width, height: width < 800 ? 844 : 900 });
    await page.waitForTimeout(350);
    await page.screenshot({ path: `${OUT}/pedidos-${width}.png` });
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator(".bottom-bar").getByRole("button", { name: /Conversas/ }).click();
  await page.waitForTimeout(500);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: `${OUT}/conversas-390.png` });
  await page.setViewportSize({ width: 768, height: 900 });
  await page.waitForTimeout(350);
  await page.screenshot({ path: `${OUT}/conversas-768.png` });
  await page.setViewportSize({ width: 1366, height: 900 });
  await page.waitForTimeout(350);
  await page.screenshot({ path: `${OUT}/conversas-1366.png` });

  await browser.close();
  copyFileSync(`${OUT}/landing-1440.png`, `${OUT}/landing-inicial-1440.png`);
  copyFileSync(`${OUT}/conversas-1440.png`, `${OUT}/sistema-1440.png`);
  copyFileSync(`${OUT}/landing-1440.png`, "docs/assets/landing-1440.png");
  copyFileSync(`${OUT}/landing-390.png`, "docs/assets/landing-390.png");
  copyFileSync(`${OUT}/catalogo-1440.png`, "docs/assets/catalogo-1440.png");
  copyFileSync(`${OUT}/conversas-1440.png`, "docs/assets/conversas-1440.png");
  copyFileSync(`${OUT}/pedidos-1440.png`, "docs/assets/pedidos-1440.png");
  copyFileSync(`${OUT}/conversas-390.png`, "docs/assets/conversas-390.png");
  process.stdout.write("screenshots done\n");
} finally {
  server.kill();
}
