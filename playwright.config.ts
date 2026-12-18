import { defineConfig } from "@playwright/test";

const PORT = 3100;

export default defineConfig({
  testDir: "tests/e2e",
  // Every test makes its own data, so they can run side by side.
  fullyParallel: true,
  workers: 4,
  globalSetup: "./tests/e2e/global-setup.ts",
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    // Uses the Chrome already installed on this computer.
    channel: "chrome",
    trace: "retain-on-failure",
  },
  // Tests the production build: run "npm run build" first.
  webServer: {
    command: `npm run start -- -p ${PORT}`,
    url: `http://127.0.0.1:${PORT}`,
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
