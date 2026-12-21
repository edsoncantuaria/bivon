// Gera public/og.png (1200x630) com a marca própria, as fontes locais e a moldura de foco.
import { chromium } from "@playwright/test";
import { readFileSync } from "node:fs";

const font = (f) => `data:font/woff2;base64,${readFileSync(`public/fonts/${f}`).toString("base64")}`;
const html = `<!doctype html><meta charset="utf-8"><style>
@font-face{font-family:Chivo;font-weight:100 900;src:url(${font("chivo-latin-wght-normal.woff2")})}
@font-face{font-family:"Chivo Mono";font-weight:100 900;src:url(${font("chivo-mono-latin-wght-normal.woff2")})}
*{box-sizing:border-box}body{margin:0;width:1200px;height:630px;background:#D2F03C;color:#12150A;font-family:Chivo;position:relative;overflow:hidden}
.brand{position:absolute;left:72px;top:60px;display:flex;align-items:center;gap:16px;font-size:44px;font-weight:800;letter-spacing:-.03em}
h1{position:absolute;left:72px;top:150px;margin:0;font-size:92px;line-height:.98;font-weight:800;letter-spacing:-.035em;word-spacing:.08em;width:900px}
.strip{position:absolute;left:72px;right:72px;bottom:60px;background:#12150A;border-radius:10px 10px 2px 10px;display:grid;grid-template-columns:repeat(4,1fr);font:700 22px "Chivo Mono";letter-spacing:.06em;color:#EEF2DC;box-shadow:10px 10px 0 #2F3519}
.strip span{padding:24px 0;text-align:center;opacity:.34}.strip .on{opacity:1;color:#86B9F7}
.frame{position:absolute;left:25%;top:0;bottom:0;width:25%}.frame b{position:absolute;width:16px;height:16px;border:0 solid #86B9F7}
.frame b:nth-child(1){left:6px;top:6px;border-width:3px 0 0 3px}.frame b:nth-child(2){right:6px;top:6px;border-width:3px 3px 0 0}
.frame b:nth-child(3){left:6px;bottom:6px;border-width:0 0 3px 3px}.frame b:nth-child(4){right:6px;bottom:6px;border-width:0 3px 3px 0}
</style>
<div class="brand"><svg width="56" height="56" viewBox="0 0 32 32"><rect width="32" height="32" rx="6" fill="#12150A"/><path d="M8 6h9.2a4.6 4.6 0 0 1 0 9.2H8z" fill="#D2F03C"/><path d="M8 16.8h10.2a4.6 4.6 0 0 1 0 9.2H8z" fill="#D2F03C"/></svg>Bivon</div>
<h1>Pedido no Telegram, da vitrine à entrega.</h1>
<div class="strip"><span>RECEBIDO</span><span class="on">PREPARANDO</span><span>A CAMINHO</span><span>ENTREGUE</span><div class="frame"><b></b><b></b><b></b><b></b></div></div>`;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await page.setContent(html);
await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: "public/og.png" });
await browser.close();
