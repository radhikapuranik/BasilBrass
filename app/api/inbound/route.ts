import { json, options, route } from "@/lib/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const OPTIONS = options;

/**
 * Kept so the route list does not change. Replies are no longer pushed here by a webhook: the app reads them from its own
 * Gmail inbox on every tick (lib/email/poll.ts). The reply link /r/<token> and the test API still work as before.
 */
export const POST = route(async () => json({ ok: true, ignored: "inbound email is read from the Gmail inbox on every tick; no webhook is used" }));
