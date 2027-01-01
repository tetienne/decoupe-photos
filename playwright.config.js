import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "tests",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  timeout: 45_000,
  reporter: process.env.CI ? [["list"], ["github"]] : "list",
  use: { browserName: "chromium", viewport: { width: 1280, height: 800 }, locale: "fr-FR" },
});
