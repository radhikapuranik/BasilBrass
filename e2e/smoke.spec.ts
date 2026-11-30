import fs from "fs";
import path from "path";
import { expect, test } from "@playwright/test";

const sample = (f: string) => path.join(__dirname, "../public", f);

test("every page opens without a login wall", async ({ page }) => {
  for (const p of ["/", "/events", "/how-it-works", "/about", "/api-docs"]) {
    const res = await page.goto(p);
    expect(res?.status(), p).toBe(200);
    await expect(page.locator("header.topbar")).toContainText("Basil");
    await expect(page.getByRole("status").first()).toBeVisible(); // "what happens next" strip
  }
  const nf = await page.goto("/definitely-not-here");
  expect(nf?.status()).toBe(404);
  await expect(page.getByText("This page isn't on the guest list")).toBeVisible();
});

test("home explains itself: headline, 4 steps, upload zone, template", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Upload your guest list. We'll get you a headcount you can trust.");
  for (const s of ["Upload the Excel", "We email every guest", "Guests reply in their own words", "You get one Final headcount"]) await expect(page.getByRole("heading", { name: s })).toBeVisible();
  await expect(page.getByRole("button", { name: /Upload the guest list Excel file/ })).toBeVisible();
  await expect(page.getByRole("link", { name: "Download the template" })).toHaveAttribute("href", "/template.xlsx");
  // The tour can be opened and skipped from the keyboard.
  await page.getByRole("main").getByRole("button", { name: "How this works" }).click();
  await expect(page.getByRole("dialog")).toContainText("What this is");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("broken file: friendly errors, template button, nothing sent", async ({ page }) => {
  await page.goto("/");
  await page.setInputFiles("input[type=file]", sample("samples/broken_guest_list.xlsx"));
  await expect(page.getByText(/things? to fix in this file/)).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText("Nothing was sent to any guest.")).toBeVisible();
  await expect(page.getByText("Row 3 (G002) has no email.")).toBeVisible();
  await expect(page.locator(".result.bad").getByRole("link", { name: "Download the template" })).toBeVisible();
});

test("template upload → journey, counts, outbox → close → exact report card", async ({ page, request }) => {
  await page.goto("/");
  await page.setInputFiles("input[type=file]", sample("template.xlsx"));
  await expect(page.getByText(/EV-01: 1 invitation on the way/)).toBeVisible({ timeout: 30_000 });
  await page.getByRole("link", { name: /Open the event dashboard/ }).click();
  await expect(page.getByRole("heading", { name: "Annual Client Dinner" })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole("list", { name: "Event journey" })).toContainText("Reminder 1");
  await expect(page.getByRole("heading", { name: /Headcount/ })).toContainText("0 / 60 seats");
  await page.getByRole("tab", { name: /Outbox/ }).click();
  await expect(page.getByText("[EV-01] You're invited: Annual Client Dinner – please reply")).toBeVisible();

  const runId = page.url().split("/events/")[1];
  const r = await request.post(`/api/events/${runId}/replies`, { data: { guest_id: "G001", text: "Yes, coming with my wife. I'm vegetarian." } });
  expect((await r.json()).final_status).toBe("ATTENDING");
  await page.getByRole("tab", { name: /Demo/ }).click();
  await page.getByRole("button", { name: "Close RSVP now and send the final report" }).click();
  await expect(page.getByText(/RSVP closed. The Final headcount was sent/)).toBeVisible({ timeout: 30_000 });

  const rep = await (await request.get(`/api/events/${runId}/report`)).json();
  expect(rep.final).toBe(true);
  expect(rep.subject).toBe("[EV-01] Final headcount");
  expect(rep.body).toBe("G001 | ATTENDING | 2\n\nTotal headcount: 2\n\nDietary requirements:\nVegetarian: 1\nNone: 1");
  await page.getByRole("tab", { name: /Final report/ }).click();
  await expect(page.getByTestId("final-report").locator("pre")).toHaveText(rep.body);
});

test("demo replies are read and shown in plain words", async ({ page }) => {
  await page.goto("/");
  await page.setInputFiles("input[type=file]", sample("samples/demo_10_guests_capacity_8.xlsx"));
  await page.getByRole("link", { name: /Open the event dashboard/ }).click({ timeout: 30_000 });
  await page.getByRole("tab", { name: /Demo/ }).click();
  const send = async (guest: string, text: string, expectToast: RegExp) => {
    await page.getByLabel("Guest", { exact: true }).selectOption(guest);
    await page.getByLabel("Their reply, in their own words").fill(text);
    await page.getByRole("button", { name: "Send this reply" }).click();
    await expect(page.locator(".toast").last()).toContainText(expectToast, { timeout: 45_000 });
  };
  await send("G002", "yes with my wife", /Coming · bringing 1/);
  await send("G003", "maybe", /Not sure yet/);
  await send("G004", "yess +1", /Coming · bringing 1/);
  await send("G005", "leave me alone", /not to be contacted/);
  await page.getByRole("tab", { name: /Guests/ }).click();
  await expect(page.getByRole("row", { name: /Ananya/ })).toContainText("Opted out");
  await expect(page.getByRole("row", { name: /Priya/ })).toContainText("Waiting for clarification");
});

test("guest reply page works on a 360px phone", async ({ browser, request }) => {
  const up = await (await request.post("/api/events", { multipart: { file: { name: "t.xlsx", mimeType: "application/octet-stream", buffer: fs.readFileSync(sample("template.xlsx")) } } })).json();
  const v = await (await request.get(`/api/events/${up.run_id}`)).json();
  const link = new URL(v.guests[0].reply_link).pathname;
  const ctx = await browser.newContext({ viewport: { width: 360, height: 780 } });
  const page = await ctx.newPage();
  await page.goto(link);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("will you join us at Annual Client Dinner");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  await page.getByLabel("Your answer").fill("Sorry, I can't make it.");
  await page.getByRole("button", { name: "Send my answer" }).click();
  await expect(page.getByText("Thank you, we've got it!")).toBeVisible({ timeout: 30_000 });
  await ctx.close();
});

test("no page scrolls sideways at 360px", async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 360, height: 780 } });
  const page = await ctx.newPage();
  for (const p of ["/", "/events", "/how-it-works", "/api-docs", "/about"]) {
    await page.goto(p);
    expect(await page.evaluate(() => document.documentElement.scrollWidth), p).toBeLessThanOrEqual(360);
  }
  await ctx.close();
});

test("API errors are JSON, never HTML", async ({ request }) => {
  for (const [m, p, s] of [["GET", "/api/nope", 404], ["GET", "/api/events/not-a-run", 404], ["GET", "/api/tick", 401]] as const) {
    const res = m === "GET" ? await request.get(p) : await request.post(p);
    expect(res.status(), p).toBe(s);
    expect(res.headers()["content-type"]).toContain("application/json");
    expect((await res.json()).ok).toBe(false);
  }
});
