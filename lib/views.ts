import { buildReport, processDue, runNow, type Deps } from "./engine";
import { FINAL_STATUSES } from "./format";
import { finalStatusOf } from "./report";
import { partySize } from "./seats";
import type { EmailRecord, Guest, ReplyRecord, Run } from "./types";

/** Reads wait this long for a run that another request is closing, so they return the finished result. */
export const READ_WAIT_MS = 25_000;

export function publicEmail(e: EmailRecord) {
  return {
    id: e.id,
    type: e.type,
    to: e.to,
    intended_to: e.intended_to,
    subject: e.subject,
    body: e.body,
    status: e.status,
    error: e.error,
    created_at: e.created_at,
    sent_at: e.sent_at,
    guest: e.guest_id,
    idempotency_key: e.idempotency_key,
  };
}

function guestView(g: Guest, run: Run, appUrl: string, emails: EmailRecord[], replies: ReplyRecord[]) {
  const status = g.final_status ?? finalStatusOf(g);
  const counts: Record<string, number> = {};
  for (const e of emails) if (e.guest_id === g.id) counts[e.type] = (counts[e.type] ?? 0) + 1;
  const mine = replies.filter((r) => r.guest_id === g.id);
  const last = [...mine].reverse().find((r) => !r.ignored_reason);
  return {
    guest_id: g.guest_id,
    name: g.name,
    email: g.email,
    is_vip: g.is_vip,
    row_order: g.row_order,
    state: g.state,
    seat_state: g.seat_state,
    final_status: status,
    party_size: status === "ATTENDING" ? partySize(g) : 0,
    requested_party_size: g.state === "YES" ? partySize(g) : 0,
    plus_ones: g.plus_ones,
    confirmed_at: g.confirmed_at,
    dietary: g.dietary,
    notes: g.notes,
    reminders_sent: g.reminders_sent,
    clarification_sent_at: g.clarification_sent_at,
    emails_sent: counts,
    reply_link: `${appUrl}/r/${g.token}`,
    latest_reply: last ? { text: last.cleaned_text || last.raw_text, received_at: last.received_at, parsed: last.parse, parser: last.parser, effect: last.effect } : null,
    replies: mine.map((r) => ({
      id: r.id,
      source: r.source,
      received_at: r.received_at,
      raw_text: r.raw_text,
      cleaned_text: r.cleaned_text,
      parsed: r.parse,
      parser: r.parser,
      ignored_reason: r.ignored_reason,
      effect: r.effect,
    })),
  };
}

export async function runView(deps: Deps, runId: string, opts: { tick?: boolean } = {}) {
  if (opts.tick !== false) await processDue(deps, runId, READ_WAIT_MS).catch(() => undefined);
  const run = await deps.store.getRun(runId);
  if (!run) return null;
  const [guests, emails, replies] = await Promise.all([deps.store.getGuests(runId), deps.store.getEmails(runId), deps.store.getReplies(runId)]);
  const now = runNow(run, deps.now());
  const counts = Object.fromEntries(FINAL_STATUSES.map((s) => [s, 0])) as Record<string, number>;
  // While open, guests waiting on their clarification are shown separately (not yet DECLINED).
  for (const g of guests) if (!(run.status === "open" && g.state === "CLARIFYING")) counts[g.final_status ?? finalStatusOf(g)]++;
  const seated = guests.filter((g) => (g.final_status ?? finalStatusOf(g)) === "ATTENDING").reduce((s, g) => s + partySize(g), 0);
  const report = buildReport(run, guests);
  return {
    ok: true,
    run: {
      run_id: run.id,
      event_id: run.event_id,
      name: run.name,
      capacity: run.capacity,
      host_email: run.host_email,
      reminder_gap_min: run.reminder_gap_min,
      window_min: run.window_min,
      filename: run.filename,
      status: run.status,
      final: run.status === "final",
      uploaded_at: run.uploaded_at,
      first_email_at: run.first_email_at,
      closes_at: run.closes_at,
      finalized_at: run.finalized_at,
      now: now.toISOString(),
      clock_offset_min: run.clock_offset_min,
      warnings: run.warnings,
      notes: run.notes,
    },
    counts: {
      ...counts,
      headcount: seated,
      capacity: run.capacity,
      awaiting_clarification: guests.filter((g) => g.state === "CLARIFYING").length,
      guests: guests.length,
    },
    guests: guests.map((g) => guestView(g, run, deps.config.appUrl, emails, replies)),
    emails_total: emails.length,
    report_preview: { subject: report.subject, body: report.body },
    unmatched_replies: replies.filter((r) => !r.guest_id).length,
  };
}

export async function reportView(deps: Deps, runId: string) {
  await processDue(deps, runId, READ_WAIT_MS).catch(() => undefined);
  const run = await deps.store.getRun(runId);
  if (!run) return null;
  const [guests, emails] = await Promise.all([deps.store.getGuests(runId), deps.store.getEmails(runId)]);
  const sentFinal = emails.find((e) => e.type === "FINAL");
  const built = buildReport(run, guests);
  const esc = emails.filter((e) => e.type === "ESCALATION");
  return {
    ok: true,
    run_id: run.id,
    event_id: run.event_id,
    final: run.status === "final",
    subject: sentFinal?.subject ?? built.subject,
    body: sentFinal?.body ?? built.body,
    escalations: run.status === "final" ? esc.map((e) => ({ subject: e.subject, body: e.body })) : built.escalations,
    to: run.host_email,
    closes_at: run.closes_at,
    finalized_at: run.finalized_at,
  };
}
