import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "e2e",
  timeout: 90_000,
  workers: 1,
  use: { baseURL: "http://127.0.0.1:8895" },
  webServer: {
    command: "npm run build && rm -f /tmp/bivon-e2e.db && node scripts/e2e-server.mjs",
    url: "http://127.0.0.1:8895/api/health",
    timeout: 180_000,
    reuseExistingServer: false,
  },
});
