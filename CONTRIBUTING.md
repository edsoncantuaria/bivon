# Contributing

1. Use Node 24 and run `npm ci`.
2. Copy `.env.example` to `.env` and fill only what your change needs. Tests and
   screenshots run without secrets or external network: Telegram, OpenRouter and
   payment providers are replaced by local doubles in `scripts/mock-providers.mjs`.
3. Before opening a pull request, run `npm run check`, `npm test` and
   `npm run test:e2e`. Regenerate captures with `npm run screenshots` when the
   interface changes.
4. Keep files under 500 lines, no `any`, no `console.log`, no native browser
   dialogs or unstyled controls. Visual entities keep photo support.
5. Never commit secrets, `.env` files or bot tokens.
