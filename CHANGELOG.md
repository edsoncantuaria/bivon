# Changelog

## 1.2.0 — 2026-12-30

- New identity: deep olive `#435A14` accent on a light field, 1px hairlines, 3–4px radii; the chartreuse field
  and dark top bar are gone. Icons moved from Lucide to Iconoir (inline SVG, MIT).
- Landing: compact headline band above a full-width dispatch board with four order rows.
- The corner-bracket stage frame is back and slides to the current stage (landing, proof and order ticket).
- Billing left the tabs and lives, with sign out, in the account menu (desktop and mobile, keyboard accessible).
- Sign-in is a single centered card.
- Rate limit now keys on `cf-connecting-ip`, then the rightmost `x-forwarded-for` hop.
- Stale loads are cancelled; a network failure shows an error with retry and keeps the session.
- Modals lock page scroll; modals, conversation and order lists keep their own scroll.

## 1.1.0 — 2026-12-21

- Final-customer polish: the landing proof is now a light, spacious orders board
  (channel mark, customer, total, status pill and four-segment progress track),
  the corner-bracket status frame was retired everywhere (landing, sign-in,
  interactive proof and order ticket), and the new-store step-by-step takes the
  main area instead of squeezing into the conversation rail.

- WhatsApp-first multichannel commerce: official Meta Cloud API as the main channel, Telegram kept as optional, one conversational engine, unified inbox with channel badge and filters, per-channel reports, signed and idempotent webhooks, 24 h window with template fallback.
- Optional ecosystem webhook notifies a sibling system of new orders, HMAC-signed.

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
