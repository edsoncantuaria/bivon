# Security

- BotFather tokens are stored encrypted with AES-256-GCM. The key comes from
  `APP_ENCRYPTION_KEY` (32+ characters); without it, saving a token fails with a
  clear error instead of storing plaintext.
- Telegram webhooks verify the `X-Telegram-Bot-Api-Secret-Token` header against a
  per-store secret with a constant-time comparison.
- Passwords use scrypt; sessions are HttpOnly cookies with hashed tokens at rest.
- Password recovery sends a real email through SMTP from environment variables.
  Without SMTP it fails visibly; reset tokens are never returned to the browser.
- Stripe and Mercado Pago webhooks verify provider signatures before settling.
- Image uploads are validated by magic bytes and capped at 2 MB.
- Sensitive routes are rate limited. Report vulnerabilities privately to the
  repository owner instead of opening a public issue with exploit details.
