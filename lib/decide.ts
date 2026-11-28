/**
 * The guest state machine. CODE decides every state; the AI only supplies a reading.
 */
import { CONFIDENCE_THRESHOLD, MAX_PLUS_ONES } from "./format";
import type { DietaryItem, Guest, ParsedReply } from "./types";

export type DecisionKind =
  | "OPT_OUT" // stop all contact
  | "YES" // clear yes with a certain party size
  | "NO" // clear no
  | "CLARIFY" // send the one clarification
  | "UNCLEAR_FINAL" // still unclear after the clarification → counted as not attending
  | "DETAIL_ONLY" // no new attendance answer; only details (e.g. dietary) updated
  | "IGNORED"; // nothing changes (e.g. guest opted out earlier)

export interface Decision {
  kind: DecisionKind;
  plusOnes: number;
  /** Questions for the clarification (attendance / count / dietary). */
  ask: string[];
  notes: string[];
  summary: string;
}

const isClearYes = (p: ParsedReply) => p.attending === "YES" && p.confidence >= CONFIDENCE_THRESHOLD;
const isClearNo = (p: ParsedReply) => p.attending === "NO" && p.confidence >= CONFIDENCE_THRESHOLD;
const countCertain = (p: ParsedReply) =>
  p.plus_ones_certain && p.plus_ones !== null && p.plus_ones >= 0 && p.plus_ones <= MAX_PLUS_ONES;

/** Decide what a reply does to a guest (pure; does not mutate). */
export function decide(g: Pick<Guest, "state" | "clarification_sent_at" | "asked" | "dietary_stated" | "silenced" | "name">, p: ParsedReply): Decision {
  const d: Decision = { kind: "IGNORED", plusOnes: 0, ask: [], notes: [], summary: "" };
  const mention = p.mentions_other_invited_guest
    ? `mentioned ${p.mentions_other_invited_guest}, who is also on the guest list; not counted as a plus-one.`
    : null;
  if (mention) d.notes.push(mention);

  if (g.state === "OPTED_OUT") {
    d.summary = "Guest had opted out earlier; reply logged, nothing changed.";
    return d;
  }
  if (p.opt_out) {
    d.kind = "OPT_OUT";
    d.summary = "Opted out: will never be emailed again; counted as DECLINED.";
    return d;
  }

  const afterClarification = g.state === "CLARIFYING";
  const wasDeclined = g.state === "NO" || g.state === "UNCLEAR_FINAL";

  if (isClearNo(p)) {
    d.kind = "NO";
    d.summary = "Clear no: DECLINED, never emailed again.";
    if (/uninvited plus-one|someone else would|wife will|husband will/i.test(p.reason))
      d.notes.push("said they can't come but someone else would; an uninvited plus-one cannot attend alone.");
    return d;
  }

  if (isClearYes(p)) {
    if (countCertain(p)) {
      d.kind = "YES";
      d.plusOnes = p.plus_ones!;
      d.summary = `Clear yes: party of ${1 + d.plusOnes}.`;
      if (wasDeclined) d.notes.push("changed their answer to YES after declining; applied, but they get no more emails.");
      return d;
    }
    // Yes, but the number of people is unknown (or > 10).
    if (afterClarification || g.clarification_sent_at || g.silenced) {
      d.kind = "YES";
      d.plusOnes = 0;
      d.summary = "Coming, but the number of extra people is still unclear: counted as 1 (guest only).";
      d.notes.push(
        `said yes but the number of extra people is unclear${p.plus_ones && p.plus_ones > MAX_PLUS_ONES ? ` (${p.plus_ones} is more than the ${MAX_PLUS_ONES} allowed)` : ""}; counted the guest only (party of 1).`,
      );
      return d;
    }
    d.kind = "CLARIFY";
    d.ask = ["count", ...(hasDiet(p) || g.dietary_stated ? [] : ["dietary"])];
    d.summary = "Coming, but how many people is unclear: one clarification sent.";
    return d;
  }

  // MAYBE / UNCLEAR / low confidence.
  if (g.state === "YES" || g.state === "NO" || g.state === "UNCLEAR_FINAL") {
    d.kind = "DETAIL_ONLY";
    d.summary = hasDiet(p)
      ? "No new clear answer; dietary details updated, attendance unchanged."
      : "No new clear answer; earlier answer kept.";
    return d;
  }
  if (afterClarification) {
    // Asked only for the count and attendance was already a clear yes → seat the guest alone.
    if (!g.asked.includes("attendance") && g.asked.includes("count")) {
      d.kind = "YES";
      d.plusOnes = 0;
      d.summary = "Coming; number of extra people still unclear after the clarification: counted as 1.";
      d.notes.push("said yes but the number of extra people stayed unclear after our question; counted the guest only (party of 1).");
      return d;
    }
    d.kind = "UNCLEAR_FINAL";
    d.summary = "Still unclear after the clarification: counted as not attending (DECLINED).";
    return d;
  }
  if (g.clarification_sent_at) {
    d.kind = "UNCLEAR_FINAL";
    d.summary = "Still unclear and the one clarification was already used: counted as not attending.";
    return d;
  }
  d.kind = "CLARIFY";
  d.ask = ["attendance", "count", ...(hasDiet(p) || g.dietary_stated ? [] : ["dietary"])];
  d.summary = p.attending === "MAYBE" ? "Maybe: one clarification sent." : "Unclear: one clarification sent.";
  return d;
}

function hasDiet(p: ParsedReply) {
  return p.dietary.length > 0;
}

/** For the reply suite: what a fresh (just-invited) guest's reply leads to. */
export function decisionForFresh(p: ParsedReply): { decision: "YES" | "NO" | "OPT_OUT" | "CLARIFY"; plus_ones: number } {
  const d = decide(
    { state: "PENDING", clarification_sent_at: null, asked: [], dietary_stated: false, silenced: false, name: "Guest" },
    p,
  );
  if (d.kind === "OPT_OUT") return { decision: "OPT_OUT", plus_ones: 0 };
  if (d.kind === "NO") return { decision: "NO", plus_ones: 0 };
  if (d.kind === "YES") return { decision: "YES", plus_ones: d.plusOnes };
  return { decision: "CLARIFY", plus_ones: 0 };
}

/** Merge newly stated dietary items into the guest's (latest statement per person wins). */
export function mergeDietary(current: DietaryItem[], incoming: DietaryItem[]): DietaryItem[] {
  if (!incoming.length) return current;
  const inGuest = incoming.find((i) => i.who === "guest");
  const inPlus = incoming.filter((i) => i.who === "plus_one");
  const guest = inGuest ?? current.find((i) => i.who === "guest");
  const plus = inPlus.length ? inPlus : current.filter((i) => i.who === "plus_one");
  return [...(guest ? [guest] : []), ...plus];
}

/** Short "what we understood" line for the clarification email. */
export function understoodLine(p: ParsedReply): string {
  if (p.attending === "YES") {
    if (p.plus_ones !== null && p.plus_ones > MAX_PLUS_ONES)
      return `We understood that you're coming and mentioned ${p.plus_ones} extra people, which is more than we can note down.`;
    return `We understood that you're coming, but we're not sure how many people will be with you.`;
  }
  if (p.attending === "MAYBE") return `We understood that you might come but aren't sure yet.`;
  return `We weren't quite sure what you meant.`;
}

export const QUESTION_TEXT: Record<string, string> = {
  attendance: "Are you coming? (yes or no)",
  count: "How many people are you bringing besides yourself? (a number, or 0 if it's just you)",
  dietary: "Any dietary requirements for you or your guests?",
};
