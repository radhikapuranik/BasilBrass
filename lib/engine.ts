/**
 * Orchestration: upload → invites → replies → reminders/seats → close.
 * All decisions are deterministic code; email sends are idempotent; one finalization per run.
 */
import { randomUUID } from "crypto";
import { MAX_REMINDERS, MAX_SEAT_EMAILS } from "./format";
import { bareAddress, cleanReply, extractToken, isAutoReply, isBounce, newToken, subjectEventId } from "./clean";
import { QUESTION_TEXT, decide, mergeDietary, understoodLine } from "./decide";
import { parseWorkbook } from "./excel";
import { sendEmails, type EmailIntent, type OutboxDeps } from "./outbox";
import { readReply } from "./reader";
import { collectNotes, escalationEmail, finalStatusOf, finalSubject, formatFinalReport } from "./report";
import { allocateSeats, partySize } from "./seats";
import {
  clarificationEmail,
  hostProblemsEmail,
  inviteEmail,
  reminderEmail,
  seatConfirmedEmail,
  waitlistEmail,
  replyBackConfirmed,
  replyBackDeclined,
  replyBackNoted,
} from "./templates";
import type { EmailRecord, Guest, ParsedReply, ReplyRecord, ReplySource, Run } from "./types";

export interface Deps extends OutboxDeps {
  /** false = never call Gemini (tests / AI down). */
  useAi?: boolean;
}

const MIN = 60_000;
const LOCK_TTL = 60_000;

/** The run's clock: real time + its demo fast-forward offset. */
export function runNow(run: Pick<Run, "clock_offset_min">, real: Date): Date {
  return new Date(real.getTime() + (run.clock_offset_min || 0) * MIN);
}

function allowedFor(run: Run, guests: Guest[]): Set<string> {
  return new Set([run.host_email.toLowerCase(), ...guests.map((g) => g.email_lc)]);
}

/** Replies come back to the app's own Gmail inbox (matched by thread first), so no separate Reply-To is needed. */
function replyTo(_deps: Deps, _g: Guest): string | undefined {
  return undefined;
}

async function withRunLock<T>(deps: Deps, runId: string, waitMs: number, fn: () => Promise<T>): Promise<T | null> {
  const owner = randomUUID();
  const key = `run:${runId}`;
  const until = Date.now() + waitMs;
  while (!(await deps.store.acquireLock(key, owner, LOCK_TTL))) {
    if (Date.now() > until) return null;
    await new Promise((r) => setTimeout(r, 120 + Math.random() * 120));
  }
  try {
    return await fn();
  } finally {
    await deps.store.releaseLock(key, owner).catch(() => undefined);
  }
}

// ======================================================================= Upload
export interface UploadResult {
  ok: boolean;
  status: number;
  upload_id: string;
  run_id: string | null;
  event_id: string | null;
  guests: number;
  warnings: string[];
  errors: string[];
  invites_sent: number;
  guest_emails_sent: number;
  host_notified: boolean;
  closes_at: string | null;
  first_email_at: string | null;
}

