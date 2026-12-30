# Bivon

WhatsApp-first conversational commerce, with Telegram on the same store. Bivon gives each store a WhatsApp number on the official Meta Cloud API as the main channel and an optional Telegram bot: one catalog with photos, cart, checkout with delivery or pickup, order ticket with status notices, FAQ answers restricted to the store base, and a unified inbox with channel badge, per-channel reports and human handoff.

![Landing](docs/assets/landing-1440.png)
![Landing 390](docs/assets/landing-390.png)
![Live conversation with order ticket](docs/assets/conversas-1440.png)
![Orders](docs/assets/pedidos-1440.png)
![Mobile conversation](docs/assets/conversas-390.png)

Português: [README.pt-BR.md](README.pt-BR.md) · Español: [README.es.md](README.es.md)

## Stack

Svelte 5 + Vite + TypeScript, Hono on Node 24, grammY, `node:sqlite`.
Interface in Portuguese, English and Spanish.
Billing and sign out live in the account menu. Icons: [Iconoir](public/licenses/iconoir-MIT.txt) (MIT).

## Run locally

```bash
npm ci
cp .env.example .env   # fill what you need, see below
npm run build
npm start              # http://localhost:8787
```

Development: `npm run dev` (Vite) plus `npm start` for the API.

## Configuration (environment)

| Variable | Purpose |
|---|---|
| `APP_URL` | Public URL of this installation. Required for channel webhooks. |
| `WHATSAPP_TOKEN`, `WHATSAPP_APP_SECRET`, `WHATSAPP_VERIFY_TOKEN` | Meta Cloud API credentials. Without all three the WhatsApp channel stays off, visibly. |
| `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_STATUS_TEMPLATE` | Optional default number id and approved template for notices outside the 24 h window. |
| `ECOSYSTEM_WEBHOOK_URL`, `ECOSYSTEM_WEBHOOK_SECRET` | Optional sibling system (e.g. CRM) notified of new orders, HMAC-signed. |
| `APP_ENCRYPTION_KEY` | 32+ characters. Encrypts BotFather tokens at rest. Without it, saving a token fails clearly. |
| `OPENROUTER_API_KEY` / `OPENROUTER_MODEL` | FAQ assistant. Without a key the bot says automatic answers are unavailable and offers a person. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | Password recovery email. Without SMTP, recovery fails visibly. |
| `MERCADO_PAGO_ACCESS_TOKEN`, `MERCADO_PAGO_WEBHOOK_SECRET` | Payments via Mercado Pago. |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | Payments via Stripe. |
| `BIVON_DB` | SQLite file path (default `data/bivon.db`). |
| `PORT` | HTTP port (default 8787). |

Payments cover the platform subscription and order payment, with 1–12 card
installments and partial amounts. Without a provider configured, checkout
returns a clear error — there is no demo payment mode.

## Connect the channels

1. WhatsApp first: create the Meta app, set the `WHATSAPP_*` variables, then under **Store → Sales channels** enter the phone number ID and register the shown webhook URL in Meta with the verify token. Inbound messages are signature-checked and deduplicated.
2. Telegram (optional): create the bot with [@BotFather](https://t.me/BotFather), copy the token and paste it under **Store**.
   The token is validated with `getMe`, stored encrypted, and `setWebhook` is
   called with a per-store secret when `APP_URL` is set.
3. Build the catalog (categories, items with photo, price, stock) and the FAQ
   base. Customers use `/start`, `/catalogo`, `/pedido`, `/ajuda` or the inline
   menu; free-text questions are answered from the store base only.

## Tests and screenshots

Everything runs from a clean clone with no secrets and no external network;
Telegram, OpenRouter and payment providers are local doubles.

```bash
npm run check      # svelte-check + server typecheck + lint
npm test           # unit and API tests
npm run test:e2e   # full flow in Chromium
npm run screenshots
```

## Production checklist

- `NODE_ENV=production` (set in the `Dockerfile`): on boot, the server prints warnings for `APP_URL` without
  HTTPS (session cookie loses `Secure`), `APP_ENCRYPTION_KEY` under 32 characters, missing `SMTP_HOST`, and any
  `TELEGRAM_API_BASE`, `OPENROUTER_BASE_URL`, `STRIPE_API_BASE` or `MERCADO_PAGO_API_BASE` pointing away from the real provider.
- The Telegram token is pasted in the panel and stored encrypted; it never goes in an env file, a log or a backup.
- Provider doubles live only in `scripts/` and tests. The app has no seed, no demo account and no demo payment mode.
- Per store: pause/resume orders (Store), CSV of orders (Orders) and a full JSON backup with photos (Store).
  Customers can cancel their own order from the bot while it is still `received`.

## Deploy

`Dockerfile` and `docker-compose.yml` are included. Set a public `APP_URL`
(HTTPS), a strong `APP_ENCRYPTION_KEY`, and the provider variables you use;
point the payment webhooks to `/api/webhooks/stripe` or
`/api/webhooks/mercadopago`. Back up the SQLite volume.

## License

MIT. See [LICENSE](LICENSE), [CONTRIBUTING.md](CONTRIBUTING.md),
[SECURITY.md](SECURITY.md) and [docs/decisions.md](docs/decisions.md).
