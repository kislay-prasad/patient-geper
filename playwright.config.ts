import { defineConfig, devices } from "@playwright/test";

// Browser tests drive the PRODUCTION build (with its content security policy) against the disposable dev backend:
//   scripts/dev-backend/stack.sh up && npm run build && npm run test:e2e
const PORT = 4180;

export default defineConfig({
  testDir: "tests/e2e",
  workers: 1,
  reporter: [["list"]],
  // PLAYWRIGHT_CHANNEL=chrome|msedge uses an installed browser; leave unset for Playwright's own Chromium.
  use: { baseURL: `http://localhost:${PORT}`, channel: process.env.PLAYWRIGHT_CHANNEL || undefined, trace: "off" },
  webServer: {
    command: "npm run preview",
    url: `http://localhost:${PORT}/app/`,
    env: { GEPER_UI_PORT: String(PORT), GEPER_API_URL: process.env.GEPER_API_URL ?? "http://127.0.0.1:8765", GEPER_DIRECTORY_URL: process.env.GEPER_DIRECTORY_URL ?? "http://127.0.0.1:8865", GEPER_BOOKING_URL: process.env.GEPER_BOOKING_URL ?? "http://127.0.0.1:8965" },
    reuseExistingServer: false,
  },
  projects: [
    { name: "desktop", use: { viewport: { width: 1440, height: 900 } } },
    { name: "tablet", use: { viewport: { width: 820, height: 1180 }, hasTouch: true } },
    { name: "mobile", use: { ...devices["Pixel 7"] } },
  ],
});
