import { defineConfig } from "@playwright/test";

const { CI, CHANNEL } = process.env;

export default defineConfig({
  testDir: "tests",
  fullyParallel: true,
  forbidOnly: Boolean(CI),
  // un test qui échoue une fois sur deux est un test à réparer, pas à relancer
  retries: 0,
  timeout: 45_000,
  reporter: CI ? [["list"], ["github"], ["html", { open: "never" }]] : "list",
  use: {
    browserName: "chromium",
    // CHANNEL=chrome ou msedge : le vrai navigateur installé, au lieu de Chromium
    ...(CHANNEL ? { channel: CHANNEL } : {}),
    viewport: { width: 1280, height: 800 },
    locale: "fr-FR",
  },
});
