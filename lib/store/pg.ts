import { neon, type NeonQueryFunction } from "@neondatabase/serverless";
import type { ParsedReply } from "../types";
import type { EmailRecord, Guest, ReplyRecord, Run } from "../types";
import { SCHEMA_STATEMENTS } from "./schema";
import type { RunSummary, Store, UploadRecord } from "./types";

type Row = Record<string, unknown>;
const iso = (v: unknown): string | null => (v == null ? null : v instanceof Date ? v.toISOString() : new Date(String(v)).toISOString());
const arr = <T>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : typeof v === "string" ? (JSON.parse(v) as T[]) : []);

function toRun(r: Row): Run {
  return {
    id: String(r.id),
    event_id: String(r.event_id),
    name: String(r.name),
    capacity: Number(r.capacity),
    host_email: String(r.host_email),
    reminder_gap_min: Number(r.reminder_gap_min),
    window_min: Number(r.window_min),
    filename: String(r.filename ?? ""),
    uploaded_at: iso(r.uploaded_at)!,
    first_email_at: iso(r.first_email_at),
    closes_at: iso(r.closes_at),
    status: r.status as Run["status"],
    finalized_at: iso(r.finalized_at),
    clock_offset_min: Number(r.clock_offset_min ?? 0),
    warnings: arr<string>(r.warnings),
    notes: arr<string>(r.notes),
  };
}

function toGuest(r: Row): Guest {
  return {
    id: String(r.id),
    run_id: String(r.run_id),
    guest_id: String(r.guest_id),
    name: String(r.name),
    email: String(r.email),
    email_lc: String(r.email_lc),
    is_vip: Boolean(r.is_vip),
    row_order: Number(r.row_order),
    token: String(r.token),
    state: r.state as Guest["state"],
    plus_ones: Number(r.plus_ones),
    plus_ones_certain: Boolean(r.plus_ones_certain),
    confirmed_at: iso(r.confirmed_at),
    seat_state: (r.seat_state as Guest["seat_state"]) ?? null,
    opted_out: Boolean(r.opted_out),
    silenced: Boolean(r.silenced),
    replied: Boolean(r.replied),
    clarification_sent_at: iso(r.clarification_sent_at),
    asked: arr<string>(r.asked),
    reminders_sent: Number(r.reminders_sent),
    seat_emails_sent: Number(r.seat_emails_sent),
    last_seat_notice: (r.last_seat_notice as Guest["last_seat_notice"]) ?? null,
    dietary: arr(r.dietary),
    dietary_stated: Boolean(r.dietary_stated),
    notes: arr<string>(r.notes),
    last_reply_at: iso(r.last_reply_at),
    final_status: (r.final_status as Guest["final_status"]) ?? null,
    thread_id: (r.thread_id as string | null) ?? null,
    thread_subject: (r.thread_subject as string | null) ?? null,
    last_message_id: (r.last_message_id as string | null) ?? null,
    thread_refs: (r.thread_refs as string | null) ?? null,
    reply_backs: Number(r.reply_backs ?? 0),
  };
}

function toEmail(r: Row): EmailRecord {
  return {
    id: String(r.id),
    run_id: (r.run_id as string) ?? null,
    guest_id: (r.guest as string) ?? null,
    type: r.type as EmailRecord["type"],
    idempotency_key: String(r.idempotency_key),
    to: String(r.to_addr),
    intended_to: String(r.intended_to),
    subject: String(r.subject),
    body: String(r.body),
    status: r.status as EmailRecord["status"],
    provider_id: (r.provider_id as string) ?? null,
    error: (r.error as string) ?? null,
    created_at: iso(r.created_at)!,
    sent_at: iso(r.sent_at),
  };
}

