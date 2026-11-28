import fs from "fs";
import * as XLSX from "xlsx";
import { describe, expect, it } from "vitest";
import { parseWorkbook, parseVip } from "../lib/excel";
import { EVENT_HEAD, GUEST_HEAD, eventFile, guestRows, xlsx } from "./helpers";

const EV = ["EV-01", "Dinner", 60, "host@example.com", 15, 45];
const ok = (rows = guestRows(3)) => xlsx({ Guests: [GUEST_HEAD, ...rows], Event: [EVENT_HEAD, EV] });
const errs = (data: Uint8Array, name = "f.xlsx") => parseWorkbook(name, data).errors.join("\n");

describe("excel: the professor's template", () => {
  it("parses BasilBrass_Input_Template.xlsx exactly", () => {
    const r = parseWorkbook("BasilBrass_Input_Template.xlsx", new Uint8Array(fs.readFileSync("public/template.xlsx")));
    expect(r.ok).toBe(true);
    expect(r.event).toMatchObject({ event_id: "EV-01", event_name: "Annual Client Dinner", capacity: 60, host_email: "host@example.com", reminder_gap_min: 15, window_min: 45 });
    expect(r.guests).toEqual([expect.objectContaining({ guest_id: "G001", name: "Neha Joshi", email: "neha.joshi@example.com", is_vip: true })]);
  });
});

describe("excel: tolerant reading", () => {
  it("accepts header variants (case, spaces, _ and -)", () => {
    const d = xlsx({
      " guests ": [["Guest ID", "NAME", "E-mail", "V.I.P"].slice(0, 3).concat(["VIP"]), ["g1", "A", "a@x.com", "y"]],
      EVENT: [["Event ID", "Event Name", "Venue Capacity", "Host Email", "Reminder Gap (minutes)", "RSVP Window (minutes after the first email)"], EV],
    });
    const r = parseWorkbook("x.xlsx", d);
    expect(r.errors).toEqual([]);
    expect(r.guests[0]).toMatchObject({ guest_id: "g1", is_vip: true });
  });
  it("keeps guest IDs exactly as written, row order, trims, lowercases emails for matching", () => {
    const r = parseWorkbook("x.xlsx", ok([["  g-07 ", " Asha ", " Asha@Mail.COM ", "No"], ["001", "B", "b@x.com", ""]]));
    expect(r.guests.map((g) => g.guest_id)).toEqual(["g-07", "001"]);
    expect(r.guests[0]).toMatchObject({ name: "Asha", email: "Asha@Mail.COM", email_lc: "asha@mail.com", row_order: 0 });
  });
  it("reads numbers stored as text and numeric IDs", () => {
    const d = xlsx({ Guests: [GUEST_HEAD, [101, "A", "a@x.com", 1]], Event: [EVENT_HEAD, ["EV-9", "D", " 40 ", "h@x.com", "10", "30"]] });
    const r = parseWorkbook("x.xlsx", d);
    expect(r.ok).toBe(true);
    expect(r.event.capacity).toBe(40);
    expect(r.guests[0]).toMatchObject({ guest_id: "101", is_vip: true });
  });
  it("skips blank rows and warns on extra columns and sheets", () => {
    const d = xlsx({ Guests: [[...GUEST_HEAD, "notes"], ["G1", "A", "a@x.com", "No", "hi"], [null, null, null, null], ["G2", "B", "b@x.com", "", ""]], Event: [EVENT_HEAD, EV], Extra: [["x"]] });
    const r = parseWorkbook("x.xlsx", d);
    expect(r.guests).toHaveLength(2);
    expect(r.warnings.join(" ")).toMatch(/notes/);
    expect(r.warnings.join(" ")).toMatch(/Extra/);
  });
  it("uses computed values of formulas", () => {
    const ws = XLSX.utils.aoa_to_sheet([EVENT_HEAD, ["EV-1", "D", 0, "h@x.com", 5, 20]]);
    ws["C2"] = { t: "n", v: 50, f: "25*2" };
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([GUEST_HEAD, ["G1", "A", "a@x.com", "No"]]), "Guests");
    XLSX.utils.book_append_sheet(wb, ws, "Event");
    const r = parseWorkbook("x.xlsx", new Uint8Array(XLSX.write(wb, { type: "array", bookType: "xlsx" })));
    expect(r.event.capacity).toBe(50);
  });
  it("handles merged cells safely (fills the merged value)", () => {
    const ws = XLSX.utils.aoa_to_sheet([GUEST_HEAD, ["G1", "A", "a@x.com", "Yes"], ["G2", "B", "b@x.com", null]]);
    ws["!merges"] = [{ s: { r: 1, c: 3 }, e: { r: 2, c: 3 } }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Guests");
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([EVENT_HEAD, EV]), "Event");
    const r = parseWorkbook("x.xlsx", new Uint8Array(XLSX.write(wb, { type: "array", bookType: "xlsx" })));
    expect(r.guests.map((g) => g.is_vip)).toEqual([true, true]);
  });
  it("accepts .xls (BIFF8)", () => {
    const d = xlsx({ Guests: [GUEST_HEAD, ["G1", "A", "a@x.com", "No"]], Event: [EVENT_HEAD, EV] }, { bookType: "biff8" });
    expect(parseWorkbook("old.xls", d).ok).toBe(true);
  });
  it("VIP values", () => {
    for (const v of ["Yes", "y", "TRUE", "1", "VIP", "vip "]) expect(parseVip(v, v)).toBe(true);
    for (const v of ["No", "n", "false", "0", ""]) expect(parseVip(v, v)).toBe(false);
    expect(parseVip(true, "")).toBe(true);
    expect(parseVip("maybe", "maybe")).toBeNull();
  });
});

