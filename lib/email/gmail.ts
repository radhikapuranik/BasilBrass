// Gmail via OAuth (the app's own Google account). Sending (users.messages.send) and reading (users.messages.list/get).
// Credentials come only from env: GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_REFRESH_TOKEN, GMAIL_SENDER. Never logged.
import type { Mailer, OutgoingMail, SendResult } from "../mailer";

const API = "https://gmail.googleapis.com/gmail/v1/users/me";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export const gmailConfigured = () =>
  !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET && process.env.GOOGLE_REFRESH_TOKEN && process.env.GMAIL_SENDER);

const tok: { value: string | null; exp: number } = { value: null, exp: 0 };

/** Access token from the stored refresh token (cached until a minute before expiry). */
export async function accessToken(fetchImpl: typeof fetch = fetch): Promise<string> {
  if (tok.value && Date.now() < tok.exp - 60_000) return tok.value;
  const res = await fetchImpl("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID ?? "",
      client_secret: process.env.GOOGLE_CLIENT_SECRET ?? "",
      refresh_token: process.env.GOOGLE_REFRESH_TOKEN ?? "",
      grant_type: "refresh_token",
    }),
    signal: AbortSignal.timeout(15000),
  });
  const j = (await res.json().catch(() => ({}))) as { access_token?: string; expires_in?: number; error?: string; error_description?: string };
  if (!res.ok || !j.access_token) throw new Error(`Google sign-in failed (${res.status}): ${j.error ?? ""} ${j.error_description ?? ""}`.trim());
  tok.value = j.access_token;
  tok.exp = Date.now() + (j.expires_in ?? 3600) * 1000;
  return tok.value;
}

/** Gmail API call with retries on 429/5xx (1 s, 2 s, 4 s + jitter, 4 tries). Throws with a short message on failure. */
export async function gmail<T>(path: string, init: RequestInit = {}, fetchImpl: typeof fetch = fetch): Promise<T> {
  let last = "";
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const res = await fetchImpl(`${API}${path}`, {
        ...init,
        headers: { Authorization: `Bearer ${await accessToken(fetchImpl)}`, "Content-Type": "application/json", ...(init.headers ?? {}) },
        signal: AbortSignal.timeout(20000),
      });
      const j = (await res.json().catch(() => ({}))) as T & { error?: { message?: string } };
      if (res.ok) return j;
      last = `Gmail ${res.status}: ${j.error?.message ?? "error"}`;
      if (res.status === 401) tok.value = null; // token revoked or expired: fetch a new one
      if (res.status !== 429 && res.status < 500 && res.status !== 401) break;
    } catch (e) {
      last = `Gmail unreachable: ${String((e as Error)?.message ?? e)}`;
    }
    if (attempt < 3) await sleep(1000 * 2 ** attempt + Math.random() * 300);
  }
  throw new Error(last);
}

const b64url = (s: string | Buffer) => Buffer.from(s).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
/** RFC 2047 encoded-word for non-ASCII header values. */
const hdr = (s: string) => (/^[\x20-\x7e]*$/.test(s) ? s : `=?UTF-8?B?${Buffer.from(s).toString("base64")}?=`);
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** RFC 2822 message: UTF-8, plain text + simple HTML, threading headers when continuing a conversation. */
export function buildRaw(m: OutgoingMail): string {
  const boundary = `bb_${Math.random().toString(36).slice(2)}`;
  const html = `<div style="font-family:Arial,sans-serif;font-size:14px;line-height:1.5">${esc(m.text).replace(/\n/g, "<br>")}</div>`;
  const lines = [
    `From: ${m.from}`,
    `To: ${m.to}`,
    `Subject: ${hdr(m.subject)}`,
    ...(m.reply_to ? [`Reply-To: ${m.reply_to}`] : []),
    ...(m.in_reply_to ? [`In-Reply-To: ${m.in_reply_to}`] : []),
    ...(m.references ? [`References: ${m.references}`] : []),
    "MIME-Version: 1.0",
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
    "",
    `--${boundary}`,
    "Content-Type: text/plain; charset=UTF-8",
    "Content-Transfer-Encoding: base64",
    "",
    Buffer.from(m.text).toString("base64").replace(/(.{76})/g, "$1\r\n"),
    `--${boundary}`,
    "Content-Type: text/html; charset=UTF-8",
    "Content-Transfer-Encoding: base64",
    "",
    Buffer.from(html).toString("base64").replace(/(.{76})/g, "$1\r\n"),
    `--${boundary}--`,
    "",
  ];
  return b64url(lines.join("\r\n"));
}

