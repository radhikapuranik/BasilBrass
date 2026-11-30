/** Pure presentation helpers (no business decisions). Unit-tested in tests/ui.test.ts. */

const TZ = "Asia/Kolkata";

export function istTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleTimeString("en-IN", { timeZone: TZ, hour: "numeric", minute: "2-digit", hour12: true }).replace(/\s?(am|pm)$/i, (m) => " " + m.trim().toLowerCase()) + " IST";
}

export function istDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  const date = d.toLocaleDateString("en-IN", { timeZone: TZ, day: "numeric", month: "short" });
  return `${date}, ${istTime(iso)}`;
}

/** "in 9 min", "in 1 h 5 min", "3 min ago", "just now". */
export function relTime(ms: number): string {
  const future = ms > 0;
  const m = Math.round(Math.abs(ms) / 60_000);
  if (m === 0) return future ? "in under a minute" : "just now";
  const h = Math.floor(m / 60);
  const rest = m % 60;
  const span = h ? `${h} h${rest ? ` ${rest} min` : ""}` : `${m} min`;
  return future ? `in ${span}` : `${span} ago`;
}

/** Countdown "1:04:09" / "12:05". */
export function clock(ms: number): string {
  if (ms <= 0) return "0:00";
  const s = Math.floor(ms / 1000);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
}

export type StepState = "done" | "active" | "upcoming" | "skipped";
export interface JourneyStep {
  key: string;
  title: string;
  at: string | null;
  state: StepState;
  note: string;
}

interface RunLike {
  status: string;
  uploaded_at: string;
  first_email_at: string | null;
  closes_at: string | null;
  finalized_at: string | null;
  reminder_gap_min: number;
  window_min: number;
}
interface EmailLike {
  type: string;
  created_at: string;
}

/** The event journey: Uploaded → Invites → Reminder 1 → Reminder 2 → Window closes → Final headcount. */
export function journey(run: RunLike, emails: EmailLike[], nowMs: number): JourneyStep[] {
  const first = run.first_email_at ? Date.parse(run.first_email_at) : null;
  const closes = run.closes_at ? Date.parse(run.closes_at) : null;
  const final = run.status === "final";
  const iso = (t: number | null) => (t == null ? null : new Date(t).toISOString());
  const reminders = emails.filter((e) => e.type === "REMINDER");
  const remDue = (n: number) => (first == null ? null : first + n * run.reminder_gap_min * 60_000);

  const steps: JourneyStep[] = [];
  steps.push({ key: "upload", title: "Uploaded", at: run.uploaded_at, state: "done", note: "File checked" });
  steps.push({ key: "invites", title: "Invites sent", at: run.first_email_at, state: first != null ? "done" : "upcoming", note: "Every guest emailed once" });
  const rem2 = remDue(2) ?? Infinity;
  const round = (n: number) => reminders.filter((e) => (n === 1 ? Date.parse(e.created_at) < rem2 - 60_000 : Date.parse(e.created_at) >= rem2 - 60_000)).length;
  for (const n of [1, 2]) {
    const due = remDue(n);
    const plannedClose = first == null ? null : first + run.window_min * 60_000;
    const fits = due != null && plannedClose != null && due < plannedClose;
    const closedEarly = fits && closes != null && due! >= closes;
    let state: StepState;
    let note: string;
    if (!fits) {
      state = "skipped";
      note = "Not needed: falls after the close";
    } else if (closedEarly) {
      state = "skipped";
      note = "Not sent: the RSVP was closed early";
    } else if (due! <= nowMs || final) {
      const sent = round(n);
      state = "done";
      note = sent ? `Sent to ${sent} guest${sent === 1 ? "" : "s"} with no reply` : "Everyone had replied, none needed";
    } else {
      state = "upcoming";
      note = "Only to guests with no reply";
    }
    steps.push({ key: `rem${n}`, title: `Reminder ${n}`, at: fits && !closedEarly ? iso(due) : null, state, note });
  }
  const closed = final || (closes != null && nowMs >= closes);
  steps.push({ key: "close", title: "Window closes", at: run.closes_at, state: closed ? "done" : "upcoming", note: "Answers are frozen" });
  steps.push({ key: "final", title: "Final headcount sent", at: run.finalized_at, state: final ? "done" : "upcoming", note: "One email to the host" });

  // The first not-done (and not skipped) step is the active one.
  const next = steps.find((s) => s.state === "upcoming");
  if (next) next.state = "active";
  return steps;
}

