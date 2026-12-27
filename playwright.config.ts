import { defineConfig, devices } from "@playwright/test";

const baseURL = "http://127.0.0.1:3000";

export default defineConfig({
  testDir: "./tests/e2e",
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  use: { baseURL },
  projects: [
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        launchOptions: { ignoreDefaultArgs: ["--disable-back-forward-cache"] },
      },
    },
  ],
  webServer: {
    command: `npm run ${process.env.CI ? "start" : "dev"} -- --hostname 127.0.0.1 --port 3000`,
    url: baseURL,
    reuseExistingServer: !process.env.CI,
    env: { ARUS_TEST_SUPABASE_SECRET_KEY: "" },
  },
});
