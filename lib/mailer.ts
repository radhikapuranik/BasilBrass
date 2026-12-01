export interface OutgoingMail {
  from: string;
  to: string;
  subject: string;
  text: string;
  reply_to?: string;
  /** Continue an existing Gmail conversation. */
  thread_id?: string;
  in_reply_to?: string;
  references?: string;
}

export interface SendResult {
  /** Provider ids in the same order as the input; null where that message failed. */
  ids: (string | null)[];
  error: string | null;
  /** Gmail thread id and RFC Message-ID of each sent message (null where unknown). */
  thread_ids?: (string | null)[];
  message_ids?: (string | null)[];
}

export interface Mailer {
  readonly name: string;
  sendBatch(messages: OutgoingMail[]): Promise<SendResult>;
}

/** Test/dev mailer: records messages; can be forced to fail. */
export class FakeMailer implements Mailer {
  readonly name = "fake";
  sent: OutgoingMail[] = [];
  down = false;
  async sendBatch(messages: OutgoingMail[]): Promise<SendResult> {
    if (this.down) return { ids: messages.map(() => null), error: "Email provider down (forced)" };
    this.sent.push(...messages);
    const base = this.sent.length - messages.length;
    return {
      ids: messages.map((_, i) => `fake-${base + i}`),
      error: null,
      thread_ids: messages.map((m, i) => m.thread_id ?? `thread-${base + i}`),
      message_ids: messages.map((_, i) => `<fake-${base + i}@mail.test>`),
    };
  }
}
