import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import nodemailer from "nodemailer";

// --- encryption of bot tokens at rest (AES-256-GCM) ---
export function encryptionConfigured(): boolean {
  return (process.env.APP_ENCRYPTION_KEY ?? "").length >= 32;
}
function encryptionKey(): Buffer {
  const raw = process.env.APP_ENCRYPTION_KEY ?? "";
  if (raw.length < 32) throw new Error("encryption-not-configured");
  return createHash("sha256").update(raw).digest();
}
export function encryptSecret(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const body = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return [iv.toString("base64"), cipher.getAuthTag().toString("base64"), body.toString("base64")].join(".");
}
export function decryptSecret(stored: string): string {
  const [iv, tag, body] = stored.split(".");
  if (!iv || !tag || !body) throw new Error("secret-corrupt");
  const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), Buffer.from(iv, "base64"));
  decipher.setAuthTag(Buffer.from(tag, "base64"));
  return Buffer.concat([decipher.update(Buffer.from(body, "base64")), decipher.final()]).toString("utf8");
}

// --- SMTP ---
export function smtpConfigured(): boolean {
  return Boolean(process.env.SMTP_HOST && process.env.SMTP_FROM);
}
async function sendMail(to: string, subject: string, text: string): Promise<void> {
  if (!smtpConfigured()) throw new Error("smtp-not-configured");
  const port = Number(process.env.SMTP_PORT ?? 587);
  const transport = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure: port === 465,
    auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
  });
  await transport.sendMail({ from: process.env.SMTP_FROM, to, subject, text });
}
export async function sendResetEmail(email: string, link: string): Promise<void> {
  await sendMail(
    email,
    "Bivon — redefinir minha senha / reset my password / restablecer mi contraseña",
    `Abra o link para definir uma nova senha (válido por 1 hora):\n${link}\n\n` +
      `Open the link to set a new password (valid for 1 hour):\n${link}\n\n` +
      `Abre el enlace para definir una nueva contraseña (válido por 1 hora):\n${link}`,
  );
}

