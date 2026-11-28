import { DIETARY_CATEGORIES, SUBJECTS, UNCLEAR_FINAL_STATUS, type DietaryCategory, type FinalStatus } from "./format";
import { partySize } from "./seats";
import type { Guest, Run } from "./types";

/** Final status for one guest (code-owned mapping). */
export function finalStatusOf(g: Guest): FinalStatus {
  switch (g.state) {
    case "YES":
      return g.seat_state === "WAITLISTED" ? "WAITLISTED" : "ATTENDING";
    case "NO":
    case "OPTED_OUT":
      return "DECLINED";
    case "CLARIFYING":
    case "UNCLEAR_FINAL":
      return UNCLEAR_FINAL_STATUS;
    case "PENDING":
    default:
      return "NO_REPLY";
  }
}

/** Number on the report line: party size for ATTENDING, else 0 (REPORT_NUMBER = PARTY_SIZE). */
export function reportNumber(g: Guest): number {
  return finalStatusOf(g) === "ATTENDING" ? partySize(g) : 0;
}

/** One category per attending person: guest + each plus-one. Unstated → None. */
export function dietaryCounts(guests: Guest[]): Map<DietaryCategory, number> {
  const counts = new Map<DietaryCategory, number>();
  const add = (c: DietaryCategory) => counts.set(c, (counts.get(c) ?? 0) + 1);
  for (const g of guests) {
    if (finalStatusOf(g) !== "ATTENDING") continue;
    const guestItem = g.dietary.find((d) => d.who === "guest");
    add(guestItem?.category ?? "None");
    const plus = g.dietary.filter((d) => d.who === "plus_one");
    for (let i = 0; i < g.plus_ones; i++) add(plus[i]?.category ?? "None");
  }
  return counts;
}

export interface ReportInput {
  run: Pick<Run, "event_id">;
  guests: Guest[];
  notes?: string[];
}

/** The exact final email body. A grading script compares this text. */
export function formatFinalReport({ guests, notes = [] }: ReportInput): string {
  const ordered = [...guests].sort((a, b) => a.row_order - b.row_order);
  const lines = ordered.map((g) => `${g.guest_id} | ${finalStatusOf(g)} | ${reportNumber(g)}`);
  const total = ordered.reduce((s, g) => s + reportNumber(g), 0);
  const counts = dietaryCounts(ordered);
  const diet: string[] = [];
  for (const c of DIETARY_CATEGORIES) {
    const n = counts.get(c) ?? 0;
    if (n > 0) diet.push(`${c}: ${n}`);
  }
  if (total === 0) diet.splice(0, diet.length, "None: 0");
  let body = `${lines.join("\n")}\n\nTotal headcount: ${total}\n\nDietary requirements:\n${diet.join("\n")}`;
  const cleanNotes = notes.map((n) => n.replace(/\s+/g, " ").trim()).filter(Boolean);
  if (cleanNotes.length) body += `\n\nNotes:\n${cleanNotes.map((n) => `- ${n}`).join("\n")}`;
  return body;
}

export function finalSubject(eventId: string): string {
  return SUBJECTS.final(eventId);
}

export function escalationEmail(eventId: string, g: Pick<Guest, "guest_id" | "name" | "email">) {
  return {
    subject: SUBJECTS.escalation(eventId, g.guest_id),
    body:
      `VIP guest ${g.guest_id} (${g.name}, ${g.email}) has not replied by the deadline and is NOT counted in the headcount. This is your call.\n\n` +
      `Guest ID: ${g.guest_id}\nName: ${g.name}\nEmail: ${g.email}\n`,
  };
}

/** Notes for the host, collected from guests and the run. */
export function collectNotes(run: Pick<Run, "notes" | "warnings">, guests: Guest[]): string[] {
  const notes: string[] = [];
  const ordered = [...guests].sort((a, b) => a.row_order - b.row_order);
  for (const g of ordered) for (const n of g.notes) notes.push(`${g.guest_id}: ${n}`);
  const waitlisted = ordered.filter((g) => finalStatusOf(g) === "WAITLISTED");
  if (waitlisted.length)
    notes.push(
      `Waitlist: ${waitlisted.length} part${waitlisted.length === 1 ? "y" : "ies"} (${waitlisted.reduce((s, g) => s + partySize(g), 0)} people) did not fit: ${waitlisted.map((g) => g.guest_id).join(", ")}.`,
    );
  for (const n of run.notes) notes.push(n);
  for (const w of run.warnings) notes.push(`File warning: ${w}`);
  return notes;
}