export async function createRunFromUpload(deps: Deps, filename: string, data: Uint8Array): Promise<UploadResult> {
  const v = parseWorkbook(filename, data);
  const uploadId = randomUUID();
  const nowIso = deps.now().toISOString();

  if (!v.ok) {
    let hostNotified = false;
    if (v.validHostEmail) {
      const mail = hostProblemsEmail(v.eventIdLabel, filename, v.errors, v.warnings);
      const sent = await sendEmails(
        deps,
        [{ key: `upload:${uploadId}:HOST_PROBLEMS`, type: "HOST_PROBLEMS", run_id: null, guest_id: null, intended_to: v.validHostEmail, intended_name: "Host", subject: mail.subject, body: mail.body }],
        new Set([v.validHostEmail]),
      ).catch(() => []);
      hostNotified = sent.length > 0;
    }
    await deps.store.logUpload({ id: uploadId, filename, ok: false, run_id: null, errors: v.errors, warnings: v.warnings, created_at: nowIso }).catch(() => undefined);
    return {
      ok: false,
      status: 422,
      upload_id: uploadId,
      run_id: null,
      event_id: v.eventIdLabel || null,
      guests: 0,
      warnings: v.warnings,
      errors: v.errors,
      invites_sent: 0,
      guest_emails_sent: 0,
      host_notified: hostNotified,
      closes_at: null,
      first_email_at: null,
    };
  }

  const ev = v.event as Required<typeof v.event>;
  const run: Run = {
    id: randomUUID(),
    event_id: ev.event_id,
    name: ev.event_name,
    capacity: ev.capacity,
    host_email: ev.host_email,
    reminder_gap_min: ev.reminder_gap_min,
    window_min: ev.window_min,
    filename,
    uploaded_at: nowIso,
    first_email_at: null,
    closes_at: null,
    status: "open",
    finalized_at: null,
    clock_offset_min: 0,
    warnings: v.warnings,
    notes: [],
  };
  const guests: Guest[] = v.guests.map((g) => ({
    id: randomUUID(),
    run_id: run.id,
    guest_id: g.guest_id,
    name: g.name,
    email: g.email,
    email_lc: g.email_lc,
    is_vip: g.is_vip,
    row_order: g.row_order,
    token: newToken(),
    state: "PENDING",
    plus_ones: 0,
    plus_ones_certain: false,
    confirmed_at: null,
    seat_state: null,
    opted_out: false,
    silenced: false,
    replied: false,
    clarification_sent_at: null,
    asked: [],
    reminders_sent: 0,
    seat_emails_sent: 0,
    last_seat_notice: null,
    dietary: [],
    dietary_stated: false,
    notes: [],
    last_reply_at: null,
    final_status: null,
    thread_id: null,
    thread_subject: null,
    last_message_id: null,
    thread_refs: null,
    reply_backs: 0,
  }));
  // Gmail sending limit: warn the host (on the run page) when this run could need more emails than one day allows.
  const worst = guests.length * (2 + MAX_REMINDERS + MAX_SEAT_EMAILS) + 2;
  if (worst > deps.config.dailyCap) run.notes = [...run.notes, `Heads-up: this run could need up to ${worst} emails, more than the ${deps.config.dailyCap}/day the app allows itself on Gmail. Emails over the limit are recorded in the outbox, not sent.`];
  await deps.store.createRun(run, guests);
  await deps.store.logUpload({ id: uploadId, filename, ok: true, run_id: run.id, errors: [], warnings: v.warnings, created_at: nowIso }).catch(() => undefined);

  // closes_at is shown in the invite, so compute it from the send time first.
  const firstAt = deps.now();
  run.first_email_at = firstAt.toISOString();
  run.closes_at = new Date(firstAt.getTime() + run.window_min * MIN).toISOString();
  await deps.store.updateRun(run.id, { first_email_at: run.first_email_at, closes_at: run.closes_at });

  const intents: EmailIntent[] = guests.map((g) => {
    const m = inviteEmail(run, g, deps.config.appUrl);
    return { key: `${run.id}:${g.id}:INVITE:1`, type: "INVITE", run_id: run.id, guest_id: g.id, intended_to: g.email, intended_name: g.name, subject: m.subject, body: m.body, reply_to: replyTo(deps, g) };
  });
  const sent = await sendEmails(deps, intents, allowedFor(run, guests));
  return {
    ok: true,
    status: 201,
    upload_id: uploadId,
    run_id: run.id,
    event_id: run.event_id,
    guests: guests.length,
    warnings: v.warnings,
    errors: [],
    invites_sent: sent.length,
    guest_emails_sent: sent.length,
    host_notified: false,
    closes_at: run.closes_at,
    first_email_at: run.first_email_at,
  };
}

// ======================================================================= Seats + reminders + close
interface StepResult {
  emails: EmailRecord[];
  finalized: boolean;
}

/** Recompute seats; queue seat-change emails (before close only). Mutates guests. */
function recomputeSeats(deps: Deps, run: Run, guests: Guest[], beforeClose: boolean): EmailIntent[] {
  const alloc = allocateSeats(guests, run.capacity);
  const intents: EmailIntent[] = [];
  for (const g of guests) {
    const seat = alloc.get(g.id) ?? null;
    g.seat_state = seat;
    if (!beforeClose || g.state !== "YES" || g.silenced) continue;
    if (g.seat_emails_sent >= MAX_SEAT_EMAILS) continue;
    const size = partySize(g);
    if (seat === "WAITLISTED" && g.last_seat_notice !== "WAITLISTED") {
      const m = waitlistEmail(run, g, deps.config.appUrl, size);
      g.seat_emails_sent += 1;
      g.last_seat_notice = "WAITLISTED";
      intents.push({ key: `${run.id}:${g.id}:SEAT:${g.seat_emails_sent}`, type: "WAITLIST", run_id: run.id, guest_id: g.id, intended_to: g.email, intended_name: g.name, subject: m.subject, body: m.body, reply_to: replyTo(deps, g) });
    } else if (seat === "SEATED" && g.last_seat_notice === "WAITLISTED") {
      const m = seatConfirmedEmail(run, g, deps.config.appUrl, size);
      g.seat_emails_sent += 1;
      g.last_seat_notice = "SEATED";
      intents.push({ key: `${run.id}:${g.id}:SEAT:${g.seat_emails_sent}`, type: "SEAT_CONFIRMED", run_id: run.id, guest_id: g.id, intended_to: g.email, intended_name: g.name, subject: m.subject, body: m.body, reply_to: replyTo(deps, g) });
    }
  }
  return intents;
}

