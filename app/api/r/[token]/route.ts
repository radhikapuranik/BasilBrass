import { ingestReply } from "@/lib/engine";
import { fail, getDeps, json, options, readJson, route } from "@/lib/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;
export const OPTIONS = options;

type Ctx = { params: Promise<{ token: string }> };

/** The personal reply link form posts here: {text}. Never reveals other guests. */
export const POST = route(async (req: Request, { params }: Ctx) => {
  const { token } = await params;
  const body = await readJson(req);
  const text = String(body?.text ?? "").slice(0, 5000);
  if (!text.trim()) return fail(400, "Please type your answer first.");
  const deps = getDeps();
  const guest = await deps.store.findGuestByToken(token);
  if (!guest) return fail(404, "This reply link is not valid.");
  const r = await ingestReply(deps, { source: "link", token: guest.token, runId: guest.run_id, text });
  if (r.ignored_reason === "after_close") return json({ ok: false, closed: true, errors: ["Sorry, the RSVP for this event has closed."] }, 409);
  if (!r.ok && r.status >= 500) return fail(503, "We couldn't save your answer just now. Please try again in a minute.");
  return json({ ok: true, message: "Thank you! Your answer has been received." });
});
