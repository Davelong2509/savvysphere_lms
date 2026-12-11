import { defineConfig, devices } from "@playwright/test";

const baseURL = "http://127.0.0.1:3100";
const liveURL = "http://127.0.0.1:3101";
const liveBoundaries = /live-boundaries\.spec\.ts/;
const withoutProvider = {
  NEXT_PUBLIC_SUPABASE_URL: "",
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "",
  SUPABASE_SECRET_KEY: "",
};

export default defineConfig({
  testDir: "./tests/e2e",
  forbidOnly: Boolean(process.env.CI),
  use: {
    baseURL,
    trace: "retain-on-failure",
    launchOptions: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH
      ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH }
      : undefined,
  },
  projects: [
    { name: "desktop", testIgnore: liveBoundaries, use: { ...devices["Desktop Chrome"] } },
    { name: "tablet", testIgnore: liveBoundaries, use: { ...devices["iPad Mini"], defaultBrowserType: "chromium" } },
    { name: "mobile", testIgnore: liveBoundaries, use: { ...devices["Pixel 7"], defaultBrowserType: "chromium" } },
    { name: "live-boundaries", testMatch: liveBoundaries, use: { ...devices["Desktop Chrome"], baseURL: liveURL } },
  ],
  webServer: [
    {
      command: "npm run start -- --hostname 127.0.0.1 --port 3100",
      url: `${baseURL}/api/health`,
      env: { ...withoutProvider, LMS_PREVIEW_MODE: "true" },
    },
    {
      command: "npm run start -- --hostname 127.0.0.1 --port 3101",
      url: `${liveURL}/api/health`,
      env: { ...withoutProvider, LMS_PREVIEW_MODE: "false" },
    },
  ],
});
