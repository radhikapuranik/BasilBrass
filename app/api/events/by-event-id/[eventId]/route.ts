import { fail, getDeps, json, options, route } from "@/lib/server";
import { runView } from "@/lib/views";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;
export const OPTIONS = options;

type Ctx = { params: Promise<{ eventId: string }> };

/** The latest run for an Event ID (Event IDs may be re-used across uploads). */
export const GET = route(async (_req: Request, { params }: Ctx) => {
  const eventId = decodeURIComponent((await params).eventId);
  const deps = getDeps();
  const run = await deps.store.latestRunByEventId(eventId);
  if (!run) return fail(404, `No run found for Event ID "${eventId}".`);
  const v = await runView(deps, run.id);
  return v ? json(v) : fail(404, `No run found for Event ID "${eventId}".`);
});
