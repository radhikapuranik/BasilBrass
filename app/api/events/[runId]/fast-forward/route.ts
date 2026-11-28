import { fastForward } from "@/lib/engine";
import { fail, getDeps, isUuid, json, options, readJson, route } from "@/lib/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;
export const OPTIONS = options;

type Ctx = { params: Promise<{ runId: string }> };

/** Demo control: move this run's clock forward {minutes} (reminders and close happen in order). */
export const POST = route(async (req: Request, { params }: Ctx) => {
  const { runId } = await params;
  if (!isUuid(runId)) return fail(404, `No run with id "${runId}".`);
  const body = await readJson(req);
  const url = new URL(req.url);
  const minutes = Number(body?.minutes ?? url.searchParams.get("minutes"));
  if (!Number.isFinite(minutes) || minutes <= 0 || minutes > 100000) return fail(400, "Give \"minutes\" as a positive number.");
  const r = await fastForward(getDeps(), runId, minutes);
  if (!r) return fail(404, `No run with id "${runId}".`);
  return json({ ok: true, minutes, result: r });
});
