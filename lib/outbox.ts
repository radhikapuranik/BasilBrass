import { randomUUID } from "crypto";
import { isReservedTestAddress } from "./format";
import type { AppConfig } from "./env";
import type { Mailer, OutgoingMail } from "./mailer";
import type { Store } from "./store/types";
import type { EmailRecord, EmailType, Guest } from "./types";

export interface EmailIntent {
  key: string; // idempotency key: run, guest, type, number
  type: EmailType;
  run_id: string | null;
  guest_id: string | null;
  intended_to: string;
  intended_name: string;
  subject: string;
  body: string;
  reply_to?: string;
}

export interface OutboxDeps {
  store: Store;
  mailer: Mailer;
  config: AppConfig;
  now: () => Date;
}

/**
 * The ONLY way email leaves the system. Emails go to the REAL guest or host address (no redirect).
 * - Hard block: the recipient must be in `allowed` (this run's guests + host); anyone else (e.g. the caterer) is refused.
 * - Reserved test domains (example.com, *.test, *.invalid, localhost) are recorded only (status test_address): Gmail would bounce them.
 * - Threading: once a guest has a Gmail thread, every later email to them continues it (threadId, In-Reply-To, References,
 *   subject "Re: <first subject>", which still carries the [EV-xx] tag after "Re: ").
 * - Idempotency: a key that was already used is never sent again.
 */
export async function sendEmails(deps: OutboxDeps, intents: EmailIntent[], allowed: Set<string>): Promise<EmailRecord[]> {
  if (!intents.length) return [];
  const { config: cfg } = deps;
  const createdAt = deps.now().toISOString();
  const dayAgo = new Date(deps.now().getTime() - 24 * 3600 * 1000).toISOString();
  let budget = cfg.dailyCap;
  const needsReal = intents.some((i) => !isReservedTestAddress(i.intended_to));
  if (needsReal) budget = Math.max(0, cfg.dailyCap - (await deps.store.countRealSendsSince(dayAgo).catch(() => 0)));

  const allowedLc = new Set([...allowed].map((a) => a.toLowerCase()));
  // Existing Gmail threads, per guest (so reminders, clarifications and reply-backs stay in one conversation).
  const runIds = [...new Set(intents.map((i) => i.run_id).filter((x): x is string => !!x))];
  const guestById = new Map<string, Guest>();
  for (const rid of runIds) for (const g of await deps.store.getGuests(rid).catch(() => [] as Guest[])) guestById.set(g.id, g);

  const records: EmailRecord[] = intents.map((i) => {
    const th = i.guest_id ? guestById.get(i.guest_id) : undefined;
    const subject = th?.thread_id && th.thread_subject ? `Re: ${th.thread_subject.replace(/^Re:\s*/i, "")}` : i.subject;
    const rec: EmailRecord = {
      id: randomUUID(),
      run_id: i.run_id,
      guest_id: i.guest_id,
      type: i.type,
      idempotency_key: i.key,
      to: i.intended_to,
      intended_to: i.intended_to,
      subject,
      body: i.body,
      status: "queued",
      provider_id: null,
      error: null,
      created_at: createdAt,
      sent_at: null,
    };
    const target = i.intended_to.toLowerCase();
    if (!allowedLc.has(target)) {
      rec.status = "blocked";
      rec.error = "Recipient is not a guest or the host of this run; refused.";
    } else if (isReservedTestAddress(target)) {
      rec.status = "test_address";
      rec.error = null;
      rec.sent_at = createdAt;
    }
    return rec;
  });

  // Daily cap (Gmail sending limits): over the cap → recorded only, never sent.
  for (const r of records) {
    if (r.status !== "queued") continue;
    if (budget <= 0) {
      r.status = "suppressed";
      r.error = "Daily email cap reached: recorded in the outbox only.";
    } else budget--;
  }

  const claimed = await deps.store.claimEmails(records);
  const fresh = records.filter((r) => claimed.has(r.idempotency_key));
  const toSend = fresh.filter((r) => r.status === "queued");
  if (toSend.length) {
    const byKey = new Map(intents.map((i) => [i.key, i]));
    const msgs: OutgoingMail[] = toSend.map((r) => {
      const reply = byKey.get(r.idempotency_key)?.reply_to;
      const th = r.guest_id ? guestById.get(r.guest_id) : undefined;
      const thread = th?.thread_id ? { thread_id: th.thread_id, ...(th.last_message_id ? { in_reply_to: th.last_message_id } : {}), ...(th.thread_refs ? { references: th.thread_refs } : {}) } : {};
      return { from: cfg.from, to: r.to, subject: r.subject, text: r.body, ...(reply ? { reply_to: reply } : {}), ...thread };
    });
    let result: { ids: (string | null)[]; error: string | null; thread_ids?: (string | null)[]; message_ids?: (string | null)[] };
    try {
      result = await deps.mailer.sendBatch(msgs);
    } catch (e) {
      result = { ids: msgs.map(() => null), error: String((e as Error)?.message ?? e) };
    }
    const sentAt = deps.now().toISOString();
    await Promise.all(
      toSend.map((r, idx) => {
        const id = result.ids[idx];
        if (id) {
          r.status = "sent";
          r.provider_id = id;
          r.sent_at = sentAt;
          const tid = result.thread_ids?.[idx], mid = result.message_ids?.[idx];
          const g = r.guest_id ? guestById.get(r.guest_id) : undefined;
          if (g && tid) {
            const refs = [g.thread_refs, mid].filter(Boolean).join(" ").split(" ").slice(-20).join(" ");
            g.thread_id = tid; g.thread_subject = g.thread_subject ?? r.subject; g.last_message_id = mid ?? g.last_message_id; g.thread_refs = refs || g.thread_refs;
            return Promise.all([
              deps.store.setGuestThread(g.id, { thread_id: tid, thread_subject: r.subject, last_message_id: mid ?? null, thread_refs: refs || null }).catch(() => undefined),
              deps.store.updateEmail(r.id, { status: r.status, provider_id: r.provider_id, sent_at: r.sent_at, error: r.error }).catch(() => undefined),
            ]);
          }
        } else {
          r.status = "failed";
          r.error = result.error ?? "Send failed";
        }
        return deps.store.updateEmail(r.id, { status: r.status, provider_id: r.provider_id, sent_at: r.sent_at, error: r.error }).catch(() => undefined);
      }),
    );
  }
  return fresh;
}
