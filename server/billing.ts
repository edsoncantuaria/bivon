import type { Context, Hono } from "hono";
import {
  all, nowIso, one, run,
  type OrderRow, type PaymentRow, type StoreRow, type SubscriptionRow, type UserRow,
} from "./db.js";
import {
  createMercadoPagoCheckout, createStripeCheckout, fetchMercadoPagoPayment, paymentProviders,
  verifyMercadoPagoSignature, verifyStripeSignature,
} from "./providers.js";
import { clampInstallments, partialAmount, planById } from "../shared/core.js";

export interface BillingDeps {
  requireUser: (c: Context) => UserRow | null;
  err: (c: Context, code: string, status: 400 | 401 | 403 | 404 | 409 | 429 | 502 | 503) => Response;
  rateLimited: (c: Context, bucket: string, limit: number) => boolean;
  jsonBody: (c: Context) => Promise<Record<string, unknown>>;
  str: (v: unknown) => string;
}

type Provider = "stripe" | "mercadopago";
function pickProvider(value: string): Provider {
  if (value === "stripe" || value === "mercadopago") return value;
  const providers = paymentProviders();
  return providers.mercadopago ? "mercadopago" : "stripe";
}
function providerConfigured(provider: Provider): boolean {
  const providers = paymentProviders();
  return provider === "stripe" ? providers.stripe : providers.mercadopago;
}
async function checkout(provider: Provider, title: string, amountCents: number,
  installments: number, email: string, reference: string): Promise<{ url: string; ref: string }> {
  const input = { title, amountCents, installments, email, reference };
  return provider === "stripe" ? createStripeCheckout(input) : createMercadoPagoCheckout(input);
}

export async function tryOrderPaymentLink(
  order: OrderRow,
): Promise<{ url: string | null; configured: boolean }> {
  const providers = paymentProviders();
  if (!providers.stripe && !providers.mercadopago) return { url: null, configured: false };
  const store = one<StoreRow>("SELECT * FROM stores WHERE id = ?", order.store_id);
  if (!store) return { url: null, configured: true };
  const owner = one<UserRow>("SELECT * FROM users WHERE id = ?", store.owner_id);
  if (!owner) return { url: null, configured: true };
  const remaining = order.total_cents - order.paid_cents;
  if (remaining <= 0) return { url: null, configured: true };
  const provider = pickProvider("");
  const paymentId = run(`INSERT INTO payments
    (user_id, kind, order_id, amount_cents, status, provider, created_at)
    VALUES (?, 'order', ?, ?, 'pending', ?, ?)`, owner.id, order.id, remaining, provider, nowIso());
  try {
    const result = await checkout(provider, `${store.name} — pedido #${order.id}`,
      remaining, 1, owner.email, `order:${order.id}`);
    run("UPDATE payments SET provider_ref = ? WHERE id = ?", result.ref, paymentId);
    return { url: result.url, configured: true };
  } catch {
    run("UPDATE payments SET status = 'failed' WHERE id = ?", paymentId);
    return { url: null, configured: true };
  }
}

