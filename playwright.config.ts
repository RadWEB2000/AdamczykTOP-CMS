import { defineConfig } from "@playwright/test";
// Two parts of the suite can run at once on separate ports.
const url = "http://127.0.0.1:" + (process.env.NEXUS_TEST_PORT || 4312);
export default defineConfig({
  testDir: "tests",
  testMatch: /.*\.spec\.ts/,
  webServer: {
    command: "node tests/ui-server.mjs",
    url,
    reuseExistingServer: false,
  },
  workers: 1,
  timeout: 45000,
  use: {
    channel: "chrome",
    baseURL: url,
    locale: "pl-PL",
    actionTimeout: 7000,
    viewport: { width: 1440, height: 960 },
  },
});
