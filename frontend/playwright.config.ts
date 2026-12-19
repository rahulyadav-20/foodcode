import { defineConfig } from "@playwright/test";

const PORT = 3100;

export default defineConfig({
  testDir: "tests/e2e",
  // Every test makes its own data, so they can run side by side.
  fullyParallel: true,
  // Some specs wait their turn: the screenshots would otherwise load photos
  // another test is deleting, the sections test adds to the menu, and the
  // settings tests change how ordering behaves for everyone.
  projects: [
    { name: "behaviour", testIgnore: ["**/screens.spec.ts", "**/sections.spec.ts", "**/settings.spec.ts"] },
    { name: "after", testMatch: ["**/screens.spec.ts", "**/sections.spec.ts"], dependencies: ["behaviour"] },
    { name: "last", testMatch: ["**/settings.spec.ts"], dependencies: ["after"] },
  ],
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
    // Every test comes from this one computer, faster than any visitor. Tests
    // change the database behind the website's back, so it keeps nothing.
    env: {
      REQUEST_LIMIT_PAGES: "100000",
      REQUEST_LIMIT_FORMS: "100000",
      REQUEST_LIMIT_TOTAL: "100000",
      SITE_CACHE_SECONDS: process.env.SITE_CACHE_SECONDS ?? "0",
    },
  },
});