function applySubscriptionPayment(subscriptionId: number, amountCents: number, provider: string): void {
  const sub = one<SubscriptionRow>("SELECT * FROM subscriptions WHERE id = ?", subscriptionId);
  if (!sub || sub.status === "paid") return;
  const paid = Math.min(sub.total_cents, sub.paid_cents + amountCents);
  const status = paid >= sub.total_cents ? "paid" : "partial";
  run("UPDATE subscriptions SET paid_cents = ?, status = ? WHERE id = ?", paid, status, sub.id);
  settlePayment("subscription_id", sub.id, sub.user_id, "subscription", amountCents, provider);
  if (status === "paid") run("UPDATE users SET plan = ? WHERE id = ?", sub.plan, sub.user_id);
}
function applyOrderPayment(orderId: number, amountCents: number, provider: string): void {
  const order = one<OrderRow>("SELECT * FROM orders WHERE id = ?", orderId);
  if (!order) return;
  const paid = Math.min(order.total_cents, order.paid_cents + amountCents);
  run("UPDATE orders SET paid_cents = ?, updated_at = ? WHERE id = ?", paid, nowIso(), order.id);
  const store = one<StoreRow>("SELECT * FROM stores WHERE id = ?", order.store_id);
  settlePayment("order_id", order.id, store?.owner_id ?? 0, "order", amountCents, provider);
}
function settlePayment(
  column: "subscription_id" | "order_id", refId: number, userId: number,
  kind: string, amountCents: number, provider: string,
): void {
  const pending = one<PaymentRow>(
    `SELECT * FROM payments WHERE ${column} = ? AND provider = ? AND status = 'pending' ORDER BY id DESC LIMIT 1`,
    refId, provider);
  if (pending) {
    run("UPDATE payments SET status = 'paid', amount_cents = ?, paid_at = ? WHERE id = ?",
      amountCents, nowIso(), pending.id);
  } else {
    run(`INSERT INTO payments (user_id, kind, ${column}, amount_cents, status, provider, created_at, paid_at)
      VALUES (?, ?, ?, ?, 'paid', ?, ?, ?)`,
      userId, kind, refId, amountCents, provider, nowIso(), nowIso());
  }
}
function applyReference(reference: string, amountCents: number, provider: string): void {
  const [kind, rawId] = reference.split(":");
  const id = Number(rawId);
  if (!Number.isFinite(id) || amountCents <= 0) return;
  if (kind === "sub") applySubscriptionPayment(id, amountCents, provider);
  else if (kind === "order") applyOrderPayment(id, amountCents, provider);
  else applySubscriptionPayment(id, amountCents, provider);
}

