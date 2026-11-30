import { processDue } from "@/lib/engine";
import { READ_WAIT_MS } from "@/lib/views";
import { fail, getDeps, isUuid, json, options, route } from "@/lib/server";
import { publicEmail } from "@/lib/views";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;
export const OPTIONS = options;

type Ctx = { params: Promise<{ runId: string }> };

/** Every email for this run (sent or recorded), oldest first. */
export const GET = route(async (_req: Request, { params }: Ctx) => {
  const { runId } = await params;
  if (!isUuid(runId)) return fail(404, `No run with id "${runId}".`);
  const deps = getDeps();
  await processDue(deps, runId, READ_WAIT_MS).catch(() => undefined);
  const run = await deps.store.getRun(runId);
  if (!run) return fail(404, `No run with id "${runId}".`);
  const emails = await deps.store.getEmails(runId);
  return json({ ok: true, run_id: runId, event_id: run.event_id, final: run.status === "final", count: emails.length, emails: emails.map(publicEmail) });
});
