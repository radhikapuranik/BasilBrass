/**
 * EVERY input/output format assumption lives in this one file.
 * Documented for humans in docs/INPUT_FORMAT.md. Change it here, and only here.
 */

// ---------------------------------------------------------------- Input file
export const MAX_FILE_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_GUESTS = 1000;
export const ALLOWED_EXTENSIONS = [".xlsx", ".xls"] as const;

/** Sheet names in the professor's template (matched with normalizeKey). */
export const SHEET_GUESTS = "Guests";
export const SHEET_EVENT = "Event";

/**
 * Header aliases. A header cell matches when normalizeKey(cell) equals
 * normalizeKey(any alias). The first alias is the template's exact name.
 */
export const GUEST_COLUMNS = {
  guest_id: ["guest_id", "guest id", "id", "guestid"],
  name: ["name", "guest name", "full name", "guest_name"],
  email: ["email", "email address", "e-mail", "guest email", "guest_email"],
  vip: ["vip", "is vip", "is_vip"],
} as const;

export const EVENT_COLUMNS = {
  event_id: ["event_id", "event id", "eventid"],
  event_name: ["event_name", "event name", "name"],
  venue_capacity: ["venue_capacity", "venue capacity", "capacity"],
  host_email: ["host_email", "host email", "host"],
  reminder_gap_minutes: [
    "reminder_gap_minutes",
    "reminder gap (minutes)",
    "reminder gap minutes",
    "reminder gap",
    "reminder_gap_min",
  ],
  rsvp_window_minutes: [
    "rsvp_window_minutes",
    "rsvp window (minutes after the first email)",
    "rsvp window (minutes)",
    "rsvp window minutes",
    "rsvp window",
    "rsvp_window_min",
  ],
} as const;

/** Human labels used in error messages (template header names). */
export const GUEST_COLUMN_LABEL: Record<keyof typeof GUEST_COLUMNS, string> = {
  guest_id: "guest_id",
  name: "name",
  email: "email",
  vip: "vip",
};
export const EVENT_COLUMN_LABEL: Record<keyof typeof EVENT_COLUMNS, string> = {
  event_id: "event_id",
  event_name: "event_name",
  venue_capacity: "venue_capacity",
  host_email: "host_email",
  reminder_gap_minutes: "reminder_gap_minutes",
  rsvp_window_minutes: "rsvp_window_minutes",
};

/** Required columns. vip may be missing (all guests are then non-VIP, with a warning). */
export const REQUIRED_GUEST_COLUMNS = ["guest_id", "name", "email"] as const;
export const REQUIRED_EVENT_COLUMNS = [
  "event_id",
  "venue_capacity",
  "host_email",
  "reminder_gap_minutes",
  "rsvp_window_minutes",
] as const;

/** Lowercase, drop spaces, underscores, hyphens, dots and brackets. "Guest ID" = "guest_id" = "GuestID". */
export function normalizeKey(s: unknown): string {
  return String(s ?? "")
    .toLowerCase()
    .replace(/[\s_\-.()]+/g, "");
}

/** VIP values (compared after trim + lowercase). Blank = No. Anything else is a row error. */
export const VIP_TRUE = ["yes", "y", "true", "1", "vip"];
export const VIP_FALSE = ["no", "n", "false", "0", ""];

/** Practical email check: something@something.tld, no spaces. */
export const EMAIL_RE = /^[^\s@<>(),;:"[\]]+@[^\s@<>(),;:"[\]]+\.[a-z]{2,}$/i;

/** Warnings thresholds */
export const OWNER_EXPECTED_MAX_WINDOW_MIN = 120;

// ---------------------------------------------------------------- Output

/** Final report statuses: EXACTLY these four words. */
export const FINAL_STATUSES = ["ATTENDING", "WAITLISTED", "DECLINED", "NO_REPLY"] as const;
export type FinalStatus = (typeof FINAL_STATUSES)[number];

/** A guest still unclear after the one clarification is "counted as not attending". */
export const UNCLEAR_FINAL_STATUS: FinalStatus = "DECLINED";

/**
 * The number on each report line. PARTY_SIZE = seats taken by the guest + plus-ones
 * when ATTENDING, and 0 for every other status (matches "G001 | ATTENDING | 2").
 */
export const REPORT_NUMBER = "PARTY_SIZE" as const;

/** Seat policy (documented in README). */
export const SPLIT_PARTIES = false; // a party is seated whole or not at all
export const SKIP_AND_CONTINUE = true; // if a party does not fit, keep walking: a later smaller party may fit

export const MAX_PLUS_ONES = 10;
export const MAX_REMINDERS = 2;
export const MAX_SEAT_EMAILS = 3;
export const CONFIDENCE_THRESHOLD = 0.75;

/** Dietary categories in the fixed report order. */
export const DIETARY_CATEGORIES = [
  "Vegetarian",
  "Vegan",
  "Jain",
  "Eggetarian",
  "Gluten-free",
  "Nut allergy",
  "Dairy-free",
  "Halal",
  "Kosher",
  "No beef",
  "No pork",
  "Seafood allergy",
  "Diabetic",
  "Other",
  "None",
] as const;
export type DietaryCategory = (typeof DIETARY_CATEGORIES)[number];

// ---------------------------------------------------------------- Email subjects
export const UNKNOWN_EVENT_LABEL = "UNKNOWN-EVENT";
export const prefix = (eventId: string) => `[${eventId || UNKNOWN_EVENT_LABEL}]`;

export const SUBJECTS = {
  invite: (e: string, name: string) => `${prefix(e)} You're invited: ${name} – please reply`,
  reminder: (e: string, name: string) => `${prefix(e)} Reminder: please reply about ${name}`,
  clarification: (e: string, name: string) => `${prefix(e)} Quick check about ${name}`,
  waitlist: (e: string, name: string) => `${prefix(e)} You're on the waitlist for ${name}`,
  seatConfirmed: (e: string) => `${prefix(e)} Good news: your seat is confirmed`,
  hostProblems: (e: string) => `${prefix(e)} Problem with your guest list`,
  escalation: (e: string, guestId: string) => `${prefix(e)} ESCALATION [${guestId}]`,
  final: (e: string) => `${prefix(e)} Final headcount`,
  replyBack: (e: string, name: string) => `${prefix(e)} Thank you: ${name}`,
};

/** Reserved test domains: recorded in the outbox only, never really sent. */
export function isReservedTestAddress(email: string): boolean {
  const domain = email.toLowerCase().split("@")[1] ?? "";
  if (!domain) return true;
  if (["example.com", "example.org", "example.net", "localhost"].includes(domain)) return true;
  if (/(^|\.)example\.(com|org|net)$/.test(domain)) return true;
  return /(^|\.)(example|test|invalid|localhost)$/.test(domain);
}