describe("excel: validation errors (all reported at once, nothing sent)", () => {
  it("not an Excel file / empty / corrupt / too big", () => {
    expect(errs(new Uint8Array([1, 2]), "list.csv")).toMatch(/not an Excel file/);
    expect(errs(new Uint8Array(), "f.xlsx")).toMatch(/empty/);
    expect(errs(new TextEncoder().encode("this is not a spreadsheet at all"), "f.xlsx")).toMatch(/could not be read|missing/);
    expect(errs(new Uint8Array(5 * 1024 * 1024 + 1), "f.xlsx")).toMatch(/too large/);
  });
  it("missing sheets and columns", () => {
    expect(errs(xlsx({ Guests: [GUEST_HEAD, ["G1", "A", "a@x.com", "No"]] }))).toMatch(/"Event" sheet is missing/);
    expect(errs(xlsx({ Event: [EVENT_HEAD, EV] }))).toMatch(/"Guests" sheet is missing/);
    expect(errs(xlsx({ Guests: [["guest_id", "name"], ["G1", "A"]], Event: [EVENT_HEAD, EV] }))).toMatch(/required column "email"/);
    expect(errs(xlsx({ Guests: [GUEST_HEAD, ["G1", "A", "a@x.com", "No"]], Event: [["event_id", "event_name"], ["E", "D"]] }))).toMatch(/required column "host_email"/);
  });
  it("empty guest list and too many guests", () => {
    expect(errs(ok([]))).toMatch(/guest list is empty/);
    expect(errs(ok(guestRows(1001)))).toMatch(/limit is 1000/);
  });
  it("row problems name the row and ID, all at once", () => {
    const e = errs(ok([["G1", "A", "", "No"], ["G2", "", "b@x.com", "No"], ["", "C", "c@x.com", "No"], ["G4", "D", "not-an-email", "No"], ["G5", "E", "e@x.com", "perhaps"]]));
    expect(e).toMatch(/Row 2 \(G1\): email is missing/);
    expect(e).toMatch(/Row 3 \(G2\): name is missing/);
    expect(e).toMatch(/Row 4: guest_id is missing/);
    expect(e).toMatch(/Row 5 \(G4\): email "not-an-email" is not a valid/);
    expect(e).toMatch(/Row 6 \(G5\): vip value "perhaps"/);
    expect(e).toMatch(/No emails have been sent to guests/);
  });
  it("duplicate IDs and duplicate emails", () => {
    const e = errs(ok([["G1", "A", "a@x.com", "No"], ["G1", "B", "b@x.com", "No"], ["G3", "C", "A@X.com", "No"]]));
    expect(e).toMatch(/guest_id "G1" is used twice/);
    expect(e).toMatch(/email "A@X.com" is used twice/);
  });
  it("event row problems", () => {
    const bad = (ev: unknown[]) => errs(xlsx({ Guests: [GUEST_HEAD, ["G1", "A", "a@x.com", "No"]], Event: [EVENT_HEAD, ev as string[]] }));
    expect(bad(["", "D", 60, "h@x.com", 15, 45])).toMatch(/event_id is missing/);
    expect(bad(["E", "D", 60, "", 15, 45])).toMatch(/host_email is missing/);
    expect(bad(["E", "D", 60, "nope", 15, 45])).toMatch(/host_email "nope" is not a valid/);
    expect(bad(["E", "D", "", "h@x.com", 15, 45])).toMatch(/venue_capacity is missing/);
    expect(bad(["E", "D", 10.5, "h@x.com", 15, 45])).toMatch(/whole number/);
    expect(bad(["E", "D", 0, "h@x.com", 15, 45])).toMatch(/more than 0/);
    expect(bad(["E", "D", "abc", "h@x.com", 15, 45])).toMatch(/not a number/);
    expect(bad(["E", "D", 60, "h@x.com", -1, 45])).toMatch(/reminder_gap_minutes must be more than 0/);
    expect(bad(["E", "D", 60, "h@x.com", 15, ""])).toMatch(/rsvp_window_minutes is missing/);
    expect(errs(xlsx({ Guests: [GUEST_HEAD, ["G1", "A", "a@x.com", "No"]], Event: [EVENT_HEAD] }))).toMatch(/no event details/);
    expect(errs(xlsx({ Guests: [GUEST_HEAD, ["G1", "A", "a@x.com", "No"]], Event: [EVENT_HEAD, EV, ["EV-02", "X", 5, "h@x.com", 1, 2]] }))).toMatch(/2 different event rows/);
  });
  it("reports problems from both sheets together", () => {
    const e = parseWorkbook("x.xlsx", xlsx({ Guests: [GUEST_HEAD, ["G1", "A", "", "No"]], Event: [EVENT_HEAD, ["", "D", 0, "", 15, 45]] })).errors;
    expect(e.length).toBeGreaterThanOrEqual(5);
  });
});

describe("excel: warnings", () => {
  it("gap ≥ window, window > 120, guests > capacity, host on guest list", () => {
    const d = eventFile([["G1", "A", "host@example.com", "No"], ["G2", "B", "b@x.com", "No"]], { venue_capacity: 1, reminder_gap_minutes: 200, rsvp_window_minutes: 150 });
    const r = parseWorkbook("x.xlsx", d);
    expect(r.ok).toBe(true);
    const w = r.warnings.join("\n");
    expect(w).toMatch(/no reminders will be sent/);
    expect(w).toMatch(/120 minutes/);
    expect(w).toMatch(/waitlist is likely/);
    expect(w).toMatch(/also on the guest list/);
  });
});
