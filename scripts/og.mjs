// Gera public/og.png (1200x630) com a marca própria, as fontes locais e a moldura de foco.
import { chromium } from "@playwright/test";
import { readFileSync } from "node:fs";

const font = (f) => `data:font/woff2;base64,${readFileSync(`public/fonts/${f}`).toString("base64")}`;
const html = `<!doctype html><meta charset="utf-8"><style>
@font-face{font-family:Chivo;font-weight:100 900;src:url(${font("chivo-latin-wght-normal.woff2")})}
@font-face{font-family:"Chivo Mono";font-weight:100 900;src:url(${font("chivo-mono-latin-wght-normal.woff2")})}
*{box-sizing:border-box}body{margin:0;width:1200px;height:630px;background:#F6F7F4;color:#15190E;font-family:Chivo;position:relative;overflow:hidden}
.brand{position:absolute;left:72px;top:60px;display:flex;align-items:center;gap:16px;font-size:44px;font-weight:800;letter-spacing:-.03em}
h1{position:absolute;left:72px;top:160px;margin:0;font-size:68px;line-height:1.02;font-weight:800;letter-spacing:-.03em;word-spacing:.08em;width:1000px}
.strip{position:absolute;left:72px;right:72px;bottom:72px;height:104px;background:#FFFFFF;border:1px solid rgb(22 26 15 / .18);border-radius:4px;display:grid;grid-template-columns:repeat(4,1fr);align-items:center;font:700 24px "Chivo Mono"}
.strip span{text-align:center;opacity:.5}.strip .on{opacity:1;color:#435A14}
.frame{position:absolute;left:25%;top:14px;bottom:14px;width:25%}.frame b{position:absolute;width:16px;height:16px;border:0 solid #435A14}
.frame b:nth-child(1){left:8px;top:0;border-width:3px 0 0 3px}.frame b:nth-child(2){right:8px;top:0;border-width:3px 3px 0 0}
.frame b:nth-child(3){left:8px;bottom:0;border-width:0 0 3px 3px}.frame b:nth-child(4){right:8px;bottom:0;border-width:0 3px 3px 0}
</style>
<div class="brand">${readFileSync("public/favicon.svg", "utf8").replace("<svg ", '<svg width="56" height="56" ')}Bivon</div>
<h1>Pedido no WhatsApp e no Telegram, da vitrine à entrega.</h1>
<div class="strip"><span>Recebido</span><span class="on">Preparando</span><span>A caminho</span><span>Entregue</span><div class="frame"><b></b><b></b><b></b><b></b></div></div>`;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await page.setContent(html);
await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: "public/og.png" });
await browser.close();
