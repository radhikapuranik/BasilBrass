import type { DietaryCategory, FinalStatus } from "./format";

export interface GuestInput {
  guest_id: string;
  name: string;
  email: string;
  email_lc: string;
  is_vip: boolean;
  row_order: number;
  sheet_row: number;
}

export interface EventInput {
  event_id: string;
  event_name: string;
  capacity: number;
  host_email: string;
  reminder_gap_min: number;
  window_min: number;
}

export interface ValidationResult {
  ok: boolean;
  errors: string[];
  warnings: string[];
  event: Partial<EventInput>;
  guests: GuestInput[];
  /** Event ID for subjects ("" when missing). */
  eventIdLabel: string;
  /** Host email when present and valid (so the host can be told about problems). */
  validHostEmail: string | null;
}

export type GuestState = "PENDING" | "YES" | "NO" | "OPTED_OUT" | "CLARIFYING" | "UNCLEAR_FINAL";
export type SeatState = "SEATED" | "WAITLISTED" | null;
export type Attending = "YES" | "NO" | "MAYBE" | "UNCLEAR";

export interface DietaryItem {
  who: "guest" | "plus_one";
  category: DietaryCategory;
  note: string;
}

/** What a reader (rules or AI) understood from one reply. */
export interface ParsedReply {
  attending: Attending;
  plus_ones: number | null;
  plus_ones_certain: boolean;
  plus_one_names: string[];
  dietary: DietaryItem[];
  opt_out: boolean;
  mentions_other_invited_guest: string | null;
  confidence: number;
  reason: string;
}

export interface Guest {
  id: string; // internal uuid
  run_id: string;
  guest_id: string;
  name: string;
  email: string;
  email_lc: string;
  is_vip: boolean;
  row_order: number;
  token: string;
  state: GuestState;
  plus_ones: number;
  plus_ones_certain: boolean;
  confirmed_at: string | null;
  seat_state: SeatState;
  opted_out: boolean;
  /** Never email this guest again (declined, opted out, or unclear after clarification). */
  silenced: boolean;
  replied: boolean;
  clarification_sent_at: string | null;
  /** What we asked in the clarification: attendance and/or count and/or dietary. */
  asked: string[];
  reminders_sent: number;
  seat_emails_sent: number;
  /** Last seat notice the guest received: SEATED (seat confirmed) or WAITLISTED. */
  last_seat_notice: "SEATED" | "WAITLISTED" | null;
  dietary: DietaryItem[];
  dietary_stated: boolean;
  notes: string[];
  last_reply_at: string | null;
  final_status: FinalStatus | null;
  /** Gmail conversation with this guest: every later email goes into the same thread. */
  thread_id: string | null;
  thread_subject: string | null;
  last_message_id: string | null;
  thread_refs: string | null;
  /** Reply-backs sent for detail-only follow-ups (max 2 per run, to avoid loops). */
  reply_backs: number;
}

export interface Run {
  id: string;
  event_id: string;
  name: string;
  capacity: number;
  host_email: string;
  reminder_gap_min: number;
  window_min: number;
  uploaded_at: string;
  first_email_at: string | null;
  closes_at: string | null;
  status: "open" | "final";
  finalized_at: string | null;
  clock_offset_min: number;
  warnings: string[];
  notes: string[];
  filename: string;
}

export type EmailType =
  | "INVITE"
  | "REMINDER"
  | "CLARIFICATION"
  | "WAITLIST"
  | "SEAT_CONFIRMED"
  | "HOST_PROBLEMS"
  | "ESCALATION"
  | "FINAL"
  | "REPLY_BACK";

export type EmailStatus = "queued" | "sent" | "test_address" | "suppressed" | "failed" | "blocked";

export interface EmailRecord {
  id: string;
  run_id: string | null;
  guest_id: string | null; // internal guest uuid
  type: EmailType;
  idempotency_key: string;
  to: string; // where it was (or would be) delivered
  intended_to: string; // the real recipient
  subject: string;
  body: string;
  status: EmailStatus;
  provider_id: string | null;
  error: string | null;
  created_at: string;
  sent_at: string | null;
}

export type ReplySource = "email" | "link" | "api";

export interface ReplyRecord {
  id: string;
  run_id: string;
  guest_id: string | null;
  source: ReplySource;
  provider_message_id: string | null;
  received_at: string;
  subject: string;
  raw_text: string;
  cleaned_text: string;
  parse: ParsedReply | null;
  parser: "rule" | "ai" | "fallback" | null;
  ignored_reason: string | null;
  effect: string | null;
}