/** Sends one at a time, paced to at most 5 per second. A failed message is reported; it never throws. */
export class GmailMailer implements Mailer {
  readonly name = "gmail";
  constructor(private fetchImpl: typeof fetch = fetch, private paceMs = 220) {}

  async sendBatch(messages: OutgoingMail[]): Promise<SendResult> {
    const ids: (string | null)[] = [], thread_ids: (string | null)[] = [], message_ids: (string | null)[] = [];
    let error: string | null = null;
    for (const [i, m] of messages.entries()) {
      if (i) await sleep(this.paceMs);
      try {
        const sent = await gmail<{ id: string; threadId: string }>(`/messages/send`, { method: "POST", body: JSON.stringify({ raw: buildRaw(m), ...(m.thread_id ? { threadId: m.thread_id } : {}) }) }, this.fetchImpl);
        // The RFC Message-ID Gmail assigned: needed for In-Reply-To / References on the next email in this thread.
        const meta = await gmail<{ payload?: { headers?: { name: string; value: string }[] } }>(`/messages/${sent.id}?format=metadata&metadataHeaders=Message-ID`, {}, this.fetchImpl).catch(() => null);
        ids.push(sent.id);
        thread_ids.push(sent.threadId);
        message_ids.push(meta?.payload?.headers?.find((h) => h.name.toLowerCase() === "message-id")?.value ?? null);
      } catch (e) {
        ids.push(null); thread_ids.push(null); message_ids.push(null);
        error = String((e as Error)?.message ?? e);
      }
    }
    return { ids, error, thread_ids, message_ids };
  }
}

export type GmailMessage = {
  id: string; threadId: string; labelIds?: string[]; internalDate?: string;
  payload?: { mimeType?: string; headers?: { name: string; value: string }[]; body?: { data?: string }; parts?: GmailMessage["payload"][] };
};

export function header(m: GmailMessage, name: string): string {
  return m.payload?.headers?.find((h) => h.name.toLowerCase() === name.toLowerCase())?.value ?? "";
}

/** Plain text and HTML bodies of a Gmail message (walks nested multiparts). */
export function bodies(m: GmailMessage): { text: string; html: string } {
  let text = "", html = "";
  const walk = (p?: GmailMessage["payload"]) => {
    if (!p) return;
    const data = p.body?.data ? Buffer.from(p.body.data.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8") : "";
    if (p.mimeType === "text/plain" && !text) text = data;
    else if (p.mimeType === "text/html" && !html) html = data;
    for (const c of p.parts ?? []) walk(c);
  };
  walk(m.payload);
  return { text, html };
}

let labelId: string | null = null;
export const PROCESSED_LABEL = "RSVP-Processed";

/** The "RSVP-Processed" label id (created if missing). */
export async function processedLabel(fetchImpl: typeof fetch = fetch): Promise<string> {
  if (labelId) return labelId;
  const l = await gmail<{ labels?: { id: string; name: string }[] }>(`/labels`, {}, fetchImpl);
  const found = l.labels?.find((x) => x.name === PROCESSED_LABEL);
  if (found) return (labelId = found.id);
  const c = await gmail<{ id: string }>(`/labels`, { method: "POST", body: JSON.stringify({ name: PROCESSED_LABEL, labelListVisibility: "labelShow", messageListVisibility: "show" }) }, fetchImpl);
  return (labelId = c.id);
}

export async function listUnprocessed(sinceIso: string, fetchImpl: typeof fetch = fetch): Promise<string[]> {
  const after = Math.floor(Date.parse(sinceIso) / 1000) - 60;
  const q = encodeURIComponent(`in:inbox -label:${PROCESSED_LABEL} -from:me after:${after}`);
  const r = await gmail<{ messages?: { id: string }[] }>(`/messages?q=${q}&maxResults=50`, {}, fetchImpl);
  return (r.messages ?? []).map((m) => m.id);
}

export const getMessage = (id: string, fetchImpl: typeof fetch = fetch) => gmail<GmailMessage>(`/messages/${id}?format=full`, {}, fetchImpl);
export async function markProcessed(id: string, fetchImpl: typeof fetch = fetch) {
  await gmail(`/messages/${id}/modify`, { method: "POST", body: JSON.stringify({ addLabelIds: [await processedLabel(fetchImpl)] }) }, fetchImpl);
}
export const profile = (fetchImpl: typeof fetch = fetch) => gmail<{ emailAddress: string; messagesTotal: number }>(`/profile`, {}, fetchImpl);
