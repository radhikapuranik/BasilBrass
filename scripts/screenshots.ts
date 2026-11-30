/**
 * Design QA screenshots: every page at 360 / 768 / 1440 px, light and dark.
 * Usage: BASE_URL=http://localhost:3100 OUT=docs/screenshots npx tsx scripts/screenshots.ts
 * Creates a demo event through the public API first (uses sample files from /public/samples).
 */
import fs from "fs";
import path from "path";
import { chromium } from "@playwright/test";

const BASE = process.env.BASE_URL ?? "http://localhost:3100";
const OUT = process.env.OUT ?? "docs/screenshots";
const ONLY = process.env.ONLY?.split(",");

async function api(p: string, body?: unknown) {
  const r = await fetch(BASE + p, body ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) } : {});
  return r.json();
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const file = fs.readFileSync("public/samples/demo_10_guests_capacity_8.xlsx");
  const up = await api("/api/events", { filename: "demo_10_guests_capacity_8.xlsx", file_base64: file.toString("base64") });
  const id = up.run_id as string;
  for (const [g, t] of [
    ["G002", "yes with my wife"],
    ["G003", "maybe, let me check"],
    ["G004", "yess +1"],
    ["G005", "leave me alone"],
    ["G006", "Coming with my husband and two kids, all veg"],
    ["G007", "yes +2"],
  ])
    await api(`/api/events/${id}/replies`, { guest_id: g, text: t });
  const closed = await api("/api/events", { filename: "t.xlsx", file_base64: fs.readFileSync("public/template.xlsx").toString("base64") });
  await api(`/api/events/${closed.run_id}/close-now`, {});
  const guest = (await api(`/api/events/${id}`)).guests[0].reply_link.split("/r/")[1];

  const pages: [string, string, ((p: import("@playwright/test").Page) => Promise<void>)?][] = [
    ["home", "/"],
    ["events", "/events"],
    ["event-guests", `/events/${id}`],
    ["event-outbox", `/events/${id}`, async (p) => p.getByRole("tab", { name: /Outbox/ }).click()],
    ["event-report", `/events/${closed.run_id}`, async (p) => p.getByRole("tab", { name: /Final report/ }).click()],
    ["event-demo", `/events/${id}`, async (p) => p.getByRole("tab", { name: /Demo/ }).click()],
    ["reply", `/r/${guest}`],
    ["how", "/how-it-works"],
    ["api", "/api-docs"],
    ["about", "/about"],
    ["404", "/nope"],
  ];
  const browser = await chromium.launch();
  for (const scheme of ["light", "dark"] as const)
    for (const w of [360, 768, 1440]) {
      const ctx = await browser.newContext({ viewport: { width: w, height: w < 500 ? 780 : 900 }, colorScheme: scheme, reducedMotion: "reduce" });
      const page = await ctx.newPage();
      for (const [name, url, act] of pages) {
        if (ONLY && !ONLY.includes(name)) continue;
        await page.goto(BASE + url, { waitUntil: "networkidle" });
        if (act) await act(page);
        await page.waitForTimeout(400);
        await page.screenshot({ path: path.join(OUT, `${name}-${w}-${scheme}.png`), fullPage: true });
      }
      await ctx.close();
    }
  await browser.close();
  console.log("run", id, "closed", closed.run_id);
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
