// Boots the provider doubles (Telegram, WhatsApp Graph, payments) plus the app for Playwright/screenshots.
import { spawn } from "node:child_process";
import { startMockProviders } from "./mock-providers.mjs";

const port = Number(process.env.PORT ?? 8895);
const mockPort = Number(process.env.MOCK_PORT ?? 8896);
await startMockProviders(mockPort);

const app = spawn("node", ["--import", "tsx", "server/index.ts"], {
  env: {
    ...process.env,
    PORT: String(port),
    BIVON_DB: process.env.BIVON_DB ?? "/tmp/bivon-e2e.db",
    APP_URL: `http://127.0.0.1:${port}`,
    APP_ENCRYPTION_KEY: "e2e-encryption-key-with-at-least-32-chars",
    TELEGRAM_API_BASE: `http://127.0.0.1:${mockPort}`,
    WHATSAPP_TOKEN: "e2e-whatsapp-token",
    WHATSAPP_APP_SECRET: "e2e-whatsapp-app-secret",
    WHATSAPP_VERIFY_TOKEN: "e2e-whatsapp-verify",
    WHATSAPP_API_BASE: `http://127.0.0.1:${mockPort}`,
    OPENROUTER_API_KEY: "e2e-openrouter-key",
    OPENROUTER_BASE_URL: `http://127.0.0.1:${mockPort}/openrouter`,
    OPENROUTER_MODEL: "test/model",
    STRIPE_SECRET_KEY: "sk_test_e2e",
    STRIPE_WEBHOOK_SECRET: "whsec_e2e",
    STRIPE_API_BASE: `http://127.0.0.1:${mockPort}/stripe`,
    MERCADO_PAGO_ACCESS_TOKEN: "mp_e2e_token",
    MERCADO_PAGO_WEBHOOK_SECRET: "mp_e2e_secret",
    MERCADO_PAGO_API_BASE: `http://127.0.0.1:${mockPort}/mp`,
  },
  stdio: "inherit",
});
app.on("exit", (code) => process.exit(code ?? 0));
process.on("SIGTERM", () => app.kill("SIGTERM"));
process.on("SIGINT", () => app.kill("SIGINT"));
