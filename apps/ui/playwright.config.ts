import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  timeout: 30_000,
  fullyParallel: false,
  retries: 0,
  use: {
    baseURL: "http://127.0.0.1:4188",
    viewport: { width: 1280, height: 720 },
    headless: true,
  },
  webServer: {
    command: "pnpm exec vite --host 127.0.0.1 --port 4188 --strictPort",
    url: "http://127.0.0.1:4188",
    reuseExistingServer: false,
    timeout: 60_000,
    env: {
      VITE_MOCK_MODE: "1",
    },
  },
});
