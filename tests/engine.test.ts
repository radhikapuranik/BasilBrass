import fs from "fs";
import { describe, expect, it } from "vitest";
import { closeNow, createRunFromUpload, fastForward, ingestReply, processDue, type Deps } from "../lib/engine";
import { sendEmails } from "../lib/outbox";
import { buildReport } from "../lib/engine";
import { Clock, eventFile, guestRows, makeDeps, xlsx, GUEST_HEAD, EVENT_HEAD } from "./helpers";

async function upload(deps: Deps, data: Uint8Array, name = "list.xlsx") {
  const r = await createRunFromUpload(deps, name, data);
  return r;
}
const reply = (deps: Deps, runId: string, guestId: string, text: string, extra: Record<string, unknown> = {}) =>
  ingestReply(deps, { source: "api", runId, guestId, text, ...extra });

async function emails(deps: Deps, runId: string) {
  return deps.store.getEmails(runId);
}
const count = (list: { type: string; guest_id: string | null }[], type: string, guestUuid?: string) =>
  list.filter((e) => e.type === type && (guestUuid === undefined || e.guest_id === guestUuid)).length;

describe("e2e (a): the professor's template file", () => {
  it("invite → 2 reminders → VIP escalation → exact final report", async () => {
    const { deps, clock } = makeDeps();
    const r = await upload(deps, new Uint8Array(fs.readFileSync("public/template.xlsx")), "BasilBrass_Input_Template.xlsx");
    expect(r).toMatchObject({ ok: true, event_id: "EV-01", guests: 1, invites_sent: 1 });
    const id = r.run_id!;
    clock.advance(15);
    await processDue(deps, id);
    clock.advance(15);
    await processDue(deps, id);
    clock.advance(14);
    await processDue(deps, id);
    let list = await emails(deps, id);
    expect(list.map((e) => e.type)).toEqual(["INVITE", "REMINDER", "REMINDER"]);
    clock.advance(1);
    await processDue(deps, id);
    list = await emails(deps, id);
    expect(list.map((e) => e.type)).toEqual(["INVITE", "REMINDER", "REMINDER", "ESCALATION", "FINAL"]);
    const esc = list.find((e) => e.type === "ESCALATION")!;
    expect(esc.subject).toBe("[EV-01] ESCALATION [G001]");
    expect(esc.intended_to).toBe("host@example.com");
    expect(esc.body).toMatch(/G001.*Neha Joshi.*neha.joshi@example.com.*NOT counted/s);
    const fin = list.find((e) => e.type === "FINAL")!;
    expect(fin.subject).toBe("[EV-01] Final headcount");
    expect(fin.body).toBe("G001 | NO_REPLY | 0\n\nTotal headcount: 0\n\nDietary requirements:\nNone: 0");
    expect(list.every((e) => e.status === "test_address")).toBe(true);
    expect((await deps.store.getRun(id))!.status).toBe("final");
  });
});

