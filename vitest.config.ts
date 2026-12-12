import { defineConfig } from "vitest/config";
export default defineConfig({
  test: {
    include: ["test/**/*.test.ts"],
    env: {
      BIVON_DB: ":memory:",
      APP_ENCRYPTION_KEY: "test-encryption-key-with-at-least-32-chars",
      APP_URL: "http://127.0.0.1:8895",
    },
  },
});
