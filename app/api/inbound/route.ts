import { Webhook } from "svix";
import { ingestReply } from "@/lib/engine";
import { fail, getDeps, json, options, route } from "@/lib/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;
export const OPTIONS = options;

interface Received {
  id?: string;
  from?: string;
  to?: string[] | string;
  subject?: string;
  text?: string | null;
  html?: string | null;
  headers?: Record<string, string> | null;
  message_id?: string;
  reply_to?: string[] | string | null;
  created_at?: string;
}

async function fetchReceived(id: string): Promise<Received | null> {
  const key = process.env.RESEND_API_KEY;
  if (!key) return null;
  for (let i = 0; i < 3; i++) {
    try {
      const res = await fetch(`https://api.resend.com/emails/receiving/${encodeURIComponent(id)}`, { headers: { Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(10000) });
      if (res.ok) return (await res.json()) as Received;
      if (res.status !== 429 && res.status < 500) return null;
    } catch {
      /* retry */
    }
    await new Promise((r) => setTimeout(r, 1000 * (i + 1)));
  }
  return null;
}

/** Resend webhook: email.received (guest replies) and email.bounced. Signature verified. */
export const POST = route(async (req: Request) => {
  const secret = process.env.RESEND_WEBHOOK_SECRET;
  if (!secret) return fail(503, "Inbound email is not configured (RESEND_WEBHOOK_SECRET missing).");
  const payload = await req.text();
  let event: { type?: string; data?: Record<string, unknown> };
  try {
    new Webhook(secret).verify(payload, {
      "svix-id": req.headers.get("svix-id") ?? "",
      "svix-timestamp": req.headers.get("svix-timestamp") ?? "",
      "svix-signature": req.headers.get("svix-signature") ?? "",
    });
  } catch {
    return fail(401, "Invalid webhook signature.");
  }
  try {
    event = JSON.parse(payload) as typeof event;
  } catch {
    return fail(400, "Webhook body is not valid JSON.");
  }
  const deps = getDeps();
  const data = event.data ?? {};
  if (event.type === "email.bounced" || event.type === "email.failed") {
    const id = String(data.email_id ?? "");
    if (id) await deps.store.markEmailFailedByProviderId(id, `Delivery failed (${event.type}).`);
    return json({ ok: true, handled: event.type });
  }
  if (event.type !== "email.received") return json({ ok: true, ignored: event.type ?? "unknown" });

  const emailId = String(data.email_id ?? "");
  const full = emailId ? await fetchReceived(emailId) : null;
  const toList = ([] as string[]).concat((full?.to ?? data.to ?? []) as string[], (data.received_for ?? []) as string[]);
  const r = await ingestReply(deps, {
    source: "email",
    email: String(full?.from ?? data.from ?? ""),
    to: toList,
    subject: String(full?.subject ?? data.subject ?? ""),
    text: full?.text ?? "",
    html: full?.html ?? "",
    headers: full?.headers ?? null,
    providerMessageId: emailId || String(data.message_id ?? "") || null,
  });
  // Always 200 so Resend does not retry a message we deliberately ignored.
  return json({ ok: true, matched: r.status !== 404, ignored_reason: r.ignored_reason ?? null, decision: r.decision ?? null });
});