function toReply(r: Row): ReplyRecord {
  return {
    id: String(r.id),
    run_id: String(r.run_id),
    guest_id: (r.guest as string) ?? null,
    source: r.source as ReplyRecord["source"],
    provider_message_id: (r.provider_message_id as string) ?? null,
    received_at: iso(r.received_at)!,
    subject: String(r.subject ?? ""),
    raw_text: String(r.raw_text ?? ""),
    cleaned_text: String(r.cleaned_text ?? ""),
    parse: (r.parse_json as ParsedReply) ?? null,
    parser: (r.parser as ReplyRecord["parser"]) ?? null,
    ignored_reason: (r.ignored_reason as string) ?? null,
    effect: (r.effect as string) ?? null,
  };
}

const GUEST_COLS = [
  ["id", "uuid"],
  ["state", "text"],
  ["plus_ones", "int"],
  ["plus_ones_certain", "boolean"],
  ["confirmed_at", "timestamptz"],
  ["seat_state", "text"],
  ["opted_out", "boolean"],
  ["silenced", "boolean"],
  ["replied", "boolean"],
  ["clarification_sent_at", "timestamptz"],
  ["asked", "jsonb"],
  ["reminders_sent", "int"],
  ["seat_emails_sent", "int"],
  ["last_seat_notice", "text"],
  ["dietary", "jsonb"],
  ["dietary_stated", "boolean"],
  ["notes", "jsonb"],
  ["last_reply_at", "timestamptz"],
  ["final_status", "text"],
  ["reply_backs", "int"],
  // thread_id / thread_subject / last_message_id / thread_refs are written ONLY by setGuestThread (never from stale copies).
] as const;

export class PgStore implements Store {
  readonly kind = "pg" as const;
  private sql: NeonQueryFunction<false, false>;
  private ready: Promise<void> | null = null;

  constructor(url: string) {
    this.sql = neon(url);
  }

  /** Run a parameterized query; retry once (Neon may be waking up); migrate on first use. */
  private async q(text: string, params: unknown[] = []): Promise<Row[]> {
    if (!this.ready) this.ready = this.migrate().catch((e) => ((this.ready = null), Promise.reject(e)));
    await this.ready;
    return this.raw(text, params);
  }
  private async raw(text: string, params: unknown[] = []): Promise<Row[]> {
    try {
      return (await this.sql.query(text, params)) as Row[];
    } catch (e) {
      const msg = String((e as Error)?.message ?? e);
      if (/fetch failed|timeout|ECONN|socket|terminat|503|502|connect/i.test(msg)) {
        await new Promise((r) => setTimeout(r, 800));
        return (await this.sql.query(text, params)) as Row[];
      }
      throw e;
    }
  }
  /** Apply the idempotent schema once per database (skipped when it is already there). */
  async migrate(force = false) {
    if (!force) {
      const r = await this.raw(`select to_regclass('public.locks') is not null and to_regclass('public.dietary') is not null and to_regclass('public.gmail_seen') is not null as ready`);
      if (r[0]?.ready) return;
    }
    for (const s of SCHEMA_STATEMENTS) await this.raw(s);
  }

  aiCache = {
    get: async (k: string) => {
      const r = await this.q(`select result from ai_cache where hash=$1`, [k]);
      return r[0] ? (r[0].result as ParsedReply) : null;
    },
    put: async (k: string, v: ParsedReply) => {
      await this.q(`insert into ai_cache(hash,result) values($1,$2) on conflict (hash) do nothing`, [k, JSON.stringify(v)]);
    },
  };

