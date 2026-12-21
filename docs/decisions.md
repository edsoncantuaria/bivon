# Decisions

## Identity
- Name: Bivon (coined, short). Re-evaluated in the 2026-12 renovation: pronounceable in pt/EN/ES, no software
  homonym in the same segment, `bivon.com.br` free on Registro.br RDAP, `bivon.com` taken (parked), npm `bivon` free.
  No domain registered.
- Concept: a departure board. Each order is a row of mechanical flaps that flips from RECEIVED to DELIVERED;
  the landing proves the real rule (minimum, fee, total from `shared/core.ts`) and then flips the status.
- Field: chartreuse `#D2F03C` flat on the landing bar, hero and footer; olive-black ink `#12150A` on boards and
  the app top bar; app body neutral `#F5F6F1`. Fonts: Chivo + Chivo Mono (local, OFL). Radius 6; message and
  board shapes use one square corner (10/10/2/10).
- Navigation: single top bar with live counters (unread, new orders). Reason: a bot operation is triage first,
  so the counters sit on the tabs and the inbox plus order queue get the full width; bottom bar on mobile.
- Signature motion: split-flap on status changes (`Flap.svelte`), transform/opacity only, `prefers-reduced-motion`
  swaps text without animating.
- Icons: `@lucide/svelte` plus a custom mark (B built from two flaps).
- Fingerprint (registered in `projeto.json` before design): differs from Bazex, Rivta, Tovena, Relvo, Verla and
  Zelink in at least 5 of 6 dimensions.

## Stack
- Svelte 5 + Vite + TypeScript front end (previous system used React), Hono on
  Node, grammY for the Telegram bot, `node:sqlite` storage.
- One bot per store, created by the owner in BotFather. The token is encrypted at
  rest; the webhook secret is per store and verified on every update.
- FAQ answers come from OpenRouter (`OPENROUTER_API_KEY`, `OPENROUTER_MODEL`) with
  a system prompt restricted to the store catalog and FAQ. No key means a clear
  unavailable answer plus a human option — never an invented price or stock.
- Payments: Mercado Pago or Stripe chosen by environment, for the platform
  subscription and for order payment, with 1–12 installments and partial amounts.
  Doubles exist only in tests and screenshots.
- Provider base URLs are environment variables with real defaults, which is what
  lets the test doubles run without network or secrets.

## Lifecycle and operations (2026-12 renovation)
- Pause/resume per store (`stores.paused`, migrated in place): the bot keeps the catalog and FAQ open but does not close orders.
- Customer self-cancel from the bot only while the order is `recebido`; stock is restored (`server/orders.ts`).
- Counters, report and full JSON backup (`server/reports.ts`); the backup never includes the bot token or webhook secret.
- Destructive actions (cancel order, delete FAQ/item/category/store, disconnect bot) use the product modal, never native dialogs.
- Production env warnings in `server/env.ts`; provider doubles stay in tests and `scripts/`.
