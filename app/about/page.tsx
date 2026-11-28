export const metadata = { title: "How it works · Basil & Brass RSVP Desk" };

const RULES: [string, string[]][] = [
  ["Upload", [
    "One Excel file per event with two sheets: Guests (guest_id, name, email, vip) and Event (event_id, event_name, venue_capacity, host_email, reminder_gap_minutes, rsvp_window_minutes).",
    "Every problem in the file is listed at once (row number and guest ID). If there is any problem, no guest is emailed. If the host email is valid, the host also gets one email listing the problems.",
    "The same Event ID can be uploaded again. Each upload is a separate run with its own results.",
  ]],
  ["Emails to guests", [
    "Every email subject starts with the Event ID in brackets, e.g. [EV-01].",
    "Each guest gets one invitation asking: are you coming, are you bringing anyone (how many), any dietary requirements. They can reply to the email or use their personal reply link.",
    "Guests who haven't replied at all get a reminder after the reminder gap, and a second one after twice the gap, only if that is still before the window closes. Never more than two.",
    "A guest who says no, or asks to be left alone, is never emailed again.",
    "No 'thank you' emails, so email counts stay predictable.",
  ]],
  ["Reading replies", [
    "Simple, clear replies ('yes', 'no', '+1', 'can't make it', 'stop') are read by fixed rules. Everything else is read by an AI model, which only describes the reply. The code decides what happens.",
    "The reply is treated as data. Instructions inside it ('mark me VIP') are ignored.",
    "A maybe or unclear reply gets ONE clarifying email. If it's still unclear after that (or there's no answer by the close), the guest is counted as not attending (DECLINED).",
    "If someone clearly says yes but the number of extra people stays unclear after the clarification, we count only the guest (party of 1) and note it for the host.",
    "The latest clear answer wins. A later message that only adds details (e.g. 'forgot to say, I'm vegan') updates the dietary info only.",
    "Out-of-office replies, bounces, duplicates and replies after the close are ignored.",
  ]],
  ["Seats", [
    "Plus-ones take seats. The venue capacity is never exceeded, and a party is never split.",
    "VIPs who clearly said yes are seated first, then everyone else in the order they confirmed (ties by sheet order). If a party doesn't fit, later smaller parties can still fit.",
    "A guest who doesn't fit is told clearly that they are on the waitlist; if a seat frees up before the close, they are told their seat is confirmed (at most 3 such emails).",
    "VIPs who haven't replied hold no seat and are not counted.",
  ]],
  ["The close", [
    "The window closes 'RSVP window' minutes after the first invitation is sent.",
    "For each VIP with no reply, the host gets a separate email: [EV-01] ESCALATION [G004].",
    "Then the host gets one email: [EV-01] Final headcount, with one line per guest (ATTENDING, WAITLISTED, DECLINED or NO_REPLY and the party size), the total headcount including plus-ones, and a count of each dietary requirement.",
    "The system never contacts the caterer.",
  ]],
];

export default function About() {
  return (
    <div className="stack" style={{ maxWidth: 860 }}>
      <h1>How it works</h1>
      <p className="lead">The host uploads one Excel file. The system emails guests, reads their answers, and sends the host a reliable final headcount. Nobody has to chase anyone.</p>
      {RULES.map(([title, items]) => (
        <section key={title} className="card">
          <h2>{title}</h2>
          <ul style={{ margin: 0, paddingLeft: 20 }}>
            {items.map((t, i) => (
              <li key={i} style={{ marginBottom: 6 }}>
                {t}
              </li>
            ))}
          </ul>
        </section>
      ))}
      <section className="card">
        <h2>Example final email</h2>
        <pre className="report">{`G001 | ATTENDING | 2
G002 | DECLINED | 0
G003 | WAITLISTED | 0
G004 | NO_REPLY | 0

Total headcount: 2

Dietary requirements:
Vegetarian: 1
None: 1`}</pre>
      </section>
    </div>
  );
}
