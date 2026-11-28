import { fail, getDeps, isUuid, json, options, route } from "@/lib/server";
import { reportView } from "@/lib/views";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;
export const OPTIONS = options;

type Ctx = { params: Promise<{ runId: string }> };

/** The exact final email text (a preview until the run is final). */
export const GET = route(async (_req: Request, { params }: Ctx) => {
  const { runId } = await params;
  if (!isUuid(runId)) return fail(404, `No run with id "${runId}".`);
  const v = await reportView(getDeps(), runId);
  return v ? json(v) : fail(404, `No run with id "${runId}".`);
});
