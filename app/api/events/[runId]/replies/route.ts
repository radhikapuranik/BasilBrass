import { ingestReply } from "@/lib/engine";
import { fail, getDeps, isUuid, json, options, readJson, route } from "@/lib/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;
export const OPTIONS = options;

type Ctx = { params: Promise<{ runId: string }> };

/** Inject a guest reply (same pipeline as email): {guest_id | email | token, text, received_at?, subject?} */
export const POST = route(async (req: Request, { params }: Ctx) => {
  const { runId } = await params;
  if (!isUuid(runId)) return fail(404, `No run with id "${runId}".`);
  const body = await readJson(req);
  if (!body) return fail(400, "The request body must be a JSON object.");
  const deps = getDeps();
  if (!(await deps.store.getRun(runId))) return fail(404, `No run with id "${runId}".`);
  const guestId = body.guest_id != null ? String(body.guest_id) : null;
  const email = body.email != null ? String(body.email) : body.from != null ? String(body.from) : null;
  const token = body.token != null ? String(body.token) : null;
  if (!guestId && !email && !token) return fail(400, "Say which guest: give guest_id, email or token.");
  if (body.text == null && body.html == null && body.reply == null) return fail(400, "Missing \"text\" (the guest's reply).");
  if (body.received_at != null && Number.isNaN(Date.parse(String(body.received_at)))) return fail(400, "received_at is not a valid date/time (use ISO 8601).");
  const r = await ingestReply(deps, {
    source: "api",
    runId,
    guestId,
    email,
    token,
    text: String(body.text ?? body.reply ?? ""),
    html: body.html != null ? String(body.html) : null,
    subject: body.subject != null ? String(body.subject) : null,
    receivedAt: body.received_at != null ? String(body.received_at) : null,
    providerMessageId: body.message_id != null ? `api:${String(body.message_id)}` : null,
  });
  if (r.status === 404) return fail(404, r.error ?? "No matching guest in this run.");
  const { status, ...rest } = r;
  return json(rest, status);
});
