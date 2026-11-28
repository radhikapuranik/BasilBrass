/** Sends a signed fake `email.received` event to the live webhook (checks signature handling). */
import fs from "fs";
import { Webhook } from "svix";
for (const line of fs.readFileSync(".env.local", "utf8").split("\n")) {
  const m = /^([A-Z_]+)=(.*)$/.exec(line);
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^"|"$/g, "");
}
const url = (process.env.CHECK_URL || "https://basilbrass.vercel.app") + "/api/inbound";
const payload = JSON.stringify({ type: "email.received", created_at: new Date().toISOString(), data: { email_id: "00000000-0000-0000-0000-000000000000", from: "stranger@nowhere.invalid", to: ["x@y.invalid"], subject: "hello" } });
const id = "msg_" + Date.now();
const ts = new Date();
const sig = new Webhook(process.env.RESEND_WEBHOOK_SECRET!).sign(id, ts, payload);
(async () => {
  const good = await fetch(url, { method: "POST", body: payload, headers: { "content-type": "application/json", "svix-id": id, "svix-timestamp": String(Math.floor(ts.getTime() / 1000)), "svix-signature": sig } });
  console.log("signed:", good.status, await good.text());
  const bad = await fetch(url, { method: "POST", body: payload, headers: { "content-type": "application/json", "svix-id": id, "svix-timestamp": String(Math.floor(ts.getTime() / 1000)), "svix-signature": "v1,AAAA" } });
  console.log("bad signature:", bad.status, await bad.text());
})();
