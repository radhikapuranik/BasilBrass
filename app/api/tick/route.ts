import { processAll } from "@/lib/engine";
import { gmailConfigured } from "@/lib/email/gmail";
import { pollInbox } from "@/lib/email/poll";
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
  // Read new guest replies from the Gmail inbox first, then move every open run along.
  const inbox = gmailConfigured() ? await pollInbox(deps).catch((e) => ({ error: String((e as Error)?.message ?? e).slice(0, 200) })) : null;
  const res = await processAll(deps, 40_000);
  await deps.store.logTick(source, null, { open_runs: res.open_runs, processed: res.processed, finalized: res.finalized, inbox }).catch(() => undefined);
  return json({ ok: true, ...res, inbox });
});

export const GET = handler;
export const POST = handler;
