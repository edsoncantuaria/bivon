# Changelog

## 1.0.0 — 2026-12-12

- Multi-store Telegram shop bot: catalog with photos, cart, checkout with delivery or
  pickup, order ticket and status notices to the customer.
- FAQ assistant restricted to each store catalog and FAQ base (OpenRouter by env),
  with a clear unavailable answer and human handoff when no key is configured.
- Human handoff inbox: owner replies from the panel through the store Bot API and
  returns the conversation to the bot.
- BotFather token stored encrypted (AES-256-GCM, `APP_ENCRYPTION_KEY`), webhook with
  verified `secret_token`, automatic `setWebhook` when `APP_URL` is public.
- Platform subscription and order payment via Mercado Pago or Stripe by env,
  1–12 installments, partial payments, signed webhooks, receipts and history.
- Account with scrypt passwords, HttpOnly sessions, SMTP password recovery and rate limits.
- Interface in Portuguese, English and Spanish, owned components throughout.