describe("e2e (b): 10 guests, capacity 8", () => {
  it("handles plus-ones, typos, maybe → yes, unclear, VIP no-reply, opt-out, waitlist and promotion", async () => {
    const { deps, clock } = makeDeps();
    const rows = guestRows(10, { vip: (i) => (i === 9 ? "Yes" : "No") });
    const r = await upload(deps, eventFile(rows, { venue_capacity: 8, reminder_gap_minutes: 10, rsvp_window_minutes: 60 }));
    const id = r.run_id!;
    const step = async (gid: string, text: string) => {
      clock.advance(1);
      return reply(deps, id, gid, text);
    };
    expect((await step("G001", "+1")).final_status).toBe("ATTENDING"); // 2
    expect((await step("G002", "yes with my wife")).party_size).toBe(2); // 4
    expect((await step("G003", "yess")).party_size).toBe(1); // 5
    const m = await step("G004", "maybe, let me check");
    expect(m.decision).toBe("CLARIFY");
    expect(m.emails?.[0].subject).toBe("[EV-01] Quick check about Annual Client Dinner");
    expect((await step("G005", "not sure yet")).decision).toBe("CLARIFY");
    expect((await step("G006", "leave me alone")).state).toBe("OPTED_OUT");
    expect((await step("G007", "family of four")).final_status).toBe("WAITLISTED"); // party of 4: 9 > 8
    const g7 = (await deps.store.getGuests(id)).find((g) => g.guest_id === "G007")!;
    expect(g7.seat_state).toBe("WAITLISTED");
    expect(count(await emails(deps, id), "WAITLIST", g7.id)).toBe(1);
    // G004 answers the clarification: yes → 6 seats used (G001 2, G002 2, G003 1, G004 1).
    expect((await step("G004", "yes, coming")).party_size).toBe(1);
    // G002 changes their mind: no → frees 2 seats → G007 (4) fits in 8-4=4.
    expect((await step("G002", "sorry, can't make it")).final_status).toBe("DECLINED");
    const g7b = (await deps.store.getGuests(id)).find((g) => g.guest_id === "G007")!;
    expect(g7b.seat_state).toBe("SEATED");
    expect(count(await emails(deps, id), "SEAT_CONFIRMED", g7b.id)).toBe(1);
    // G005 still unclear after the clarification → DECLINED.
    expect((await step("G005", "hmm")).state).toBe("UNCLEAR_FINAL");
    // Opted-out guest writes again: nothing changes, no email.
    const before = (await emails(deps, id)).length;
    expect((await step("G006", "yes I'll come")).ignored_reason).toBe("opted_out");
    expect((await emails(deps, id)).length).toBe(before);

    await closeNow(deps, id);
    const list = await emails(deps, id);
    const fin = list.find((e) => e.type === "FINAL")!;
    expect(fin.body.split("\n\n")[0]).toBe(
      [
        "G001 | ATTENDING | 2",
        "G002 | DECLINED | 0",
        "G003 | ATTENDING | 1",
        "G004 | ATTENDING | 1",
        "G005 | DECLINED | 0",
        "G006 | DECLINED | 0",
        "G007 | ATTENDING | 4",
        "G008 | NO_REPLY | 0",
        "G009 | NO_REPLY | 0",
        "G010 | NO_REPLY | 0",
      ].join("\n"),
    );
    expect(fin.body).toContain("Total headcount: 8\n\nDietary requirements:\nNone: 8");
    expect(list.filter((e) => e.type === "ESCALATION").map((e) => e.subject)).toEqual(["[EV-01] ESCALATION [G010]"]);
    // Escalation before the final email.
    expect(list.findIndex((e) => e.type === "ESCALATION")).toBeLessThan(list.findIndex((e) => e.type === "FINAL"));
    // Every email subject starts with [EV-01]; nothing to declined/opted-out guests after their answer.
    expect(list.every((e) => e.subject.startsWith("[EV-01] "))).toBe(true);
    const g6 = (await deps.store.getGuests(id)).find((g) => g.guest_id === "G006")!;
    expect(list.filter((e) => e.guest_id === g6.id).map((e) => e.type)).toEqual(["INVITE"]);
  });
});

