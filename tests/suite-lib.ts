import cases from "./replies.cases.json";
import { decisionForFresh } from "../lib/decide";
import type { ParsedReply } from "../lib/types";

export interface Case {
  id: number;
  text: string;
  expect: { decision: string; plus_ones?: number; dietary?: { who: string; category: string }[] };
  context?: { other_guests?: string[] };
}
export const CASES = cases as Case[];

export function check(c: Case, p: ParsedReply): string | null {
  const d = decisionForFresh(p);
  if (d.decision !== c.expect.decision) return `decision ${d.decision} != ${c.expect.decision}`;
  if (c.expect.decision === "YES" && d.plus_ones !== c.expect.plus_ones) return `plus_ones ${d.plus_ones} != ${c.expect.plus_ones}`;
  for (const want of c.expect.dietary ?? []) {
    if (!p.dietary.some((x) => x.who === want.who && x.category === want.category))
      return `dietary missing ${want.who}:${want.category} (got ${p.dietary.map((x) => x.who + ":" + x.category).join(",")})`;
  }
  return null;
}
