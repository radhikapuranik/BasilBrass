import { fail, getDeps, isUuid, json, options, route } from "@/lib/server";
import { runView } from "@/lib/views";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;
export const OPTIONS = options;

type Ctx = { params: Promise<{ runId: string }> };

export const GET = route(async (_req: Request, { params }: Ctx) => {
  const { runId } = await params;
  if (!isUuid(runId)) return fail(404, `No run with id "${runId}".`);
  const v = await runView(getDeps(), runId);
  return v ? json(v) : fail(404, `No run with id "${runId}".`);
});