  async findGuestByThreadId(threadId: string) {
    const r = await this.q(`select * from guests where thread_id=$1 limit 1`, [threadId]);
    return r[0] ? toGuest(r[0]) : null;
  }
  async setGuestThread(guestId: string, t: { thread_id: string; thread_subject?: string | null; last_message_id: string | null; thread_refs: string | null }) {
    await this.q(`update guests set thread_id=$2, thread_subject=coalesce(thread_subject,$3), last_message_id=coalesce($4,last_message_id), thread_refs=coalesce($5,thread_refs) where id=$1`,
      [guestId, t.thread_id, t.thread_subject ?? null, t.last_message_id, t.thread_refs]);
  }
  async markGmailSeen(messageId: string) {
    const r = await this.q(`insert into gmail_seen(message_id) values($1) on conflict do nothing returning message_id`, [messageId]);
    return r.length > 0;
  }
  async markLatestEmailFailed(guestId: string, error: string) {
    await this.q(`update emails set status='failed', error=$2 where id=(select id from emails where guest=$1 and status='sent' order by sent_at desc nulls last limit 1)`, [guestId, error]);
  }

  async ping() {
    try {
      await this.q(`select 1`);
      return true;
    } catch {
      return false;
    }
  }

  async createRun(run: Run, guests: Guest[]) {
    await this.q(
      `insert into runs(id,event_id,name,capacity,host_email,reminder_gap_min,window_min,filename,uploaded_at,first_email_at,closes_at,status,clock_offset_min,warnings,notes)
       values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)`,
      [run.id, run.event_id, run.name, run.capacity, run.host_email, run.reminder_gap_min, run.window_min, run.filename, run.uploaded_at, run.first_email_at, run.closes_at, run.status, run.clock_offset_min, JSON.stringify(run.warnings), JSON.stringify(run.notes)],
    );
    if (!guests.length) return;
    await this.q(
      `insert into guests(id,run_id,guest_id,name,email,email_lc,is_vip,row_order,token)
       select x.id,x.run_id,x.guest_id,x.name,x.email,x.email_lc,x.is_vip,x.row_order,x.token
       from jsonb_to_recordset($1::jsonb) as x(id uuid, run_id uuid, guest_id text, name text, email text, email_lc text, is_vip boolean, row_order int, token text)`,
      [JSON.stringify(guests.map((g) => ({ id: g.id, run_id: g.run_id, guest_id: g.guest_id, name: g.name, email: g.email, email_lc: g.email_lc, is_vip: g.is_vip, row_order: g.row_order, token: g.token })))],
    );
  }
  async getRun(id: string) {
    if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
    const r = await this.q(`select * from runs where id=$1`, [id]);
    return r[0] ? toRun(r[0]) : null;
  }
  async latestRunByEventId(eventId: string) {
    const r = await this.q(`select * from runs where event_id=$1 order by uploaded_at desc limit 1`, [eventId]);
    return r[0] ? toRun(r[0]) : null;
  }
  async listRuns(limit: number): Promise<RunSummary[]> {
    const r = await this.q(
      `select r.id,r.event_id,r.name,r.status,r.uploaded_at,r.closes_at,r.capacity,(select count(*) from guests g where g.run_id=r.id) as guests
       from runs r order by r.uploaded_at desc limit $1`,
      [limit],
    );
    return r.map((x) => ({ id: String(x.id), event_id: String(x.event_id), name: String(x.name), status: String(x.status), uploaded_at: iso(x.uploaded_at)!, closes_at: iso(x.closes_at), capacity: Number(x.capacity), guests: Number(x.guests) }));
  }
  async updateRun(id: string, patch: Partial<Run>) {
    const allowed = ["first_email_at", "closes_at", "status", "finalized_at", "clock_offset_min", "warnings", "notes"] as const;
    const sets: string[] = [];
    const params: unknown[] = [id];
    for (const k of allowed) {
      if (!(k in patch)) continue;
      const v = patch[k];
      params.push(k === "warnings" || k === "notes" ? JSON.stringify(v) : v);
      sets.push(`${k}=$${params.length}`);
    }
    if (sets.length) await this.q(`update runs set ${sets.join(",")} where id=$1`, params);
  }
  async markFinal(id: string, at: string) {
    const r = await this.q(`update runs set status='final', finalized_at=$2 where id=$1 and status='open' returning id`, [id, at]);
    return r.length === 1;
  }
  async openRunIds(limit: number) {
    const r = await this.q(`select id from runs where status='open' order by closes_at asc nulls last limit $1`, [limit]);
    return r.map((x) => String(x.id));
  }
  async getGuests(runId: string) {
    const r = await this.q(`select * from guests where run_id=$1 order by row_order`, [runId]);
    return r.map(toGuest);
  }
  async saveGuests(guests: Guest[]) {
    if (!guests.length) return;
    const defs = GUEST_COLS.map(([c, t]) => `${c} ${t}`).join(", ");
    const sets = GUEST_COLS.filter(([c]) => c !== "id").map(([c]) => `${c}=x.${c}`).join(", ");
    const rows = guests.map((g) => Object.fromEntries(GUEST_COLS.map(([c]) => [c, (g as unknown as Record<string, unknown>)[c]])));
    await this.q(`update guests g set ${sets} from jsonb_to_recordset($1::jsonb) as x(${defs}) where g.id=x.id`, [JSON.stringify(rows)]);
  }
  async findGuestByToken(token: string) {
    const r = await this.q(`select * from guests where token=$1`, [token.toLowerCase()]);
    return r[0] ? toGuest(r[0]) : null;
  }
  async findOpenGuestsByEmail(emailLc: string) {
    const r = await this.q(
      `select to_jsonb(g) as g, to_jsonb(r) as r from guests g join runs r on r.id=g.run_id where g.email_lc=$1 and r.status='open' order by r.uploaded_at desc limit 20`,
      [emailLc],
    );
    return r.map((x) => ({ guest: toGuest(x.g as Row), run: toRun(x.r as Row) }));
  }
  async insertReply(x: ReplyRecord) {
    const r = await this.q(
      `insert into replies(id,run_id,guest,source,provider_message_id,received_at,subject,raw_text,cleaned_text,parse_json,parser,ignored_reason,effect)
       values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) on conflict (provider_message_id) do nothing returning id`,
      [x.id, x.run_id || null, x.guest_id, x.source, x.provider_message_id, x.received_at, x.subject, x.raw_text, x.cleaned_text, x.parse ? JSON.stringify(x.parse) : null, x.parser, x.ignored_reason, x.effect],
    );
    return r.length === 1;
  }
  async updateReply(id: string, patch: Partial<ReplyRecord>) {
    const map: Record<string, string> = { run_id: "run_id", guest_id: "guest", cleaned_text: "cleaned_text", parse: "parse_json", parser: "parser", ignored_reason: "ignored_reason", effect: "effect" };
    const sets: string[] = [];
    const params: unknown[] = [id];
    for (const [k, col] of Object.entries(map)) {
      if (!(k in patch)) continue;
      const v = (patch as Record<string, unknown>)[k];
      params.push(k === "parse" && v ? JSON.stringify(v) : v);
      sets.push(`${col}=$${params.length}`);
    }
    if (sets.length) await this.q(`update replies set ${sets.join(",")} where id=$1`, params);
  }
  async getReplies(runId: string) {
    const r = await this.q(`select * from replies where run_id=$1 order by received_at, created_at`, [runId]);
    return r.map(toReply);
  }
  async hasRecentDuplicate(guestId: string, cleaned: string, sinceIso: string, excludeId: string) {
    const r = await this.q(
      `select 1 from replies where guest=$1 and cleaned_text=$2 and received_at>=$3 and id<>$4 and coalesce(ignored_reason,'')<>'duplicate' limit 1`,
      [guestId, cleaned, sinceIso, excludeId],
    );
    return r.length > 0;
  }
  async claimEmails(list: EmailRecord[]) {
    if (!list.length) return new Set<string>();
    const rows = list.map((e) => ({ id: e.id, run_id: e.run_id, guest: e.guest_id, type: e.type, idempotency_key: e.idempotency_key, to_addr: e.to, intended_to: e.intended_to, subject: e.subject, body: e.body, status: e.status, provider_id: e.provider_id, error: e.error, created_at: e.created_at, sent_at: e.sent_at }));
    const r = await this.q(
      `insert into emails(id,run_id,guest,type,idempotency_key,to_addr,intended_to,subject,body,status,provider_id,error,created_at,sent_at)
       select x.id,x.run_id,x.guest,x.type,x.idempotency_key,x.to_addr,x.intended_to,x.subject,x.body,x.status,x.provider_id,x.error,x.created_at,x.sent_at
       from jsonb_to_recordset($1::jsonb) as x(id uuid, run_id uuid, guest uuid, type text, idempotency_key text, to_addr text, intended_to text, subject text, body text, status text, provider_id text, error text, created_at timestamptz, sent_at timestamptz)
       on conflict (idempotency_key) do nothing returning idempotency_key`,
      [JSON.stringify(rows)],
    );
    return new Set(r.map((x) => String(x.idempotency_key)));
  }
  async updateEmail(id: string, patch: Partial<EmailRecord>) {
    const map: Record<string, string> = { to: "to_addr", status: "status", provider_id: "provider_id", error: "error", sent_at: "sent_at", body: "body" };
    const sets: string[] = [];
    const params: unknown[] = [id];
    for (const [k, col] of Object.entries(map)) {
      if (!(k in patch)) continue;
      params.push((patch as Record<string, unknown>)[k]);
      sets.push(`${col}=$${params.length}`);
    }
    if (sets.length) await this.q(`update emails set ${sets.join(",")} where id=$1`, params);
  }
  async getEmails(runId: string) {
    const r = await this.q(`select * from emails where run_id=$1 order by created_at, idempotency_key`, [runId]);
    return r.map(toEmail);
  }
  async getUploadEmails(uploadId: string) {
    const r = await this.q(`select * from emails where idempotency_key like $1 order by created_at`, [`upload:${uploadId}%`]);
    return r.map(toEmail);
  }
  async countRealSendsSince(isoTime: string) {
    const r = await this.q(`select count(*)::int as n from emails where status='sent' and sent_at>=$1`, [isoTime]);
    return Number(r[0]?.n ?? 0);
  }
  async markEmailFailedByProviderId(providerId: string, error: string) {
    await this.q(`update emails set status='failed', error=$2 where provider_id=$1`, [providerId, error]);
  }
  async acquireLock(key: string, owner: string, ttlMs: number) {
    const r = await this.q(
      `insert into locks(key,owner,expires_at) values($1,$2,now()+($3::int * interval '1 millisecond'))
       on conflict (key) do update set owner=excluded.owner, expires_at=excluded.expires_at
       where locks.expires_at < now() or locks.owner=excluded.owner returning owner`,
      [key, owner, ttlMs],
    );
    return r.length === 1;
  }
  async releaseLock(key: string, owner: string) {
    await this.q(`delete from locks where key=$1 and owner=$2`, [key, owner]);
  }
  async logUpload(u: UploadRecord) {
    await this.q(`insert into uploads(id,filename,ok,run_id,errors,warnings,created_at) values($1,$2,$3,$4,$5,$6,$7)`, [
      u.id,
      u.filename,
      u.ok,
      u.run_id,
      JSON.stringify(u.errors),
      JSON.stringify(u.warnings),
      u.created_at,
    ]);
  }
  async getUpload(id: string) {
    if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
    const r = await this.q(`select * from uploads where id=$1`, [id]);
    if (!r[0]) return null;
    const x = r[0];
    return { id: String(x.id), filename: String(x.filename), ok: Boolean(x.ok), run_id: (x.run_id as string) ?? null, errors: arr<string>(x.errors), warnings: arr<string>(x.warnings), created_at: iso(x.created_at)! };
  }
  async logTick(source: string, runId: string | null, result: unknown) {
    await this.q(`insert into tick_log(source,run_id,result) values($1,$2,$3)`, [source, runId, JSON.stringify(result ?? null)]);
  }
}