function dueReminders(deps: Deps, run: Run, guests: Guest[], now: Date): EmailIntent[] {
  if (!run.first_email_at || !run.closes_at) return [];
  const first = Date.parse(run.first_email_at);
  const close = Date.parse(run.closes_at);
  if (now.getTime() >= close) return [];
  const intents: EmailIntent[] = [];
  for (const g of guests) {
    if (g.state !== "PENDING" || g.replied || g.silenced) continue;
    for (let k = g.reminders_sent + 1; k <= MAX_REMINDERS; k++) {
      const due = first + k * run.reminder_gap_min * MIN;
      if (due >= close || now.getTime() < due) break;
      const m = reminderEmail(run, g, deps.config.appUrl, k);
      g.reminders_sent = k;
      intents.push({ key: `${run.id}:${g.id}:REMINDER:${k}`, type: "REMINDER", run_id: run.id, guest_id: g.id, intended_to: g.email, intended_name: g.name, subject: m.subject, body: m.body, reply_to: replyTo(deps, g) });
    }
  }
  return intents;
}

/** Build the final report text from current guests (also used for the preview). */
export function buildReport(run: Run, guests: Guest[]) {
  const notes = collectNotes({ notes: run.notes, warnings: [] }, guests).filter((n) => !n.startsWith("Waitlist:"));
  const body = formatFinalReport({ run, guests, notes });
  const escalations = guests
    .filter((g) => g.is_vip && finalStatusOf(g) === "NO_REPLY")
    .sort((a, b) => a.row_order - b.row_order)
    .map((g) => escalationEmail(run.event_id, g));
  return { subject: finalSubject(run.event_id), body, escalations, notes };
}

async function finalize(deps: Deps, run: Run, guests: Guest[], now: Date): Promise<StepResult> {
  // 1. Freeze: anyone still waiting on a clarification is unclear → counted as not attending.
  for (const g of guests) {
    if (g.state === "CLARIFYING") {
      g.state = "UNCLEAR_FINAL";
      g.silenced = true;
    }
  }
  recomputeSeats(deps, run, guests, false);
  for (const g of guests) g.final_status = finalStatusOf(g);
  await deps.store.saveGuests(guests);
  const allowed = allowedFor(run, guests);
  const emails: EmailRecord[] = [];

  // 2. Close-time waitlist notices (only guest email allowed at close).
  const waitlist: EmailIntent[] = guests
    .filter((g) => g.final_status === "WAITLISTED" && !g.silenced && g.last_seat_notice !== "WAITLISTED")
    .map((g) => {
      const m = waitlistEmail(run, g, deps.config.appUrl, partySize(g));
      g.last_seat_notice = "WAITLISTED";
      g.seat_emails_sent += 1;
      return { key: `${run.id}:${g.id}:WAITLIST:CLOSE`, type: "WAITLIST", run_id: run.id, guest_id: g.id, intended_to: g.email, intended_name: g.name, subject: m.subject, body: m.body, reply_to: replyTo(deps, g) };
    });
  emails.push(...(await sendEmails(deps, waitlist, allowed)));

  // 3. Escalations: one separate host email per VIP with no reply, before the final email.
  const report = buildReport(run, guests);
  const vipNoReply = guests.filter((g) => g.is_vip && g.final_status === "NO_REPLY").sort((a, b) => a.row_order - b.row_order);
  const esc: EmailIntent[] = vipNoReply.map((g) => {
    const m = escalationEmail(run.event_id, g);
    return { key: `${run.id}:ESCALATION:${g.guest_id}`, type: "ESCALATION", run_id: run.id, guest_id: null, intended_to: run.host_email, intended_name: "Host", subject: m.subject, body: m.body };
  });
  emails.push(...(await sendEmails(deps, esc, allowed)));

  // 4. The final headcount email.
  emails.push(
    ...(await sendEmails(
      deps,
      [{ key: `${run.id}:FINAL`, type: "FINAL", run_id: run.id, guest_id: null, intended_to: run.host_email, intended_name: "Host", subject: report.subject, body: report.body }],
      allowed,
    )),
  );
  await deps.store.saveGuests(guests);
  // 5. Mark FINAL exactly once.
  const won = await deps.store.markFinal(run.id, now.toISOString());
  return { emails, finalized: won };
}