export function registerBilling(app: Hono, deps: BillingDeps): void {
  const { requireUser, err, rateLimited, jsonBody, str } = deps;

  app.get("/api/billing", (c) => {
    const user = requireUser(c);
    if (!user) return err(c, "unauthorized", 401);
    const subs = all<SubscriptionRow>(
      "SELECT * FROM subscriptions WHERE user_id = ? ORDER BY id DESC", user.id);
    const payments = all<PaymentRow>(
      "SELECT * FROM payments WHERE user_id = ? ORDER BY id DESC LIMIT 100", user.id);
    return c.json({
      plan: user.plan,
      providers: paymentProviders(),
      subscriptions: subs.map((s) => ({
        id: s.id, plan: s.plan, status: s.status, provider: s.provider,
        installments: s.installments, totalCents: s.total_cents, paidCents: s.paid_cents,
        createdAt: s.created_at,
      })),
      payments: payments.map((p) => ({
        id: p.id, kind: p.kind, subscriptionId: p.subscription_id, orderId: p.order_id,
        amountCents: p.amount_cents, status: p.status, provider: p.provider,
        providerRef: p.provider_ref, createdAt: p.created_at, paidAt: p.paid_at,
      })),
    });
  });

  app.post("/api/billing/checkout", async (c) => {
    const user = requireUser(c);
    if (!user) return err(c, "unauthorized", 401);
    if (rateLimited(c, "checkout", 20)) return err(c, "rate-limited", 429);
    const body = await jsonBody(c);
    const plan = planById(str(body["plan"]));
    if (plan.id === "free") return err(c, "plan-invalid", 400);
    const provider = pickProvider(str(body["provider"]));
    const installments = clampInstallments(Number(body["installments"] ?? 1));
    if (!providerConfigured(provider)) return err(c, "provider-not-configured", 503);
    let sub = one<SubscriptionRow>(
      `SELECT * FROM subscriptions WHERE user_id = ? AND plan = ?
       AND status IN ('pending', 'partial') ORDER BY id DESC LIMIT 1`, user.id, plan.id);
    if (!sub) {
      const id = run(`INSERT INTO subscriptions
        (user_id, plan, status, provider, installments, total_cents, created_at)
        VALUES (?, ?, 'pending', ?, ?, ?, ?)`,
        user.id, plan.id, provider, installments, plan.priceCents, nowIso());
      sub = one<SubscriptionRow>("SELECT * FROM subscriptions WHERE id = ?", id) as SubscriptionRow;
    }
    const remaining = sub.total_cents - sub.paid_cents;
    const amountCents = partialAmount(Number(body["amountCents"] ?? remaining), remaining);
    run("UPDATE subscriptions SET provider = ?, installments = ? WHERE id = ?", provider, installments, sub.id);
    const paymentId = run(`INSERT INTO payments
      (user_id, kind, subscription_id, amount_cents, status, provider, created_at)
      VALUES (?, 'subscription', ?, ?, 'pending', ?, ?)`,
      user.id, sub.id, amountCents, provider, nowIso());
    try {
      const result = await checkout(provider, `Bivon ${plan.id}`, amountCents,
        installments, user.email, `sub:${sub.id}`);
      run("UPDATE payments SET provider_ref = ? WHERE id = ?", result.ref, paymentId);
      return c.json({ url: result.url, subscriptionId: sub.id, amountCents, remainingCents: remaining - amountCents });
    } catch {
      run("UPDATE payments SET status = 'failed' WHERE id = ?", paymentId);
      return err(c, "provider-error", 502);
    }
  });

  app.post("/api/orders/:id/checkout", async (c) => {
    const user = requireUser(c);
    if (!user) return err(c, "unauthorized", 401);
    if (rateLimited(c, "checkout", 20)) return err(c, "rate-limited", 429);
    const order = one<OrderRow>(
      `SELECT o.* FROM orders o JOIN stores s ON s.id = o.store_id
       WHERE o.id = ? AND s.owner_id = ?`, Number(c.req.param("id")), user.id);
    if (!order) return err(c, "not-found", 404);
    const body = await jsonBody(c);
    const provider = pickProvider(str(body["provider"]));
    const installments = clampInstallments(Number(body["installments"] ?? 1));
    if (!providerConfigured(provider)) return err(c, "provider-not-configured", 503);
    const remaining = order.total_cents - order.paid_cents;
    if (remaining <= 0) return err(c, "already-paid", 409);
    const amountCents = partialAmount(Number(body["amountCents"] ?? remaining), remaining);
    const store = one<StoreRow>("SELECT * FROM stores WHERE id = ?", order.store_id) as StoreRow;
    const paymentId = run(`INSERT INTO payments
      (user_id, kind, order_id, amount_cents, status, provider, created_at)
      VALUES (?, 'order', ?, ?, 'pending', ?, ?)`,
      user.id, order.id, amountCents, provider, nowIso());
    try {
      const result = await checkout(provider, `${store.name} — pedido #${order.id}`,
        amountCents, installments, user.email, `order:${order.id}`);
      run("UPDATE payments SET provider_ref = ? WHERE id = ?", result.ref, paymentId);
      return c.json({ url: result.url, orderId: order.id, amountCents, remainingCents: remaining - amountCents });
    } catch {
      run("UPDATE payments SET status = 'failed' WHERE id = ?", paymentId);
      return err(c, "provider-error", 502);
    }
  });

  app.post("/api/webhooks/stripe", async (c) => {
    const payload = await c.req.text();
    const secret = process.env.STRIPE_WEBHOOK_SECRET ?? "";
    if (!verifyStripeSignature(payload, c.req.header("stripe-signature"), secret)) {
      return err(c, "signature-invalid", 400);
    }
    const event = JSON.parse(payload) as {
      type?: string;
      data?: { object?: { client_reference_id?: string; amount_total?: number; payment_status?: string } };
    };
    if (event.type === "checkout.session.completed" && event.data?.object?.payment_status === "paid") {
      applyReference(event.data.object.client_reference_id ?? "", event.data.object.amount_total ?? 0, "stripe");
    }
    return c.json({ received: true });
  });

  app.post("/api/webhooks/mercadopago", async (c) => {
    const body = await jsonBody(c);
    const data = (body["data"] ?? {}) as Record<string, unknown>;
    const dataId = str(data["id"]) || c.req.query("data.id") || "";
    const secret = process.env.MERCADO_PAGO_WEBHOOK_SECRET ?? "";
    if (!verifyMercadoPagoSignature(c.req.header("x-signature"), c.req.header("x-request-id"), dataId, secret)) {
      return err(c, "signature-invalid", 400);
    }
    if (dataId) {
      try {
        const payment = await fetchMercadoPagoPayment(dataId);
        if (payment.status === "approved") {
          applyReference(payment.externalReference, payment.amountCents, "mercadopago");
        }
      } catch {
        return err(c, "provider-error", 502);
      }
    }
    return c.json({ received: true });
  });
}
