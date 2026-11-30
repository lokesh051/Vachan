import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/browser",
  workers: 1,
  timeout: 60000,
  use: {
    baseURL: "http://127.0.0.1:5184",
    browserName: "chromium",
    ...(process.env.PLAYWRIGHT_CHROME ? { channel: "chrome" } : {}),
    trace: "retain-on-failure",
  },
  webServer: {
    command: "npm run dev -- --host 127.0.0.1 --port 5184 --strictPort --bypass-lock",
    url: "http://127.0.0.1:5184",
    reuseExistingServer: false,
    env: {
      VITE_SUPABASE_URL: "http://127.0.0.1:54321",
      VITE_SUPABASE_PUBLISHABLE_KEY: "test-public-key-not-a-secret",
    },
  },
});
