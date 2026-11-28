import { createHash } from "crypto";

export interface OutgoingMail {
  from: string;
  to: string;
  subject: string;
  text: string;
  reply_to?: string;
}

export interface SendResult {
  /** Provider ids in the same order as the input; null where that message failed. */
  ids: (string | null)[];
  error: string | null;
}

export interface Mailer {
  readonly name: string;
  sendBatch(messages: OutgoingMail[]): Promise<SendResult>;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Resend batch API: up to 100 emails per call, retries 429/5xx with backoff, never throws. */
export class ResendMailer implements Mailer {
  readonly name = "resend";
  constructor(private apiKey: string) {}

  async sendBatch(messages: OutgoingMail[]): Promise<SendResult> {
    const ids: (string | null)[] = [];
    let error: string | null = null;
    for (let i = 0; i < messages.length; i += 100) {
      const chunk = messages.slice(i, i + 100);
      const res = await this.sendChunk(chunk);
      ids.push(...res.ids);
      if (res.error) error = res.error;
    }
    return { ids, error };
  }

  private async sendChunk(chunk: OutgoingMail[]): Promise<SendResult> {
    const idem = createHash("sha256")
      .update(chunk.map((m) => `${m.to}|${m.subject}|${m.text}`).join("\n"))
      .digest("hex");
    const delays = [1000, 2000, 4000];
    let last = "";
    for (let attempt = 0; attempt < 4; attempt++) {
      try {
        const single = chunk.length === 1;
        const res = await fetch(single ? "https://api.resend.com/emails" : "https://api.resend.com/emails/batch", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${this.apiKey}`,
            "Content-Type": "application/json",
            "Idempotency-Key": idem,
          },
          body: JSON.stringify(single ? chunk[0] : chunk),
          signal: AbortSignal.timeout(15000),
        });
        const json = (await res.json().catch(() => ({}))) as { id?: string; data?: { id: string }[]; message?: string };
        if (res.ok) {
          const ids = single ? [json.id ?? null] : (json.data ?? []).map((d) => d.id ?? null);
          while (ids.length < chunk.length) ids.push(null);
          return { ids, error: null };
        }
        last = `Resend ${res.status}: ${json.message ?? "error"}`;
        if (res.status === 429 || res.status >= 500) {
          if (attempt < 3) await sleep(delays[attempt] + Math.random() * 300);
          continue;
        }
        break; // 4xx other than 429: do not retry
      } catch (e) {
        last = `Resend unreachable: ${String((e as Error)?.message ?? e)}`;
        if (attempt < 3) await sleep(delays[attempt] + Math.random() * 300);
      }
    }
    return { ids: chunk.map(() => null), error: last };
  }
}

/** Test/dev mailer: records messages; can be forced to fail. */
export class FakeMailer implements Mailer {
  readonly name = "fake";
  sent: OutgoingMail[] = [];
  down = false;
  async sendBatch(messages: OutgoingMail[]): Promise<SendResult> {
    if (this.down) return { ids: messages.map(() => null), error: "Email provider down (forced)" };
    this.sent.push(...messages);
    return { ids: messages.map((_, i) => `fake-${this.sent.length - messages.length + i}`), error: null };
  }
}