export interface ProcessResult {
  run_id: string;
  skipped?: string;
  reminders: number;
  seat_emails: number;
  finalized: boolean;
  status: string;
}

/** Idempotent: send due reminders → recompute seats → seat emails → finalize once if closed. */
export async function processDue(deps: Deps, runId: string, waitMs = 8000): Promise<ProcessResult> {
  const res = await withRunLock(deps, runId, waitMs, async () => {
    const run = await deps.store.getRun(runId);
    if (!run) return { run_id: runId, skipped: "not_found", reminders: 0, seat_emails: 0, finalized: false, status: "missing" };
    if (run.status === "final") return { run_id: runId, reminders: 0, seat_emails: 0, finalized: false, status: "final" };
    const now = runNow(run, deps.now());
    const guests = await deps.store.getGuests(runId);
    const closed = !!run.closes_at && now.getTime() >= Date.parse(run.closes_at);
    const allowed = allowedFor(run, guests);
    let reminders = 0;
    let seatEmails = 0;
    if (!closed) {
      const before = JSON.stringify(guests);
      const rem = dueReminders(deps, run, guests, now);
      const seat = recomputeSeats(deps, run, guests, true);
      if (JSON.stringify(guests) !== before) await deps.store.saveGuests(guests);
      reminders = (await sendEmails(deps, rem, allowed)).length;
      seatEmails = (await sendEmails(deps, seat, allowed)).length;
      return { run_id: runId, reminders, seat_emails: seatEmails, finalized: false, status: "open" };
    }
    const f = await finalize(deps, run, guests, now);
    return { run_id: runId, reminders, seat_emails: seatEmails, finalized: f.finalized, status: "final" };
  });
  return res ?? { run_id: runId, skipped: "busy", reminders: 0, seat_emails: 0, finalized: false, status: "busy" };
}

/** Global tick: process every open run within a time budget. */
export async function processAll(deps: Deps, budgetMs = 45_000) {
  const start = Date.now();
  const ids = await deps.store.openRunIds(500);
  const results: ProcessResult[] = [];
  for (const id of ids) {
    if (Date.now() - start > budgetMs) break;
    results.push(await processDue(deps, id, 2000));
  }
  return { open_runs: ids.length, processed: results.length, finalized: results.filter((r) => r.finalized).length, results };
}

// ======================================================================= Demo controls
export async function fastForward(deps: Deps, runId: string, minutes: number) {
  const run = await deps.store.getRun(runId);
  if (!run) return null;
  const real = deps.now();
  const from = runNow(run, real).getTime();
  const to = from + minutes * MIN;
  // Step through every due moment in between so reminders and close happen in order.
  const stops: number[] = [];
  if (run.first_email_at && run.closes_at) {
    const first = Date.parse(run.first_email_at);
    for (let k = 1; k <= MAX_REMINDERS; k++) stops.push(first + k * run.reminder_gap_min * MIN);
    stops.push(Date.parse(run.closes_at));
  }
  for (const t of stops.filter((t) => t > from && t <= to).sort((a, b) => a - b)) {
    await deps.store.updateRun(runId, { clock_offset_min: (t - real.getTime()) / MIN });
    await processDue(deps, runId);
  }
  await deps.store.updateRun(runId, { clock_offset_min: (to - real.getTime()) / MIN });
  await deps.store.logTick("fast-forward", runId, { minutes }).catch(() => undefined);
  return processDue(deps, runId);
}

export async function closeNow(deps: Deps, runId: string) {
  const run = await deps.store.getRun(runId);
  if (!run) return null;
  if (run.status === "open") {
    const now = runNow(run, deps.now()).toISOString();
    if (!run.closes_at || run.closes_at > now) await deps.store.updateRun(runId, { closes_at: now });
    await deps.store.logTick("close-now", runId, {}).catch(() => undefined);
  }
  return processDue(deps, runId);
}

