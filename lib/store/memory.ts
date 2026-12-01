import type { ParsedReply } from "../types";
import type { EmailRecord, Guest, ReplyRecord, Run } from "../types";
import type { RunSummary, Store, UploadRecord } from "./types";

const clone = <T>(x: T): T => structuredClone(x);

/** In-memory store with the same guarantees as Postgres (unique keys, locks). Used by tests. */
export class MemoryStore implements Store {
  readonly kind = "memory" as const;
  runs = new Map<string, Run>();
  guests = new Map<string, Guest>();
  replies = new Map<string, ReplyRecord>();
  emails = new Map<string, EmailRecord>();
  emailKeys = new Set<string>();
  uploads = new Map<string, UploadRecord>();
  locks = new Map<string, { owner: string; exp: number }>();
  cache = new Map<string, ParsedReply>();
  ticks: unknown[] = [];

  aiCache = {
    get: async (k: string) => this.cache.get(k) ?? null,
    put: async (k: string, v: ParsedReply) => void this.cache.set(k, v),
  };

  async createRun(run: Run, guests: Guest[]) {
    this.runs.set(run.id, clone(run));
    for (const g of guests) this.guests.set(g.id, clone(g));
  }
  async getRun(id: string) {
    const r = this.runs.get(id);
    return r ? clone(r) : null;
  }
  async latestRunByEventId(eventId: string) {
    const all = [...this.runs.values()].filter((r) => r.event_id === eventId);
    all.sort((a, b) => b.uploaded_at.localeCompare(a.uploaded_at));
    return all[0] ? clone(all[0]) : null;
  }
  async listRuns(limit: number): Promise<RunSummary[]> {
    return [...this.runs.values()]
      .sort((a, b) => b.uploaded_at.localeCompare(a.uploaded_at))
      .slice(0, limit)
      .map((r) => ({
        id: r.id,
        event_id: r.event_id,
        name: r.name,
        status: r.status,
        uploaded_at: r.uploaded_at,
        closes_at: r.closes_at,
        capacity: r.capacity,
        guests: [...this.guests.values()].filter((g) => g.run_id === r.id).length,
      }));
  }
  async updateRun(id: string, patch: Partial<Run>) {
    const r = this.runs.get(id);
    if (r) this.runs.set(id, { ...r, ...clone(patch) });
  }
  async markFinal(id: string, at: string) {
    const r = this.runs.get(id);
    if (!r || r.status !== "open") return false;
    this.runs.set(id, { ...r, status: "final", finalized_at: at });
    return true;
  }
  async openRunIds(limit: number) {
    return [...this.runs.values()].filter((r) => r.status === "open").slice(0, limit).map((r) => r.id);
  }
  async getGuests(runId: string) {
    return [...this.guests.values()].filter((g) => g.run_id === runId).sort((a, b) => a.row_order - b.row_order).map(clone);
  }
  async saveGuests(guests: Guest[]) {
    for (const g of guests) {
      const cur = this.guests.get(g.id);
      // Thread fields are owned by setGuestThread (same rule as the Postgres store).
      this.guests.set(g.id, { ...clone(g), ...(cur ? { thread_id: cur.thread_id, thread_subject: cur.thread_subject, last_message_id: cur.last_message_id, thread_refs: cur.thread_refs } : {}) });
    }
  }
  gmailSeen = new Set<string>();
  async findGuestByThreadId(threadId: string) {
    const g = [...this.guests.values()].find((x) => x.thread_id === threadId);
    return g ? clone(g) : null;
  }
  async setGuestThread(guestId: string, t: { thread_id: string; thread_subject?: string | null; last_message_id: string | null; thread_refs: string | null }) {
    const g = this.guests.get(guestId);
    if (!g) return;
    g.thread_id = t.thread_id;
    g.thread_subject = g.thread_subject ?? t.thread_subject ?? null;
    if (t.last_message_id) g.last_message_id = t.last_message_id;
    if (t.thread_refs) g.thread_refs = t.thread_refs;
  }
  async markGmailSeen(messageId: string) {
    if (this.gmailSeen.has(messageId)) return false;
    this.gmailSeen.add(messageId);
    return true;
  }
  async markLatestEmailFailed(guestId: string, error: string) {
    const e = [...this.emails.values()].filter((x) => x.guest_id === guestId && x.status === "sent").sort((a, b) => (b.sent_at ?? "").localeCompare(a.sent_at ?? ""))[0];
    if (e) { e.status = "failed"; e.error = error; }
  }
  async findGuestByToken(token: string) {
    const g = [...this.guests.values()].find((x) => x.token === token);
    return g ? clone(g) : null;
  }
  async findOpenGuestsByEmail(emailLc: string) {
    const out: { guest: Guest; run: Run }[] = [];
    for (const g of this.guests.values()) {
      const r = this.runs.get(g.run_id);
      if (g.email_lc === emailLc && r && r.status === "open") out.push({ guest: clone(g), run: clone(r) });
    }
    return out.sort((a, b) => b.run.uploaded_at.localeCompare(a.run.uploaded_at));
  }
  async insertReply(r: ReplyRecord) {
    if (r.provider_message_id && [...this.replies.values()].some((x) => x.provider_message_id === r.provider_message_id)) return false;
    this.replies.set(r.id, clone(r));
    return true;
  }
  async updateReply(id: string, patch: Partial<ReplyRecord>) {
    const r = this.replies.get(id);
    if (r) this.replies.set(id, { ...r, ...clone(patch) });
  }
  async getReplies(runId: string) {
    return [...this.replies.values()].filter((r) => r.run_id === runId).sort((a, b) => a.received_at.localeCompare(b.received_at)).map(clone);
  }
  async hasRecentDuplicate(guestId: string, cleaned: string, sinceIso: string, excludeId: string) {
    return [...this.replies.values()].some(
      (r) => r.id !== excludeId && r.guest_id === guestId && r.cleaned_text === cleaned && r.received_at >= sinceIso && r.ignored_reason !== "duplicate",
    );
  }
  async claimEmails(list: EmailRecord[]) {
    const out = new Set<string>();
    for (const e of list) {
      if (this.emailKeys.has(e.idempotency_key)) continue;
      this.emailKeys.add(e.idempotency_key);
      this.emails.set(e.id, clone(e));
      out.add(e.idempotency_key);
    }
    return out;
  }
  async updateEmail(id: string, patch: Partial<EmailRecord>) {
    const e = this.emails.get(id);
    if (e) this.emails.set(id, { ...e, ...clone(patch) });
  }
  async getEmails(runId: string) {
    return [...this.emails.values()].filter((e) => e.run_id === runId).sort((a, b) => a.created_at.localeCompare(b.created_at)).map(clone);
  }
  async getUploadEmails(uploadId: string) {
    return [...this.emails.values()].filter((e) => e.idempotency_key.startsWith(`upload:${uploadId}`)).map(clone);
  }
  async countRealSendsSince(iso: string) {
    return [...this.emails.values()].filter((e) => e.status === "sent" && (e.sent_at ?? "") >= iso).length;
  }
  async markEmailFailedByProviderId(providerId: string, error: string) {
    for (const e of this.emails.values())
      if (e.provider_id === providerId) {
        e.status = "failed";
        e.error = error;
      }
  }
  async acquireLock(key: string, owner: string, ttlMs: number) {
    const now = Date.now();
    const l = this.locks.get(key);
    if (l && l.exp > now && l.owner !== owner) return false;
    this.locks.set(key, { owner, exp: now + ttlMs });
    return true;
  }
  async releaseLock(key: string, owner: string) {
    if (this.locks.get(key)?.owner === owner) this.locks.delete(key);
  }
  async logUpload(u: UploadRecord) {
    this.uploads.set(u.id, clone(u));
  }
  async getUpload(id: string) {
    return this.uploads.get(id) ?? null;
  }
  async logTick(source: string, runId: string | null, result: unknown) {
    this.ticks.push({ source, runId, result });
  }
  async ping() {
    return true;
  }
}