describe("e2e (c)(d)(e)", () => {
  it("(c) everyone declines", async () => {
    const { deps } = makeDeps();
    const id = (await upload(deps, eventFile(guestRows(4))))!.run_id!;
    for (const g of ["G001", "G002", "G003", "G004"]) await reply(deps, id, g, "no");
    await closeNow(deps, id);
    const fin = (await emails(deps, id)).find((e) => e.type === "FINAL")!;
    expect(fin.body).toBe("G001 | DECLINED | 0\nG002 | DECLINED | 0\nG003 | DECLINED | 0\nG004 | DECLINED | 0\n\nTotal headcount: 0\n\nDietary requirements:\nNone: 0");
    expect(count(await emails(deps, id), "REMINDER")).toBe(0);
  });
  it("(d) nobody replies: 2 reminders each, never 3, none at/after close", async () => {
    const { deps, clock } = makeDeps();
    const id = (await upload(deps, eventFile(guestRows(3), { reminder_gap_minutes: 10, rsvp_window_minutes: 30 }))).run_id!;
    for (let i = 0; i < 40; i++) {
      clock.advance(1);
      await processDue(deps, id);
    }
    const list = await emails(deps, id);
    expect(count(list, "REMINDER")).toBe(6);
    const g = (await deps.store.getGuests(id))[0];
    expect(count(list, "REMINDER", g.id)).toBe(2);
    expect(list.find((e) => e.type === "FINAL")!.body).toContain("Total headcount: 0");
  });
  it("reminder 2 is skipped when it would land exactly at close; gap ≥ window → none", async () => {
    const { deps, clock } = makeDeps();
    const id = (await upload(deps, eventFile(guestRows(1), { reminder_gap_minutes: 15, rsvp_window_minutes: 30 }))).run_id!;
    for (let i = 0; i < 35; i++) {
      clock.advance(1);
      await processDue(deps, id);
    }
    expect(count(await emails(deps, id), "REMINDER")).toBe(1);
    const id2 = (await upload(deps, eventFile(guestRows(1), { reminder_gap_minutes: 50, rsvp_window_minutes: 30 }))).run_id!;
    clock.advance(100);
    await processDue(deps, id2);
    expect(count(await emails(deps, id2), "REMINDER")).toBe(0);
  });
  it("no reminders after any reply (even a maybe)", async () => {
    const { deps, clock } = makeDeps();
    const id = (await upload(deps, eventFile(guestRows(1), { reminder_gap_minutes: 5, rsvp_window_minutes: 30 }))).run_id!;
    await reply(deps, id, "G001", "maybe");
    clock.advance(29);
    await processDue(deps, id);
    expect(count(await emails(deps, id), "REMINDER")).toBe(0);
  });
  it("(e) VIP demand above capacity: VIPs by reply order, later VIPs waitlisted", async () => {
    const { deps, clock } = makeDeps();
    const id = (await upload(deps, eventFile(guestRows(4, { vip: () => "Yes" }), { venue_capacity: 3 }))).run_id!;
    for (const [g, t] of [["G003", "yes +1"], ["G001", "yes"], ["G002", "yes"], ["G004", "yes"]]) {
      clock.advance(1);
      await reply(deps, id, g, t);
    }
    await closeNow(deps, id);
    const fin = (await emails(deps, id)).find((e) => e.type === "FINAL")!;
    expect(fin.body.split("\n\n")[0]).toBe("G001 | ATTENDING | 1\nG002 | WAITLISTED | 0\nG003 | ATTENDING | 2\nG004 | WAITLISTED | 0");
    expect(fin.body).toContain("Total headcount: 3");
  });
  it("a late VIP yes bumps a non-VIP to the waitlist", async () => {
    const { deps, clock } = makeDeps();
    const rows = [["G1", "A", "a@example.com", "No"], ["G2", "V", "v@example.com", "Yes"]];
    const id = (await upload(deps, eventFile(rows, { venue_capacity: 1 }))).run_id!;
    await reply(deps, id, "G1", "yes");
    clock.advance(1);
    await reply(deps, id, "G2", "yes");
    const gs = await deps.store.getGuests(id);
    expect(gs.map((g) => g.seat_state)).toEqual(["WAITLISTED", "SEATED"]);
    expect(count(await emails(deps, id), "WAITLIST", gs[0].id)).toBe(1);
  });
});

describe("e2e (f): invalid files never email guests", () => {
  const cases: [string, Uint8Array, string][] = [
    ["missing Event sheet", xlsx({ Guests: [GUEST_HEAD, ["G1", "A", "a@example.com", "No"]] }), "f.xlsx"],
    ["empty guest list", xlsx({ Guests: [GUEST_HEAD], Event: [EVENT_HEAD, ["EV-2", "D", 5, "host@example.com", 5, 10]] }), "f.xlsx"],
    ["guest without email", eventFile([["G1", "A", "", "No"]]), "f.xlsx"],
    ["no host email", eventFile(guestRows(2), { host_email: "" }), "f.xlsx"],
    ["not excel", new TextEncoder().encode("a,b,c"), "f.csv"],
    ["corrupt", new Uint8Array([80, 75, 3, 4, 0, 0, 1, 2, 3]), "f.xlsx"],
  ];
  for (const [name, data, fname] of cases)
    it(name, async () => {
      const { deps, store, mailer } = makeDeps();
      const r = await upload(deps, data, fname);
      expect(r.ok).toBe(false);
      expect(r.status).toBe(422);
      expect(r.guest_emails_sent).toBe(0);
      expect(r.errors.join(" ")).toMatch(/No emails have been sent to guests/);
      const all = [...store.emails.values()];
      expect(all.every((e) => e.type === "HOST_PROBLEMS")).toBe(true);
      expect(mailer.sent.every((m) => /Problem with your guest list/.test(m.subject))).toBe(true);
      expect([...store.uploads.values()][0].ok).toBe(false);
    });
  it("host gets ONE problems email when the host email is valid", async () => {
    const { deps, store } = makeDeps();
    const r = await upload(deps, eventFile([["G1", "A", "", "No"]]));
    expect(r.host_notified).toBe(true);
    const e = [...store.emails.values()];
    expect(e).toHaveLength(1);
    expect(e[0].subject).toBe("[EV-01] Problem with your guest list");
    expect(e[0].body).toMatch(/Row 2 \(G1\): email is missing/);
  });
});

