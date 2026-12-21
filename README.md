# Bivon

Telegram orders, from catalog to doorstep. Bivon gives each store its own
Telegram bot for orders and support: catalog with photos, cart, checkout with
delivery or pickup, an order ticket with status notices, FAQ answers restricted
to the store's own catalog and FAQ base, and a human handoff inbox where the
owner replies from the panel through the bot.

![Landing](docs/assets/landing-1440.png)
![Landing 390](docs/assets/landing-390.png)
![Live conversation with order ticket](docs/assets/conversas-1440.png)
![Orders](docs/assets/pedidos-1440.png)
![Mobile conversation](docs/assets/conversas-390.png)

Português: [README.pt-BR.md](README.pt-BR.md) · Español: [README.es.md](README.es.md)

## Stack

Svelte 5 + Vite + TypeScript, Hono on Node 24, grammY, `node:sqlite`.
Interface in Portuguese, English and Spanish.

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
| `APP_URL` | Public URL of this installation. Required for the Telegram webhook to be activated. |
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

## Connect a store bot

1. Create the bot with [@BotFather](https://t.me/BotFather) and copy the token.
2. In Bivon, create the store, then paste the token under **Store**.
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
