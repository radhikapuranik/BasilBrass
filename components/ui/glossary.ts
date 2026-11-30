/** Plain-language definitions shown in tooltips wherever a term appears. */
export const GLOSSARY = {
  rsvp: { term: "RSVP", text: "A guest's answer to the invitation: are they coming or not." },
  window: { term: "RSVP window", text: "How long guests have to answer, counted from the moment the invitations go out. When it ends, the headcount is final." },
  gap: { term: "Reminder gap", text: "How long we wait before nudging a guest who hasn't answered at all. We nudge at most twice, and only while the window is open." },
  plusone: { term: "Plus-one", text: "Someone a guest brings along (a partner, a child, a friend). Every plus-one takes a seat and is counted in the headcount." },
  vip: { term: "VIP", text: "An important guest. VIPs who say yes are seated first. If a VIP never answers, the host gets a separate ESCALATION email." },
  waitlist: { term: "Waitlist", text: "Guests who said yes but don't fit in the venue. They are told clearly, and get a seat if one frees up before the close." },
  escalation: { term: "Escalation", text: "A separate email to the host about a VIP who never replied, sent at the close, right before the final headcount." },
  clarification: { term: "Clarification", text: "One short follow-up email when a reply is unclear (for example \"maybe\"). Each guest gets at most one." },
  noreply: { term: "No reply", text: "The guest never answered before the window closed. They are not counted in the headcount." },
  headcount: { term: "Headcount", text: "Guests who said yes and got a seat, plus everyone they are bringing. It can never be more than the venue capacity." },
  capacity: { term: "Venue capacity", text: "How many seats the venue has, including seats for plus-ones." },
  partysize: { term: "Party size", text: "The guest plus anyone they bring. \"Yes with my wife\" is a party of 2." },
  optout: { term: "Opted out", text: "The guest asked not to be contacted (\"stop\", \"leave me alone\"). They are never emailed again and count as Declined." },
  outbox: { term: "Outbox", text: "Every email the system created, whether it was delivered, recorded for a test address, or held back." },
  eventid: { term: "Event ID", text: "The short code from your file (like EV-01). It starts every email subject, e.g. [EV-01] Final headcount." },
  demo: { term: "Demo controls", text: "Buttons for trying the app quickly: type a reply as if a guest sent it, move this event's clock forward, or close it now." },
} as const;

export type GlossaryKey = keyof typeof GLOSSARY;