describe("e2e (g)(h)(i)(j) and safety", () => {
  it("(g) 120 guests, 120 replies", async () => {
    const { deps, clock } = makeDeps();
    const id = (await upload(deps, eventFile(guestRows(120), { venue_capacity: 100 }))).run_id!;
    const texts = ["yes", "no", "yes +1", "maybe", "can't make it", "coming with my wife", "👍", "stop"];
    for (let i = 0; i < 120; i++) {
      clock.advance(0.1);
      await reply(deps, id, `G${String(i + 1).padStart(3, "0")}`, texts[i % texts.length]);
    }
    await closeNow(deps, id);
    const fin = (await emails(deps, id)).find((e) => e.type === "FINAL")!;
    const total = Number(/Total headcount: (\d+)/.exec(fin.body)![1]);
    expect(total).toBeLessThanOrEqual(100);
    expect(fin.body.split("\n").filter((l) => / \| /.test(l))).toHaveLength(120);
  });
  it("(h) AI unavailable → rules, no crash", async () => {
    const { deps } = makeDeps();
    process.env.AI_FORCE_DOWN = "1";
    const d2 = { ...deps, useAi: true };
    const id = (await upload(d2, eventFile(guestRows(2)))).run_id!;
    const r = await reply(d2, id, "G001", "Yes, I'd love to come and will be bringing my wife along");
    delete process.env.AI_FORCE_DOWN;
    expect(r.ok).toBe(true);
    expect(["fallback", "rule"]).toContain(r.parser);
    expect(r.decision).toBeDefined();
  });
  it("(i) email provider down → logged failure, no crash", async () => {
    const { deps, mailer } = makeDeps();
    mailer.down = true;
    const r = await upload(deps, eventFile([["G1", "A", "a@realmail.com", "No"]], { host_email: "h@realmail.com" }));
    expect(r.ok).toBe(true);
    const list = await emails(deps, r.run_id!);
    // Real recipients only (Gmail): no redirect to a test inbox, no "Intended for" banner.
    expect(list[0]).toMatchObject({ status: "failed", to: "a@realmail.com", intended_to: "a@realmail.com" });
    expect(list[0].body).not.toMatch(/Intended for/);
  });
  it("(j) two uploads with the same Event ID at once → two independent runs", async () => {
    const { deps } = makeDeps();
    const [a, b] = await Promise.all([upload(deps, eventFile(guestRows(2))), upload(deps, eventFile(guestRows(3)))]);
    expect(a.run_id).not.toBe(b.run_id);
    await reply(deps, a.run_id!, "G001", "yes");
    expect((await deps.store.getGuests(b.run_id!))[0].state).toBe("PENDING");
  });
  it("processDue ×10 concurrently: no duplicate emails, exactly one finalization", async () => {
    const { deps, clock } = makeDeps();
    const id = (await upload(deps, eventFile(guestRows(5, { vip: (i) => (i < 2 ? "Yes" : "No") }), { reminder_gap_minutes: 5, rsvp_window_minutes: 20 }))).run_id!;
    clock.advance(6);
    await Promise.all(Array.from({ length: 10 }, () => processDue(deps, id)));
    expect(count(await emails(deps, id), "REMINDER")).toBe(5);
    clock.advance(20);
    const res = await Promise.all(Array.from({ length: 10 }, () => processDue(deps, id)));
    expect(res.filter((r) => r.finalized)).toHaveLength(1);
    const list = await emails(deps, id);
    expect(count(list, "FINAL")).toBe(1);
    expect(count(list, "ESCALATION")).toBe(2);
    expect(new Set(list.map((e) => e.idempotency_key)).size).toBe(list.length);
  });
  it("late replies are ignored and nobody is emailed after close", async () => {
    const { deps, clock } = makeDeps();
    const id = (await upload(deps, eventFile(guestRows(2)))).run_id!;
    clock.advance(46);
    await processDue(deps, id);
    const n = (await emails(deps, id)).length;
    const r = await reply(deps, id, "G001", "yes");
    expect(r.ignored_reason).toBe("after_close");
    expect((await emails(deps, id)).length).toBe(n);
  });
  it("the caterer (or any outside address) can never be emailed", async () => {
    const { deps } = makeDeps();
    const out = await sendEmails(deps, [{ key: "x", type: "FINAL", run_id: null, guest_id: null, intended_to: "orders@caterer.in", intended_name: "Caterer", subject: "[EV-01] Final headcount", body: "x" }], new Set(["host@example.com"]));
    expect(out[0].status).toBe("blocked");
  });
  it("only one clarification ever; duplicate messages ignored; auto-replies ignored", async () => {
    const { deps, clock } = makeDeps();
    const id = (await upload(deps, eventFile(guestRows(2)))).run_id!;
    await reply(deps, id, "G001", "maybe");
    clock.advance(0.5);
    expect((await reply(deps, id, "G001", "maybe")).ignored_reason).toBe("duplicate");
    clock.advance(2);
    await reply(deps, id, "G001", "not sure");
    expect(count(await emails(deps, id), "CLARIFICATION")).toBe(1);
    const auto = await ingestReply(deps, { source: "email", runId: id, guestId: "G002", text: "I am away", subject: "Out of office" });
    expect(auto.ignored_reason).toBe("auto_reply");
    expect((await deps.store.getGuests(id))[1].state).toBe("PENDING");
  });
  it("matches replies by token, by email + [EventID], and ignores unknown senders", async () => {
    const { deps } = makeDeps();
    const id = (await upload(deps, eventFile(guestRows(2)))).run_id!;
    const [g1, g2] = await deps.store.getGuests(id);
    const byTok = await ingestReply(deps, { source: "email", email: "someone@else.com", text: `yes\n> Ref: ${g1.token}` });
    expect(byTok).toMatchObject({ matched_by: "token", guest_id: "G001", state: "YES" });
    const byEmail = await ingestReply(deps, { source: "email", email: `Guest 2 <${g2.email}>`, subject: "Re: [EV-01] You're invited", text: "no" });
    expect(byEmail).toMatchObject({ matched_by: "email+event_id", guest_id: "G002", state: "NO" });
    const none = await ingestReply(deps, { source: "email", email: "stranger@x.com", text: "yes" });
    expect(none.status).toBe(404);
  });
  it("latest clear answer wins; detail-only updates dietary but not confirmed_at", async () => {
    const { deps, clock } = makeDeps();
    const id = (await upload(deps, eventFile(guestRows(1)))).run_id!;
    await reply(deps, id, "G001", "yes");
    const t1 = (await deps.store.getGuests(id))[0].confirmed_at;
    clock.advance(2);
    await reply(deps, id, "G001", "forgot to say, I'm vegan");
    const g = (await deps.store.getGuests(id))[0];
    expect(g.confirmed_at).toBe(t1);
    expect(g.dietary[0].category).toBe("Vegan");
    clock.advance(2);
    await reply(deps, id, "G001", "sorry, can't come");
    expect((await deps.store.getGuests(id))[0].state).toBe("NO");
  });
  it("fast-forward steps through reminders and close in order", async () => {
    const { deps } = makeDeps(new Clock());
    const id = (await upload(deps, eventFile(guestRows(1), { reminder_gap_minutes: 15, rsvp_window_minutes: 45 }))).run_id!;
    await fastForward(deps, id, 60);
    expect((await emails(deps, id)).map((e) => e.type)).toEqual(["INVITE", "REMINDER", "REMINDER", "FINAL"]);
  });
  it("seat-change emails are capped at 3 per guest", async () => {
    const { deps, clock } = makeDeps();
    const rows = [["G1", "A", "a@example.com", "No"], ["G2", "B", "b@example.com", "No"]];
    const id = (await upload(deps, eventFile(rows, { venue_capacity: 1 }))).run_id!;
    await reply(deps, id, "G1", "yes");
    for (let i = 0; i < 6; i++) {
      clock.advance(1);
      await reply(deps, id, "G2", i % 2 === 0 ? "yes" : "no thanks");
      clock.advance(1);
      await reply(deps, id, "G1", i % 2 === 0 ? "no" : "yes");
    }
    const g1 = (await deps.store.getGuests(id))[0];
    const n = (await emails(deps, id)).filter((e) => e.guest_id === g1.id && (e.type === "WAITLIST" || e.type === "SEAT_CONFIRMED")).length;
    expect(n).toBeLessThanOrEqual(3);
  });
  it("report preview is available before close", async () => {
    const { deps } = makeDeps();
    const id = (await upload(deps, eventFile(guestRows(1)))).run_id!;
    const run = (await deps.store.getRun(id))!;
    expect(buildReport(run, await deps.store.getGuests(id)).subject).toBe("[EV-01] Final headcount");
  });
});