// ======================================================================= Replies
export interface ReplyInput {
  source: ReplySource;
  runId?: string | null;
  token?: string | null;
  guestId?: string | null; // sheet guest_id (needs runId)
  email?: string | null; // sender address
  text?: string | null;
  html?: string | null;
  subject?: string | null;
  to?: string[] | null;
  headers?: Record<string, string> | null;
  providerMessageId?: string | null;
  receivedAt?: string | null;
  /** Gmail thread the reply arrived in (matched first). */
  threadId?: string | null;
}

export interface ReplyOutcome {
  ok: boolean;
  status: number;
  error?: string;
  reply_id?: string;
  run_id?: string;
  guest_id?: string;
  matched_by?: string;
  ignored_reason?: string | null;
  parsed?: ParsedReply | null;
  parser?: string | null;
  decision?: string;
  effect?: string;
  state?: string;
  final_status?: string;
  party_size?: number;
  emails?: { type: string; subject: string; status: string }[];
}

async function matchGuest(deps: Deps, input: ReplyInput, raw: string): Promise<{ guest: Guest; by: string } | null> {
  if (input.threadId) {
    const g = await deps.store.findGuestByThreadId(input.threadId);
    if (g && (!input.runId || g.run_id === input.runId)) return { guest: g, by: "thread" };
  }
  const token = (input.token || extractToken(...(input.to ?? []), raw, input.html ?? "", input.subject ?? ""))?.toLowerCase();
  if (token) {
    const g = await deps.store.findGuestByToken(token);
    if (g && (!input.runId || g.run_id === input.runId)) return { guest: g, by: "token" };
  }
  if (input.runId && input.guestId) {
    const gs = await deps.store.getGuests(input.runId);
    const g = gs.find((x) => x.guest_id === input.guestId) ?? gs.find((x) => x.guest_id.toLowerCase() === input.guestId!.toLowerCase());
    if (g) return { guest: g, by: "guest_id" };
  }
  const from = bareAddress(input.email);
  if (from) {
    if (input.runId) {
      const g = (await deps.store.getGuests(input.runId)).find((x) => x.email_lc === from);
      if (g) return { guest: g, by: "email" };
      return null;
    }
    const hits = await deps.store.findOpenGuestsByEmail(from);
    const ev = subjectEventId(input.subject);
    const withEvent = ev ? hits.find((h) => h.run.event_id === ev) : undefined;
    if (withEvent) return { guest: withEvent.guest, by: "email+event_id" };
    if (hits[0]) return { guest: hits[0].guest, by: "email" };
  }
  return null;
}

/**
 * One reply-back per processed reply:
 * - clear YES and seated → confirmation (unless a seat notice is going out now, which already answers them);
 * - YES but waitlisted → the waitlist notice counts; unclear → the one clarification counts (nothing more after it);
 * - NO / opt-out → nothing, unless ACK_ON_DECLINE=true; detail-only follow-ups → "Noted, thank you" (max 2 per guest).
 */
function replyBackFor(deps: Deps, run: Run, g: Guest, kind: string, intents: EmailIntent[], seatIntents: EmailIntent[], replyId: string): EmailIntent | null {
  const base = { run_id: run.id, guest_id: g.id, intended_to: g.email, intended_name: g.name, reply_to: replyTo(deps, g) };
  const key = `${run.id}:${g.id}:REPLY_BACK:${replyId}`;
  if (kind === "YES") {
    if (seatIntents.some((i) => i.guest_id === g.id) || g.seat_state === "WAITLISTED") return null;
    const m = replyBackConfirmed(run, g, partySize(g));
    return { key, type: "REPLY_BACK", ...base, subject: m.subject, body: m.body };
  }
  if (kind === "NO" || kind === "OPT_OUT") {
    if (!deps.config.ackOnDecline) return null;
    const m = replyBackDeclined(run, g);
    return { key, type: "REPLY_BACK", ...base, subject: m.subject, body: m.body };
  }
  if (kind === "DETAIL_ONLY" && !g.silenced && g.reply_backs < 2 && !intents.length) {
    g.reply_backs += 1;
    const m = replyBackNoted(run, g);
    return { key, type: "REPLY_BACK", ...base, subject: m.subject, body: m.body };
  }
  return null; // CLARIFY (the clarification is the reply-back), UNCLEAR_FINAL, IGNORED
}

