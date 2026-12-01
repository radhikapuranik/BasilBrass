// Gmail provider (mocked Gmail API): real recipients, threading, reserved domains, caterer block, reply-backs, label, no double-processing.
import { describe, expect, it, beforeEach } from "vitest";
import { createRunFromUpload, ingestReply, type Deps } from "../lib/engine";
import { GmailMailer, buildRaw } from "../lib/email/gmail";
import { pollInbox } from "../lib/email/poll";
import { sendEmails } from "../lib/outbox";
import { eventFile, makeDeps } from "./helpers";

const ev = (rows: (string | number)[][]) => eventFile(rows, { host_email: "host@realmail.com", venue_capacity: 3 });
const decode = (raw: string) => Buffer.from(raw.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8");

/** Minimal Gmail API double: records sends, serves an inbox, applies labels. */
function fakeGmail() {
  const sent: { raw: string; threadId?: string }[] = [];
  const inbox = new Map<string, { id: string; threadId: string; from: string; subject: string; text: string; msgId: string; labels: string[] }>();
  let n = 0;
  const f = (async (url: string | URL, init?: RequestInit) => {
    const u = String(url);
    const ok = (j: unknown) => new Response(JSON.stringify(j), { status: 200, headers: { "content-type": "application/json" } });
    if (u.includes("oauth2.googleapis.com/token")) return ok({ access_token: "t", expires_in: 3600 });
    if (u.endsWith("/messages/send")) {
      const b = JSON.parse(String(init?.body));
      sent.push(b);
      n++;
      return ok({ id: `m${n}`, threadId: b.threadId ?? `t${n}` });
    }
    if (/\/messages\/m\d+\?format=metadata/.test(u)) return ok({ payload: { headers: [{ name: "Message-ID", value: `<${u.match(/m\d+/)![0]}@mail.gmail.com>` }] } });
    if (u.includes("/labels") && init?.method === "POST") return ok({ id: "L1" });
    if (u.includes("/labels")) return ok({ labels: [] });
    if (u.includes("/messages?q=")) return ok({ messages: [...inbox.values()].filter((m) => !m.labels.includes("L1")).map((m) => ({ id: m.id })) });
    const modify = /\/messages\/(\w+)\/modify/.exec(u);
    if (modify) { inbox.get(modify[1])!.labels.push("L1"); return ok({}); }
    const get = /\/messages\/(\w+)\?format=full/.exec(u);
    if (get) {
      const m = inbox.get(get[1])!;
      return ok({ id: m.id, threadId: m.threadId, internalDate: String(nowMs()), payload: { mimeType: "text/plain", headers: [{ name: "From", value: m.from }, { name: "Subject", value: m.subject }, { name: "Message-ID", value: m.msgId }], body: { data: Buffer.from(m.text).toString("base64url") } } });
    }
    return new Response("{}", { status: 404 });
  }) as typeof fetch;
  return { f, sent, inbox };
}

let nowMs = () => Date.now();
let gm: ReturnType<typeof fakeGmail>;
let deps: Deps;
beforeEach(async () => {
  process.env.GOOGLE_CLIENT_ID = "x"; process.env.GOOGLE_CLIENT_SECRET = "x"; process.env.GOOGLE_REFRESH_TOKEN = "x"; process.env.GMAIL_SENDER = "rsvp@school.co";
  gm = fakeGmail();
  deps = makeDeps().deps;
  nowMs = () => deps.now().getTime();
  deps.mailer = new GmailMailer(gm.f, 0);
});

/** Raw message with the RFC 2047 Subject decoded, as a mail client would show it. */
const headersOf = (i: number) => decode(gm.sent[i].raw).replace(/^Subject: =\?UTF-8\?B\?([^?]+)\?=$/m, (_, b) => `Subject: ${Buffer.from(b, "base64").toString("utf8")}`);
async function runWith(rows: (string | number)[][]) {
  const r = await createRunFromUpload(deps, "list.xlsx", ev(rows));
  expect(r.ok).toBe(true);
  return r.run_id!;
}
function arrive(id: string, threadId: string, from: string, subject: string, text: string) {
  gm.inbox.set(id, { id, threadId, from, subject, text, msgId: `<${id}@guest.mail>`, labels: [] });
}

describe("Gmail provider", () => {
  it("sends invites to each guest's REAL address (no redirect), skips reserved test domains", async () => {
    await runWith([["G1", "Asha", "asha@realmail.com", "No"], ["G2", "Ben", "ben@example.com", "No"]]);
    expect(gm.sent).toHaveLength(1);
    expect(headersOf(0)).toMatch(/^To: asha@realmail\.com$/m);
    expect(headersOf(0)).toMatch(/^From: Basil & Brass RSVP <[^>]+>$/m);
    expect(headersOf(0)).toMatch(/^Subject: \[EV-01\]/m);
    const list = await deps.store.getEmails((await deps.store.listRuns(1))[0].id);
    expect(list.find((e) => e.intended_to === "ben@example.com")?.status).toBe("test_address");
  });

  it("refuses anyone outside this run's guests and host (the caterer is never emailed)", async () => {
    const runId = await runWith([["G1", "Asha", "asha@realmail.com", "No"]]);
    const recs = await sendEmails(deps, [{ key: "x:caterer", type: "FINAL", run_id: runId, guest_id: null, intended_to: "chef@caterer.com", intended_name: "Caterer", subject: "[EV-01] x", body: "x" }], new Set(["host@realmail.com", "asha@realmail.com"]));
    expect(recs[0].status).toBe("blocked");
    expect(gm.sent.some((s) => decode(s.raw).includes("chef@caterer.com"))).toBe(false);
  });

  it("a YES reply from Gmail is read, labelled once, and gets ONE confirmation reply-back in the same thread", async () => {
    await runWith([["G1", "Asha", "asha@realmail.com", "No"]]);
    arrive("in1", "t1", "Asha <asha@realmail.com>", "Re: [EV-01] You're invited", "Yes, I'll come with my husband. I'm vegan.");
    const r = await pollInbox(deps, { fetchImpl: gm.f });
    expect(r).toMatchObject({ checked: 1, processed: 1 });
    expect(gm.inbox.get("in1")!.labels).toContain("L1");
    expect(gm.sent).toHaveLength(2);
    expect(gm.sent[1].threadId).toBe("t1");
    const back = headersOf(1);
    expect(back).toMatch(/^Subject: Re: \[EV-01\]/m);
    expect(back).toMatch(/^In-Reply-To: <in1@guest\.mail>$/m);
    expect(back).toMatch(/^References: .*<in1@guest\.mail>/m);
    expect(Buffer.from(back.split("\r\n\r\n")[2].split("\r\n--")[0], "base64").toString()).toMatch(/You're confirmed for .* with 2 guests\. Dietary: .*vegan/i);
    // a second poll processes nothing new
    expect(await pollInbox(deps, { fetchImpl: gm.f })).toMatchObject({ checked: 0 });
    expect(gm.sent).toHaveLength(2);
  });

  it("maybe → exactly one clarification (no extra reply-back); still unclear after it → nothing more", async () => {
    await runWith([["G1", "Asha", "asha@realmail.com", "No"]]);
    arrive("in1", "t1", "asha@realmail.com", "Re: [EV-01] invite", "maybe, not sure yet");
    await pollInbox(deps, { fetchImpl: gm.f });
    expect(gm.sent).toHaveLength(2);
    expect(headersOf(1)).toMatch(/Quick check|Re: \[EV-01\]/);
    arrive("in2", "t1", "asha@realmail.com", "Re: [EV-01] invite", "hmm still don't know");
    await pollInbox(deps, { fetchImpl: gm.f });
    expect(gm.sent).toHaveLength(2);
  });

  it("NO and opt-out get no reply-back by default (ACK_ON_DECLINE=false)", async () => {
    await runWith([["G1", "Asha", "asha@realmail.com", "No"], ["G2", "Ben", "ben@realmail.com", "No"]]);
    arrive("in1", "t1", "asha@realmail.com", "Re: [EV-01] invite", "No, sorry, can't make it.");
    arrive("in2", "t2", "ben@realmail.com", "Re: [EV-01] invite", "Please remove me from this list.");
    await pollInbox(deps, { fetchImpl: gm.f });
    expect(gm.sent).toHaveLength(2); // the two invites only
  });

  it("never replies to auto-replies or unknown senders", async () => {
    await runWith([["G1", "Asha", "asha@realmail.com", "No"]]);
    arrive("in1", "t1", "asha@realmail.com", "Out of office: Re: [EV-01] invite", "I am away until Monday.");
    arrive("in2", "tX", "stranger@realmail.com", "hello", "yes");
    await pollInbox(deps, { fetchImpl: gm.f });
    expect(gm.sent).toHaveLength(1);
    expect(gm.inbox.get("in2")!.labels).toContain("L1");
  });

  it("detail-only follow-ups get 'Noted, thank you' at most twice", async () => {
    await runWith([["G1", "Asha", "asha@realmail.com", "No"]]);
    const run = (await deps.store.listRuns(1))[0].id;
    await ingestReply(deps, { source: "email", runId: run, guestId: "G1", text: "Yes, just me" });
    const before = (await deps.store.getEmails(run)).filter((e) => e.type === "REPLY_BACK").length;
    for (const t of ["forgot to say I'm vegan", "also allergic to nuts", "and gluten-free please"]) await ingestReply(deps, { source: "email", runId: run, guestId: "G1", text: t });
    const after = (await deps.store.getEmails(run)).filter((e) => e.type === "REPLY_BACK").length;
    expect(after - before).toBeLessThanOrEqual(2);
  });

  it("builds a valid UTF-8 message with plain text and HTML parts", () => {
    const raw = decode(buildRaw({ from: "Basil & Brass RSVP <a@b.co>", to: "x@y.co", subject: "[EV-01] Café ☕", text: "Hi <there>" }));
    expect(raw).toMatch(/^Subject: =\?UTF-8\?B\?/m);
    expect(raw).toMatch(/text\/plain; charset=UTF-8/);
    expect(raw).toMatch(/text\/html; charset=UTF-8/);
  });
});
