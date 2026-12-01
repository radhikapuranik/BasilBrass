// Reads guest replies from the app's Gmail inbox on every tick and feeds them to the same pipeline as the reply link and
// the test API. Idempotent: a Gmail message is processed once (gmail_seen + the reply table's provider-id check), then
// labelled "RSVP-Processed" so the next search skips it.
import type { Deps } from "../engine";
import { ingestReply } from "../engine";
import { bodies, getMessage, header, listUnprocessed, markProcessed } from "./gmail";

const BOUNCE_FROM = /mailer-daemon|postmaster|mail delivery subsystem/i;

export async function pollInbox(deps: Deps, opts: { fetchImpl?: typeof fetch; max?: number } = {}) {
  const f = opts.fetchImpl ?? fetch;
  const open = await deps.store.openRunIds(50);
  if (!open.length) return { checked: 0, processed: 0, bounces: 0, ignored: 0 };
  // Search from the oldest open run's upload time.
  let since = Date.now();
  for (const id of open) {
    const r = await deps.store.getRun(id);
    if (r) since = Math.min(since, Date.parse(r.uploaded_at));
  }
  const ids = (await listUnprocessed(new Date(since).toISOString(), f)).slice(0, opts.max ?? 25);
  let processed = 0, bounces = 0, ignored = 0;
  for (const id of ids) {
    try {
      const m = await getMessage(id, f);
      const from = header(m, "From");
      const { text, html } = bodies(m);
      if (BOUNCE_FROM.test(from)) {
        // Delivery failure: mark the guest's last email failed (found through the thread), never reply.
        const g = await deps.store.findGuestByThreadId(m.threadId);
        if (g) await deps.store.markLatestEmailFailed(g.id, "Gmail bounce: the guest's address did not accept the email.");
        bounces++;
      } else {
        // Remember the guest's own Message-ID so the reply-back threads under it.
        const g = await deps.store.findGuestByThreadId(m.threadId);
        const mid = header(m, "Message-ID");
        if (g && mid) {
          const refs = [g.thread_refs, mid].filter(Boolean).join(" ").split(" ").slice(-20).join(" ");
          await deps.store.setGuestThread(g.id, { thread_id: m.threadId, last_message_id: mid, thread_refs: refs });
        }
        const headers: Record<string, string> = {};
        for (const h of m.payload?.headers ?? []) headers[h.name.toLowerCase()] = h.value;
        const r = await ingestReply(deps, {
          source: "email",
          email: from,
          to: [header(m, "To"), header(m, "Delivered-To")].filter(Boolean),
          subject: header(m, "Subject"),
          text, html, headers,
          providerMessageId: `gmail:${m.id}`,
          receivedAt: m.internalDate ? new Date(Number(m.internalDate)).toISOString() : null,
          threadId: m.threadId,
        });
        if (r.ignored_reason) ignored++; else processed++;
        await deps.store.markGmailSeen(m.id); // after processing: a crash before this line is safe (duplicate provider id is ignored)
      }
      await markProcessed(id, f);
    } catch (e) {
      console.error("[gmail poll]", String((e as Error)?.message ?? e).slice(0, 200)); // left unlabelled: retried next tick
    }
  }
  return { checked: ids.length, processed, bounces, ignored };
}
