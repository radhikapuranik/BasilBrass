import { processAll } from "@/lib/engine";
import { fail, getDeps, json, options, route } from "@/lib/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;
export const OPTIONS = options;

function authorized(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const auth = req.headers.get("authorization") || "";
  return auth === `Bearer ${secret}`;
}

const handler = route(async (req: Request) => {
  if (!authorized(req)) return fail(401, "Unauthorized. Send Authorization: Bearer <CRON_SECRET>.");
  const deps = getDeps();
  const source = new URL(req.url).searchParams.get("source") || "tick";
  const res = await processAll(deps, 45_000);
  await deps.store.logTick(source, null, { open_runs: res.open_runs, processed: res.processed, finalized: res.finalized }).catch(() => undefined);
  return json({ ok: true, ...res });
});

export const GET = handler;
export const POST = handler;
