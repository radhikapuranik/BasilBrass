import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "e2e",
  timeout: 90_000,
  use: { baseURL: process.env.BASE_URL || "http://localhost:3000", trace: "off" },
  reporter: [["list"]],
});