// --- Telegram Bot API (base overridable so tests use a local double) ---
export function telegramApiBase(): string {
  return (process.env.TELEGRAM_API_BASE ?? "https://api.telegram.org").replace(/\/$/, "");
}
export interface InlineButton { text: string; callback_data: string }
export type InlineKeyboard = InlineButton[][];
async function telegramCall<T>(token: string, method: string, payload: Record<string, unknown>): Promise<T> {
  const res = await fetch(`${telegramApiBase()}/bot${token}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = (await res.json().catch(() => ({}))) as { ok?: boolean; result?: T; description?: string };
  if (!res.ok || !data.ok) throw new Error(data.description ?? "telegram-error");
  return data.result as T;
}
export async function telegramGetMe(token: string): Promise<{ id: number; username?: string; first_name?: string }> {
  return telegramCall(token, "getMe", {});
}
export async function telegramSetWebhook(token: string, url: string, secret: string): Promise<void> {
  await telegramCall(token, "setWebhook", {
    url,
    secret_token: secret,
    allowed_updates: ["message", "callback_query"],
    drop_pending_updates: false,
  });
}
export async function telegramDeleteWebhook(token: string): Promise<void> {
  await telegramCall(token, "deleteWebhook", {});
}
export async function telegramSendMessage(
  token: string, chatId: string, text: string, keyboard?: InlineKeyboard,
): Promise<void> {
  await telegramCall(token, "sendMessage", {
    chat_id: chatId,
    text,
    ...(keyboard ? { reply_markup: { inline_keyboard: keyboard } } : {}),
  });
}

// --- OpenRouter FAQ assistant ---
export function openRouterConfigured(): boolean {
  return Boolean(process.env.OPENROUTER_API_KEY);
}
export async function askOpenRouter(system: string, question: string): Promise<string> {
  const key = process.env.OPENROUTER_API_KEY;
  if (!key) throw new Error("ai-not-configured");
  const base = (process.env.OPENROUTER_BASE_URL ?? "https://openrouter.ai/api/v1").replace(/\/$/, "");
  const res = await fetch(`${base}/chat/completions`, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: process.env.OPENROUTER_MODEL ?? "openai/gpt-4o-mini",
      temperature: 0.2,
      messages: [
        { role: "system", content: system },
        { role: "user", content: question },
      ],
    }),
  });
  const data = (await res.json().catch(() => ({}))) as {
    choices?: { message?: { content?: string } }[]; error?: { message?: string };
  };
  const text = data.choices?.[0]?.message?.content?.trim();
  if (!res.ok || !text) throw new Error(data.error?.message ?? "ai-error");
  return text;
}

// --- payments: Stripe + Mercado Pago, chosen by env ---
function safeEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  return ba.length === bb.length && timingSafeEqual(ba, bb);
}
export function verifyStripeSignature(payload: string, header: string | undefined, secret: string): boolean {
  if (!header || !secret) return false;
  const parts = Object.fromEntries(header.split(",").map((p) => p.split("=", 2) as [string, string]));
  const t = parts["t"];
  const v1 = parts["v1"];
  if (!t || !v1) return false;
  if (Math.abs(Date.now() / 1000 - Number(t)) > 300) return false;
  const expected = createHmac("sha256", secret).update(`${t}.${payload}`).digest("hex");
  return safeEqual(expected, v1);
}
export function verifyMercadoPagoSignature(
  header: string | undefined, requestId: string | undefined, dataId: string, secret: string,
): boolean {
  if (!header || !secret) return false;
  const parts = Object.fromEntries(header.split(",").map((p) => p.trim().split("=", 2) as [string, string]));
  const ts = parts["ts"];
  const v1 = parts["v1"];
  if (!ts || !v1) return false;
  const manifest = `id:${dataId};request-id:${requestId ?? ""};ts:${ts};`;
  const expected = createHmac("sha256", secret).update(manifest).digest("hex");
  return safeEqual(expected, v1);
}
export interface CheckoutInput {
  title: string; amountCents: number; installments: number; email: string; reference: string;
}
export interface CheckoutResult { url: string; ref: string }
export async function createStripeCheckout(input: CheckoutInput): Promise<CheckoutResult> {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new Error("provider-not-configured");
  const appUrl = process.env.APP_URL ?? "http://localhost:8787";
  const base = (process.env.STRIPE_API_BASE ?? "https://api.stripe.com").replace(/\/$/, "");
  const form = new URLSearchParams({
    mode: "payment",
    success_url: `${appUrl}/?billing=ok`,
    cancel_url: `${appUrl}/?billing=cancel`,
    customer_email: input.email,
    client_reference_id: input.reference,
    "line_items[0][quantity]": "1",
    "line_items[0][price_data][currency]": "brl",
    "line_items[0][price_data][unit_amount]": String(input.amountCents),
    "line_items[0][price_data][product_data][name]": input.title,
    "payment_method_types[0]": "card",
  });
  if (input.installments > 1) {
    form.set("payment_method_options[card][installments][enabled]", "true");
    form.set("payment_method_options[card][installments][plan][count]", String(input.installments));
    form.set("payment_method_options[card][installments][plan][interval]", "month");
    form.set("payment_method_options[card][installments][plan][type]", "fixed_count");
  }
  const res = await fetch(`${base}/v1/checkout/sessions`, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/x-www-form-urlencoded" },
    body: form.toString(),
  });
  const data = (await res.json()) as { id?: string; url?: string; error?: { message?: string } };
  if (!res.ok || !data.url) throw new Error(data.error?.message ?? "stripe-error");
  return { url: data.url, ref: data.id ?? "" };
}
export async function createMercadoPagoCheckout(input: CheckoutInput): Promise<CheckoutResult> {
  const token = process.env.MERCADO_PAGO_ACCESS_TOKEN;
  if (!token) throw new Error("provider-not-configured");
  const appUrl = process.env.APP_URL ?? "http://localhost:8787";
  const base = (process.env.MERCADO_PAGO_API_BASE ?? "https://api.mercadopago.com").replace(/\/$/, "");
  const res = await fetch(`${base}/checkout/preferences`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      items: [{ title: input.title, quantity: 1, currency_id: "BRL", unit_price: input.amountCents / 100 }],
      payer: { email: input.email },
      external_reference: input.reference,
      payment_methods: { installments: input.installments },
      back_urls: { success: `${appUrl}/?billing=ok`, failure: `${appUrl}/?billing=cancel`, pending: `${appUrl}/?billing=pending` },
      auto_return: "approved",
      notification_url: `${appUrl}/api/webhooks/mercadopago`,
    }),
  });
  const data = (await res.json()) as { id?: string; init_point?: string; message?: string };
  if (!res.ok || !data.init_point) throw new Error(data.message ?? "mercadopago-error");
  return { url: data.init_point, ref: data.id ?? "" };
}
export async function fetchMercadoPagoPayment(
  id: string,
): Promise<{ status: string; externalReference: string; amountCents: number }> {
  const token = process.env.MERCADO_PAGO_ACCESS_TOKEN;
  if (!token) throw new Error("provider-not-configured");
  const base = (process.env.MERCADO_PAGO_API_BASE ?? "https://api.mercadopago.com").replace(/\/$/, "");
  const res = await fetch(`${base}/v1/payments/${encodeURIComponent(id)}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = (await res.json()) as { status?: string; external_reference?: string; transaction_amount?: number };
  if (!res.ok) throw new Error("mercadopago-error");
  return {
    status: data.status ?? "",
    externalReference: data.external_reference ?? "",
    amountCents: Math.round((data.transaction_amount ?? 0) * 100),
  };
}
export function paymentProviders(): { stripe: boolean; mercadopago: boolean } {
  return {
    stripe: Boolean(process.env.STRIPE_SECRET_KEY),
    mercadopago: Boolean(process.env.MERCADO_PAGO_ACCESS_TOKEN),
  };
}