export async function ingestReply(deps: Deps, input: ReplyInput): Promise<ReplyOutcome> {
  const raw = (input.text ?? "").slice(0, 50_000);
  const html = (input.html ?? "").slice(0, 200_000);
  const match = await matchGuest(deps, input, raw + "\n" + html);
  const replyId = randomUUID();

  if (!match) {
    await deps.store
      .insertReply({ id: replyId, run_id: "", guest_id: null, source: input.source, provider_message_id: input.providerMessageId ?? null, received_at: deps.now().toISOString(), subject: input.subject ?? "", raw_text: raw || html, cleaned_text: "", parse: null, parser: null, ignored_reason: "unmatched", effect: null })
      .catch(() => undefined);
    return { ok: false, status: 404, error: "No matching guest for this reply (ignored, nobody was emailed).", ignored_reason: "unmatched" };
  }

  // Bring the run up to date first (it may have closed already).
  await processDue(deps, match.guest.run_id);
  const run = (await deps.store.getRun(match.guest.run_id))!;
  const receivedAt = input.receivedAt && !Number.isNaN(Date.parse(input.receivedAt)) ? new Date(input.receivedAt).toISOString() : runNow(run, deps.now()).toISOString();

  const record: ReplyRecord = {
    id: replyId,
    run_id: run.id,
    guest_id: match.guest.id,
    source: input.source,
    provider_message_id: input.providerMessageId ?? null,
    received_at: receivedAt,
    subject: input.subject ?? "",
    raw_text: raw || html,
    cleaned_text: "",
    parse: null,
    parser: null,
    ignored_reason: null,
    effect: null,
  };
  const base = { run_id: run.id, guest_id: match.guest.guest_id, matched_by: match.by, reply_id: replyId };
  if (!(await deps.store.insertReply(record))) return { ok: true, status: 200, ...base, ignored_reason: "duplicate", effect: "Duplicate message (same provider id); ignored." };

  const ignore = async (reason: string, effect: string, status = 200): Promise<ReplyOutcome> => {
    await deps.store.updateReply(replyId, { ignored_reason: reason, effect });
    const g = (await deps.store.getGuests(run.id)).find((x) => x.id === match.guest.id)!;
    return { ok: true, status, ...base, ignored_reason: reason, effect, state: g.state, final_status: g.final_status ?? finalStatusOf(g), party_size: finalStatusOf(g) === "ATTENDING" ? partySize(g) : 0, emails: [] };
  };

  const meta = { subject: input.subject, headers: input.headers ?? null, from: input.email };
  if (isBounce(meta)) {
    return ignore("bounce", "Delivery failure notice; guest stays as they were.");
  }
  if (isAutoReply(meta)) return ignore("auto_reply", "Automatic reply / out-of-office; not an RSVP.");
  const closed = run.status === "final" || (!!run.closes_at && Date.parse(receivedAt) >= Date.parse(run.closes_at));
  if (closed) {
    if (run.status !== "final") await deps.store.updateRun(run.id, { notes: [...run.notes, `Late reply from ${match.guest.guest_id} after the RSVP closed was ignored.`] });
    return ignore("after_close", "Arrived after the RSVP window closed; ignored.");
  }

  const cleaned = cleanReply(raw, html);
  await deps.store.updateReply(replyId, { cleaned_text: cleaned });
  const since = new Date(Date.parse(receivedAt) - 60_000).toISOString();
  if (cleaned && (await deps.store.hasRecentDuplicate(match.guest.id, cleaned, since, replyId))) return ignore("duplicate", "Same text as a reply in the last 60 seconds; ignored.");

  // Read the reply (AI may take a few seconds; done outside the lock).
  const guestsNow = await deps.store.getGuests(run.id);
  const previous = (await deps.store.getReplies(run.id))
    .filter((r) => r.guest_id === match.guest.id && r.parse && !r.ignored_reason && r.id !== replyId)
    .slice(-3)
    .map((r) => `"${r.cleaned_text.slice(0, 120)}" → ${r.parse!.attending}${r.parse!.plus_ones != null ? ` +${r.parse!.plus_ones}` : ""}`);
  const g0 = guestsNow.find((x) => x.id === match.guest.id)!;
  if (g0.state === "OPTED_OUT") return ignore("opted_out", "Guest opted out earlier; reply logged, nothing changes, no email.");
  const read = await readReply(
    cleaned,
    { guestName: g0.name, asked: g0.state === "CLARIFYING" ? g0.asked : [], previous, otherGuestNames: guestsNow.filter((x) => x.id !== g0.id).map((x) => x.name) },
    deps.store.aiCache,
    { useAi: deps.useAi !== false },
  );

  const applied = await withRunLock(deps, run.id, 20_000, async () => {
    const fresh = (await deps.store.getRun(run.id))!;
    const guests = await deps.store.getGuests(run.id);
    const g = guests.find((x) => x.id === match.guest.id)!;
    if (fresh.status === "final") return { effect: "Run closed while reading; ignored.", decision: "IGNORED", emails: [] as EmailRecord[] };
    const older = !!g.last_reply_at && receivedAt < g.last_reply_at;
    const d = decide(g, read.parsed);
    let effect = d.summary;
    const intents: EmailIntent[] = [];
    if (older && ["YES", "NO", "CLARIFY", "UNCLEAR_FINAL"].includes(d.kind)) {
      effect = "Older than a reply already processed; attendance not changed.";
    } else {
      switch (d.kind) {
        case "OPT_OUT":
          g.state = "OPTED_OUT";
          g.opted_out = true;
          g.silenced = true;
          g.plus_ones = 0;
          break;
        case "NO":
          g.state = "NO";
          g.silenced = true;
          g.plus_ones = 0;
          break;
        case "YES":
          if (g.state !== "YES") g.confirmed_at = receivedAt;
          g.state = "YES";
          g.plus_ones = d.plusOnes;
          g.plus_ones_certain = true;
          break;
        case "UNCLEAR_FINAL":
          g.state = "UNCLEAR_FINAL";
          g.silenced = true;
          break;
        case "CLARIFY": {
          g.state = "CLARIFYING";
          g.asked = d.ask;
          if (!g.clarification_sent_at && !g.silenced) {
            g.clarification_sent_at = runNow(fresh, deps.now()).toISOString();
            const m = clarificationEmail(fresh, g, deps.config.appUrl, understoodLine(read.parsed), d.ask.map((q) => QUESTION_TEXT[q]));
            intents.push({ key: `${fresh.id}:${g.id}:CLARIFICATION:1`, type: "CLARIFICATION", run_id: fresh.id, guest_id: g.id, intended_to: g.email, intended_name: g.name, subject: m.subject, body: m.body, reply_to: replyTo(deps, g) });
          }
          break;
        }
        default:
          break;
      }
    }
    if (g.state !== "OPTED_OUT" || d.kind === "OPT_OUT") {
      g.replied = true;
      if (!g.last_reply_at || receivedAt > g.last_reply_at) g.last_reply_at = receivedAt;
    }
    if (read.parsed.dietary.length && g.state !== "OPTED_OUT") {
      g.dietary = mergeDietary(g.dietary, read.parsed.dietary);
      g.dietary_stated = true;
    }
    for (const n of d.notes) if (!g.notes.includes(n)) g.notes.push(n);
    const seatIntents = recomputeSeats(deps, fresh, guests, true);
    // Reply-back ("revert back") to every processed reply (email, reply link or API), decided by code, sent by email in the guest's thread.
    if (!older) {
      const rb = replyBackFor(deps, fresh, g, d.kind, intents, seatIntents, replyId);
      if (rb) intents.push(rb);
    }
    await deps.store.saveGuests(guests);
    const allowed = allowedFor(fresh, guests);
    const sent = [...(await sendEmails(deps, intents, allowed)), ...(await sendEmails(deps, seatIntents, allowed))];
    return { effect, decision: d.kind, emails: sent };
  });

  const outcome = applied ?? { effect: "Busy; please retry.", decision: "BUSY", emails: [] };
  await deps.store.updateReply(replyId, { parse: read.parsed, parser: read.parser, effect: outcome.effect });
  const g = (await deps.store.getGuests(run.id)).find((x) => x.id === match.guest.id)!;
  return {
    ok: applied !== null,
    status: applied ? 200 : 503,
    ...base,
    ignored_reason: null,
    parsed: read.parsed,
    parser: read.parser,
    decision: outcome.decision,
    effect: outcome.effect,
    state: g.state,
    final_status: finalStatusOf(g),
    party_size: finalStatusOf(g) === "ATTENDING" ? partySize(g) : 0,
    emails: outcome.emails.map((e) => ({ type: e.type, subject: e.subject, status: e.status })),
  };
}
