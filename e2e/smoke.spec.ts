import path from "path";
import { expect, test } from "@playwright/test";

test("pages open without a login wall", async ({ page }) => {
  for (const p of ["/", "/events", "/about", "/api-docs"]) {
    const res = await page.goto(p);
    expect(res?.status(), p).toBe(200);
    await expect(page.locator("header")).toContainText("Basil");
  }
  const nf = await page.goto("/definitely-not-here");
  expect(nf?.status()).toBe(404);
  await expect(page.getByText("Page not found")).toBeVisible();
});

test("broken file shows clear errors and sends nothing", async ({ page }) => {
  await page.goto("/");
  await page.setInputFiles("input[type=file]", path.join(__dirname, "../public/samples/broken_guest_list.xlsx"));
  await expect(page.getByText("We couldn't use this file")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText("No emails were sent to guests.")).toBeVisible();
  await expect(page.getByText(/Row 3 \(G002\): email is missing/)).toBeVisible();
});

test("upload template → dashboard → reply → close → final report", async ({ page, request }) => {
  await page.goto("/");
  await page.setInputFiles("input[type=file]", path.join(__dirname, "../public/template.xlsx"));
  await expect(page.getByText(/EV-01: 1 invitation sent/)).toBeVisible({ timeout: 30_000 });
  await page.getByRole("link", { name: /Open the event dashboard/ }).click();
  await expect(page.getByRole("heading", { name: "Annual Client Dinner" })).toBeVisible({ timeout: 30_000 });
  const runId = page.url().split("/events/")[1];
  const r = await request.post(`/api/events/${runId}/replies`, { data: { guest_id: "G001", text: "Yes, coming with my wife. I'm vegetarian." } });
  expect((await r.json()).final_status).toBe("ATTENDING");
  const c = await request.post(`/api/events/${runId}/close-now`);
  expect(c.ok()).toBeTruthy();
  const rep = await (await request.get(`/api/events/${runId}/report`)).json();
  expect(rep.final).toBe(true);
  expect(rep.subject).toBe("[EV-01] Final headcount");
  expect(rep.body).toBe("G001 | ATTENDING | 2\n\nTotal headcount: 2\n\nDietary requirements:\nVegetarian: 1\nNone: 1");
  await page.reload();
  await page.getByRole("tab", { name: "Final report" }).click();
  await expect(page.getByText("G001 | ATTENDING | 2")).toBeVisible();
});

test("API errors are JSON, never HTML", async ({ request }) => {
  for (const [m, p, s] of [["GET", "/api/nope", 404], ["GET", "/api/events/not-a-run", 404], ["GET", "/api/tick", 401]] as const) {
    const res = m === "GET" ? await request.get(p) : await request.post(p);
    expect(res.status(), p).toBe(s);
    expect(res.headers()["content-type"]).toContain("application/json");
    expect((await res.json()).ok).toBe(false);
  }
});
