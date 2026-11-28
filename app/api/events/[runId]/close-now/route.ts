import { closeNow } from "@/lib/engine";
import { fail, getDeps, isUuid, json, options, route } from "@/lib/server";
import { reportView } from "@/lib/views";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;
export const OPTIONS = options;

type Ctx = { params: Promise<{ runId: string }> };

/** Demo control: close the RSVP window now and finalize (this run only). */
export const POST = route(async (_req: Request, { params }: Ctx) => {
  const { runId } = await params;
  if (!isUuid(runId)) return fail(404, `No run with id "${runId}".`);
  const deps = getDeps();
  const r = await closeNow(deps, runId);
  if (!r) return fail(404, `No run with id "${runId}".`);
  const report = await reportView(deps, runId);
  return json({ ok: true, result: r, report });
});
