# Decisions

## Identity
- Name: Bivon (coined, short). Web check on 2026-12-12: Telvo and Nuvik already
  name existing software; no exact software named Bivon was found.
- Field: deep plum-magenta `#4A0E2E` (hue ~330) on the landing; dense cold-neutral
  app with contained magenta accent. Previous systems: Datvik cyan, Kevlo violet,
  Dozra rust — all 40+ degrees away in field hue.
- Form: a conversation thread with menu nodes and a detachable order ticket,
  present on the landing, the main conversation screen and mobile.
- Navigation: conversation rail on the left that becomes a bottom bar on mobile;
  the main screen is the live conversation with its order ticket.
- Anti-pattern: no two-column hero, no card grid, no standard sidebar, no pastel
  wash, no generic Telegram blue. Type: Instrument Sans (single family).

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
