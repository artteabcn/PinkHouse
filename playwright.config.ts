import { defineConfig, devices } from "@playwright/test";

// Uses the installed Edge so no browser is downloaded; PW_CHANNEL=chrome also works.
const channel = process.env.PW_CHANNEL ?? "msedge";
const baseURL = `http://127.0.0.1:${process.env.E2E_PORT ?? "8799"}`;

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  reporter: "list",
  use: { baseURL, trace: "retain-on-failure" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], channel } },
    { name: "phone", use: { ...devices["Pixel 7"], channel } },
  ],
  webServer: {
    command: "node e2e/serve.mjs",
    url: `${baseURL}/robots.txt`,
    reuseExistingServer: false,
    timeout: 600_000,
    stdout: "pipe",
  },
});
