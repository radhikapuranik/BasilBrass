import * as XLSX from "xlsx";
import { MemoryStore } from "../lib/store/memory";
import { FakeMailer } from "../lib/mailer";
import type { Deps } from "../lib/engine";

export type Rows = (string | number | boolean | null)[][];
export const GUEST_HEAD = ["guest_id", "name", "email", "vip"];
export const EVENT_HEAD = ["event_id", "event_name", "venue_capacity", "host_email", "reminder_gap_minutes", "rsvp_window_minutes"];

export function xlsx(sheets: Record<string, Rows>, opts: { bookType?: "xlsx" | "xls" | "biff8" } = {}): Uint8Array {
  const wb = XLSX.utils.book_new();
  for (const [name, rows] of Object.entries(sheets)) XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), name);
  return new Uint8Array(XLSX.write(wb, { type: "array", bookType: opts.bookType ?? "xlsx" }));
}

export function guestRows(n: number, opts: { vip?: (i: number) => string; domain?: string } = {}): Rows {
  return Array.from({ length: n }, (_, i) => [
    `G${String(i + 1).padStart(3, "0")}`,
    `Guest ${i + 1}`,
    `guest${i + 1}@${opts.domain ?? "example.com"}`,
    opts.vip ? opts.vip(i) : "No",
  ]);
}

export function eventFile(guests: Rows, ev: Partial<Record<string, string | number>> = {}): Uint8Array {
  const e: Record<string, string | number | undefined> = { event_id: "EV-01", event_name: "Annual Client Dinner", venue_capacity: 60, host_email: "host@example.com", reminder_gap_minutes: 15, rsvp_window_minutes: 45, ...ev };
  return xlsx({ Guests: [GUEST_HEAD, ...guests], Event: [EVENT_HEAD, EVENT_HEAD.map((h) => e[h] as string | number)] });
}

export class Clock {
  t: number;
  constructor(iso = "2026-12-01T10:00:00.000Z") {
    this.t = Date.parse(iso);
  }
  now = () => new Date(this.t);
  advance(min: number) {
    this.t += min * 60_000;
  }
}

export function makeDeps(clock = new Clock(), cfg: Partial<Deps["config"]> = {}) {
  const store = new MemoryStore();
  const mailer = new FakeMailer();
  const deps: Deps = {
    store,
    mailer,
    now: clock.now,
    useAi: false,
    config: { appUrl: "https://rsvp.test", from: "B&B <onboarding@resend.dev>", deliveryMode: "safe", testInbox: "inbox@school.co", inboundAddress: "", dailyCap: 1000, ...cfg },
  };
  return { deps, store, mailer, clock };
}
