import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "tests",
  testMatch: /.*\.spec\.ts/,
  webServer: {
    command: "node tests/ui-server.mjs",
    url: "http://127.0.0.1:4312",
    reuseExistingServer: false,
  },
  workers: 1,
  timeout: 45000,
  use: {
    channel: "chrome",
    baseURL: "http://127.0.0.1:4312",
    locale: "pl-PL",
    actionTimeout: 7000,
    viewport: { width: 1440, height: 960 },
  },
});
