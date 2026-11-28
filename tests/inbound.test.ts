import { Webhook } from "svix";
import { afterEach, describe, expect, it } from "vitest";
import { POST } from "../app/api/inbound/route";

const secret = "whsec_" + Buffer.from("k".repeat(32)).toString("base64");
const signed = (body: string) => {
  const ts = new Date();
  return new Request("http://x/api/inbound", {
    method: "POST",
    body,
    headers: { "svix-id": "m1", "svix-timestamp": String(Math.floor(ts.getTime() / 1000)), "svix-signature": new Webhook(secret).sign("m1", ts, body) },
  });
};

describe("inbound webhook", () => {
  afterEach(() => {
    delete process.env.RESEND_WEBHOOK_SECRET;
  });
  it("rejects a bad signature with JSON 401", async () => {
    process.env.RESEND_WEBHOOK_SECRET = secret;
    const res = await POST(new Request("http://x", { method: "POST", body: "{}", headers: { "svix-id": "a", "svix-timestamp": "1", "svix-signature": "v1,x" } }), undefined as never);
    expect(res.status).toBe(401);
  });
  it("accepts a signed event and ignores unknown senders (no crash)", async () => {
    process.env.RESEND_WEBHOOK_SECRET = secret;
    const res = await POST(signed(JSON.stringify({ type: "email.received", data: { email_id: "", from: "a@b.invalid", to: ["x@y.invalid"], subject: "hi" } })), undefined as never);
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ ok: true, matched: false });
  });
});