/** Turn a parser error line into a friendly card: where, what, how to fix. Unknown lines pass through. */
export function friendlyProblem(err: string): { where: string; text: string; fix: string } {
  const row = err.match(/^Row (\d+)(?: \(([^)]+)\))?: (.*)$/);
  const where = row ? `Row ${row[1]}${row[2] ? ` · ${row[2]}` : ""}` : err.startsWith("Event:") ? "Event sheet" : "File";
  const body = row ? row[3] : err.replace(/^Event:\s*/, "");
  const who = row ? `Row ${row[1]}${row[2] ? ` (${row[2]})` : ""}` : "The Event sheet";
  const field = body.match(/^(guest_id|name|email|vip|event_id|host_email|venue_capacity|reminder_gap_minutes|rsvp_window_minutes)\b/)?.[1];
  const label: Record<string, string> = {
    guest_id: "a guest ID",
    name: "a name",
    email: "an email",
    vip: "a VIP value",
    event_id: "an Event ID",
    host_email: "a host email",
    venue_capacity: "a venue capacity",
    reminder_gap_minutes: "a reminder gap",
    rsvp_window_minutes: "an RSVP window",
  };
  if (field && /is missing\.$/.test(body)) return { where, text: `${who} has no ${label[field].replace(/^an? /, "")}.`, fix: `Add ${label[field]} and upload again.` };
  if (/is not a valid email address/.test(body)) return { where, text: `${who}: ${body.replace(/^(\w+) /, "the $1 ")}`, fix: "Check for typos (like a missing @ or a space) and upload again." };
  if (/is used twice/.test(body)) return { where, text: `${who}: ${body}`, fix: "Each guest needs their own ID and email. Remove or fix the duplicate, then upload again." };
  if (/is not a number|whole number|more than 0/.test(body)) return { where, text: `${who}: ${body}`, fix: "Use a plain whole number, like 60 or 15." };
  if (/vip value/.test(body)) return { where, text: `${who}: ${body}`, fix: "Write Yes or No (or leave it blank for No)." };
  if (/sheet is missing|missing the required column/.test(err)) return { where, text: err, fix: "Start from the template so the sheet and column names match, then upload again." };
  if (/empty/.test(err)) return { where, text: err, fix: "Add at least one guest under the header row." };
  if (/password|corrupt|could not be read|not an Excel|unreadable|too large|file type/i.test(err)) return { where: "File", text: err, fix: "Save it as a normal .xlsx file (no password), then upload again." };
  return { where, text: err, fix: "Fix this in the file and upload again." };
}

interface ParsedLike {
  attending: string;
  plus_ones: number | null;
  plus_ones_certain?: boolean;
  dietary?: { who: string; category: string }[];
  opt_out?: boolean;
  confidence: number;
}

/** "Coming · bringing 1 · Vegetarian" */
export function understood(p: ParsedLike): string {
  if (p.opt_out) return "Asked not to be contacted again";
  const parts: string[] = [];
  parts.push(p.attending === "YES" ? "Coming" : p.attending === "NO" ? "Not coming" : p.attending === "MAYBE" ? "Not sure yet" : "Unclear");
  if (p.attending === "YES") {
    if (p.plus_ones == null || p.plus_ones_certain === false) parts.push("number of guests unclear");
    else parts.push(p.plus_ones === 0 ? "coming alone" : `bringing ${p.plus_ones}`);
  }
  const diets = Array.from(new Set((p.dietary ?? []).map((d) => d.category)));
  if (diets.length) parts.push(diets.join(", "));
  return parts.join(" · ");
}

export function confidenceLevel(c: number): "hi" | "mid" | "lo" {
  return c >= 0.85 ? "hi" : c >= 0.75 ? "mid" : "lo";
}

export const PARSER_LABEL: Record<string, string> = { ai: "Read by AI", rule: "Read by fixed rules", fallback: "Rules (AI unavailable)" };
