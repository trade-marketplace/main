import { defineConfig, devices } from "@playwright/test";

// A missing opt-in must fail this dedicated job instead of reporting a green, skipped suite.
if (!process.env.WHOLE_FLOW_E2E_APP_URL || !process.env.WHOLE_FLOW_E2E_DATABASE_URL) {
  throw Error("Whole-flow requires WHOLE_FLOW_E2E_APP_URL and WHOLE_FLOW_E2E_DATABASE_URL (docs/TESTING.md).");
}

// Only this opt-in journey; its fixture owns its app/services, so no ordinary preview servers are needed.
export default defineConfig({
  testDir: "..", testMatch: "whole-flow-signed-in.spec.ts", workers: 1, retries: 0,
  outputDir: "../../../test-results/whole-flow",
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: { ...devices["Desktop Chrome"], baseURL: "http://127.0.0.1:3140", screenshot: "only-on-failure",
    // The sign-off step opens a signed PDF in a new tab. The headless shell leaves it at about:blank.
    // Use full Chromium in headless mode so the real navigation and PDF assertions run in CI.
    launchOptions: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH
      ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH }
      : { channel: "chromium" } },
});
