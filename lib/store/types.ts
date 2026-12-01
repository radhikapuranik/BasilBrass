import type { AiCache } from "../reader";
import type { EmailRecord, Guest, ReplyRecord, Run } from "../types";

export interface UploadRecord {
  id: string;
  filename: string;
  ok: boolean;
  run_id: string | null;
  errors: string[];
  warnings: string[];
  created_at: string;
}

export interface RunSummary {
  id: string;
  event_id: string;
  name: string;
  status: string;
  uploaded_at: string;
  closes_at: string | null;
  guests: number;
  capacity: number;
}

/** Everything the engine needs from storage. Implemented by Postgres (prod) and memory (tests). */
export interface Store {
  readonly kind: "pg" | "memory";
  createRun(run: Run, guests: Guest[]): Promise<void>;
  getRun(id: string): Promise<Run | null>;
  latestRunByEventId(eventId: string): Promise<Run | null>;
  listRuns(limit: number): Promise<RunSummary[]>;
  updateRun(id: string, patch: Partial<Run>): Promise<void>;
  /** open → final exactly once. True if this caller made the change. */
  markFinal(id: string, at: string): Promise<boolean>;
  openRunIds(limit: number): Promise<string[]>;

  getGuests(runId: string): Promise<Guest[]>;
  saveGuests(guests: Guest[]): Promise<void>;
  findGuestByToken(token: string): Promise<Guest | null>;
  findGuestByThreadId(threadId: string): Promise<Guest | null>;
  setGuestThread(guestId: string, t: { thread_id: string; thread_subject?: string | null; last_message_id: string | null; thread_refs: string | null }): Promise<void>;
  /** Idempotency for the Gmail poller: true the first time a Gmail message id is seen. */
  markGmailSeen(messageId: string): Promise<boolean>;
  markLatestEmailFailed(guestId: string, error: string): Promise<void>;
  /** Guests with this email in OPEN runs, newest run first. */
  findOpenGuestsByEmail(emailLc: string): Promise<{ guest: Guest; run: Run }[]>;

  /** Insert; false if a reply with the same provider_message_id already exists. */
  insertReply(r: ReplyRecord): Promise<boolean>;
  updateReply(id: string, patch: Partial<ReplyRecord>): Promise<void>;
  getReplies(runId: string): Promise<ReplyRecord[]>;
  /** Same guest + same cleaned text received within the window. */
  hasRecentDuplicate(guestId: string, cleaned: string, sinceIso: string, excludeId: string): Promise<boolean>;

  /** Insert new email rows; returns the idempotency keys actually inserted (a used key is never sent twice). */
  claimEmails(e: EmailRecord[]): Promise<Set<string>>;
  updateEmail(id: string, patch: Partial<EmailRecord>): Promise<void>;
  getEmails(runId: string): Promise<EmailRecord[]>;
  getUploadEmails(uploadId: string): Promise<EmailRecord[]>;
  countRealSendsSince(iso: string): Promise<number>;
  markEmailFailedByProviderId(providerId: string, error: string): Promise<void>;

  acquireLock(key: string, owner: string, ttlMs: number): Promise<boolean>;
  releaseLock(key: string, owner: string): Promise<void>;

  logUpload(u: UploadRecord): Promise<void>;
  getUpload(id: string): Promise<UploadRecord | null>;
  logTick(source: string, runId: string | null, result: unknown): Promise<void>;
  aiCache: AiCache;
  ping(): Promise<boolean>;
}
