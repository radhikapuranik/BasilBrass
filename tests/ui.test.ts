import { describe, expect, it } from "vitest";
import { clock, confidenceLevel, friendlyProblem, istTime, journey, relTime, understood } from "../components/ui/logic";

const run = (o: Partial<Parameters<typeof journey>[0]> = {}) => ({
  status: "open",
  uploaded_at: "2026-12-01T10:00:00.000Z",
  first_email_at: "2026-12-01T10:00:01.000Z",
  closes_at: "2026-12-01T10:45:01.000Z",
  finalized_at: null,
  reminder_gap_min: 15,
  window_min: 45,
  ...o,
});
const at = (min: number) => Date.parse("2026-12-01T10:00:01.000Z") + min * 60_000;

describe("UI helpers (presentation only)", () => {
  it("formats IST times and relative times", () => {
    expect(istTime("2026-12-01T10:00:00.000Z")).toBe("3:30 pm IST");
    expect(relTime(9 * 60_000)).toBe("in 9 min");
    expect(relTime(65 * 60_000)).toBe("in 1 h 5 min");
    expect(relTime(-3 * 60_000)).toBe("3 min ago");
    expect(clock(65_000)).toBe("1:05");
    expect(clock(3_725_000)).toBe("1:02:05");
  });

  it("journey: steps move from upcoming to done with the clock", () => {
    const s0 = journey(run(), [], at(1));
    expect(s0.map((s) => s.state)).toEqual(["done", "done", "active", "upcoming", "upcoming", "upcoming"]);
    const s1 = journey(run(), [{ type: "REMINDER", created_at: new Date(at(15.5)).toISOString() }], at(20));
    expect(s1[2]).toMatchObject({ title: "Reminder 1", state: "done", note: "Sent to 1 guest with no reply" });
    expect(s1[3].state).toBe("active");
    const fin = journey(run({ status: "final", finalized_at: "2026-12-01T10:45:30.000Z" }), [], at(46));
    expect(fin.every((s) => s.state === "done")).toBe(true);
  });

  it("journey: reminders that fall after the close are shown as skipped", () => {
    const s = journey(run({ reminder_gap_min: 30, closes_at: new Date(at(45)).toISOString() }), [], at(1));
    expect(s[2].state).toBe("active");
    expect(s[3].state).toBe("skipped");
  });

  it("journey: an event closed early marks unsent reminders as closed early", () => {
    const s = journey(run({ status: "final", closes_at: new Date(at(2)).toISOString(), finalized_at: new Date(at(2)).toISOString() }), [], at(3));
    expect(s[2]).toMatchObject({ state: "skipped", note: "Not sent: the RSVP was closed early" });
    expect(s[5].state).toBe("done");
  });

  it("turns parser errors into friendly, actionable cards", () => {
    expect(friendlyProblem("Row 7 (G007): email is missing.")).toEqual({ where: "Row 7 · G007", text: "Row 7 (G007) has no email.", fix: "Add an email and upload again." });
    expect(friendlyProblem("Event: venue_capacity is missing.").text).toBe("The Event sheet has no venue capacity.");
    expect(friendlyProblem('Row 3 (G002): guest_id "G001" is used twice (also on row 2).').fix).toMatch(/duplicate/);
    expect(friendlyProblem("Something new.").fix).toBe("Fix this in the file and upload again.");
  });

  it("describes a reading in plain words", () => {
    expect(understood({ attending: "YES", plus_ones: 1, plus_ones_certain: true, dietary: [{ who: "guest", category: "Vegetarian" }], confidence: 0.95 })).toBe("Coming · bringing 1 · Vegetarian");
    expect(understood({ attending: "NO", plus_ones: null, confidence: 0.99 })).toBe("Not coming");
    expect(understood({ attending: "MAYBE", plus_ones: null, confidence: 0.9 })).toBe("Not sure yet");
    expect(understood({ attending: "NO", plus_ones: null, opt_out: true, confidence: 1 })).toBe("Asked not to be contacted again");
    expect(confidenceLevel(0.9)).toBe("hi");
    expect(confidenceLevel(0.5)).toBe("lo");
  });
});
