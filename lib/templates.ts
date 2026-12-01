import { SUBJECTS } from "./format";
import type { Guest, Run } from "./types";

export interface Composed {
  subject: string;
  body: string;
}

type RunLike = Pick<Run, "event_id" | "name" | "closes_at">;

function firstName(name: string) {
  return name.trim().split(/\s+/)[0] || "there";
}

export function formatIST(iso: string | null): string {
  if (!iso) return "soon";
  const d = new Date(iso);
  return (
    d.toLocaleString("en-IN", {
      timeZone: "Asia/Kolkata",
      day: "numeric",
      month: "short",
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    }) + " IST"
  );
}

function footer(run: RunLike, g: Guest, appUrl: string) {
  return [
    ``,
    `How to reply: just reply to this email in your own words, or use your personal link:`,
    `${appUrl.replace(/\/$/, "")}/r/${g.token}`,
    ``,
    `Please reply by ${formatIST(run.closes_at)}.`,
    ``,
    `Warm regards,`,
    `Basil & Brass Events, Pune`,
    ``,
    `Ref: ${g.token}`,
  ].join("\n");
}

export function inviteEmail(run: RunLike, g: Guest, appUrl: string): Composed {
  return {
    subject: SUBJECTS.invite(run.event_id, run.name),
    body: [
      `Hi ${firstName(g.name)},`,
      ``,
      `You're warmly invited to ${run.name}. We'd love to have you there.`,
      ``,
      `Could you reply with three quick answers?`,
      `1. Are you coming?`,
      `2. Are you bringing anyone? If yes, how many people?`,
      `3. Any dietary requirements (for you and anyone you bring)?`,
      ``,
      `For example: "Yes, coming with my wife. I'm vegetarian."`,
      footer(run, g, appUrl),
    ].join("\n"),
  };
}

export function reminderEmail(run: RunLike, g: Guest, appUrl: string, n: number): Composed {
  return {
    subject: SUBJECTS.reminder(run.event_id, run.name),
    body: [
      `Hi ${firstName(g.name)},`,
      ``,
      n === 1
        ? `Just a gentle reminder: we haven't heard from you yet about ${run.name}.`
        : `A last reminder: we still haven't heard from you about ${run.name}, and the RSVP closes soon.`,
      ``,
      `Are you coming? Are you bringing anyone (how many)? Any dietary requirements?`,
      footer(run, g, appUrl),
    ].join("\n"),
  };
}

export function clarificationEmail(run: RunLike, g: Guest, appUrl: string, understood: string, questions: string[]): Composed {
  return {
    subject: SUBJECTS.clarification(run.event_id, run.name),
    body: [
      `Hi ${firstName(g.name)},`,
      ``,
      `Thanks for your reply about ${run.name}. ${understood}`,
      ``,
      `To get the numbers right, could you tell us:`,
      ...questions.map((q, i) => `${i + 1}. ${q}`),
      ``,
      `A short answer like "Yes, just me" or "Yes, with 1 guest" or "No, sorry" is perfect.`,
      `Note: this is the only time we'll ask. If it's still unclear, we'll count you as not attending.`,
      footer(run, g, appUrl),
    ].join("\n"),
  };
}

export function waitlistEmail(run: RunLike, g: Guest, appUrl: string, size: number): Composed {
  return {
    subject: SUBJECTS.waitlist(run.event_id, run.name),
    body: [
      `Hi ${firstName(g.name)},`,
      ``,
      `Thank you for saying yes to ${run.name}. Unfortunately the venue is full, so you${size > 1 ? ` (party of ${size})` : ""} are on the WAITLIST and do NOT have a confirmed seat right now.`,
      ``,
      `If a seat frees up before the RSVP closes, we will email you straight away to confirm it.`,
      footer(run, g, appUrl),
    ].join("\n"),
  };
}

export function seatConfirmedEmail(run: RunLike, g: Guest, appUrl: string, size: number): Composed {
  return {
    subject: SUBJECTS.seatConfirmed(run.event_id),
    body: [
      `Hi ${firstName(g.name)},`,
      ``,
      `Good news: a seat has opened up and your place at ${run.name} is now CONFIRMED${size > 1 ? ` for your party of ${size}` : ""}.`,
      ``,
      `We look forward to seeing you.`,
      footer(run, g, appUrl),
    ].join("\n"),
  };
}

export function hostProblemsEmail(eventId: string, filename: string, errors: string[], warnings: string[]): Composed {
  return {
    subject: SUBJECTS.hostProblems(eventId),
    body: [
      `Hello,`,
      ``,
      `We could not use the guest list you uploaded ("${filename}"). Please fix these problems and upload it again:`,
      ``,
      ...errors.filter((e) => !/No emails have been sent/.test(e)).map((e) => `- ${e}`),
      ...(warnings.length ? [``, `Also note:`, ...warnings.map((w) => `- ${w}`)] : []),
      ``,
      `No guest has been contacted. No emails have been sent to guests.`,
      ``,
      `Basil & Brass RSVP Desk`,
    ].join("\n"),
  };
}


/** Reply-backs ("revert back") sent in the guest's own thread after code has decided what their reply means. */
export function replyBackConfirmed(run: RunLike, g: Guest, size: number): Composed {
  const diet = g.dietary.length ? g.dietary.map((d) => (d.note || d.category) + (d.who === "plus_one" ? " (guest)" : "")).join(", ") : "none noted";
  return {
    subject: SUBJECTS.replyBack(run.event_id, run.name),
    body: [`Thank you, ${firstName(g.name)}. You're confirmed for ${run.name} with ${size} guest${size === 1 ? "" : "s"}. Dietary: ${diet}.`, ``, `If anything changes, just reply to this email.`, ``, `Basil & Brass`].join("\n"),
  };
}
export function replyBackNoted(run: RunLike, g: Guest): Composed {
  return { subject: SUBJECTS.replyBack(run.event_id, run.name), body: [`Noted, thank you, ${firstName(g.name)}.`, ``, `Basil & Brass`].join("\n") };
}
export function replyBackDeclined(run: RunLike, g: Guest): Composed {
  return { subject: SUBJECTS.replyBack(run.event_id, run.name), body: [`Thank you for letting us know, ${firstName(g.name)}. We'll miss you at ${run.name}.`, ``, `Basil & Brass`].join("\n") };
}
