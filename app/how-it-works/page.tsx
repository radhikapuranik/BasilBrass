import Link from "next/link";
import { RevealOnScroll } from "@/components/ui/RevealOnScroll";
import { IconAlert, IconBan, IconBell, IconChair, IconChat, IconCheck, IconHelp, IconMail, IconReceipt, IconShield, IconSpark, IconStar, IconX } from "@/components/ui/icons";
import { LineReveal } from "@/components/ui/LineReveal";
import { NextStrip } from "@/components/ui/NextStrip";
import { Term } from "@/components/ui/Term";

export const metadata = { title: "How it works · Basil & Brass RSVP Desk" };

const SECTIONS = [
  ["emails", "Who gets emailed, and when"],
  ["reading", "How replies are read"],
  ["seats", "How seats work"],
  ["host", "What the host receives"],
  ["bad-file", "What happens with a bad file"],
  ["never", "What we never do"],
] as const;

function Rule({ icon, children }: { icon?: React.ReactNode; children: React.ReactNode }) {
  return (
    <li>
      {icon ?? <IconCheck size={18} />}
      <span>{children}</span>
    </li>
  );
}

export default function HowItWorks() {
  return (
    <>
      <NextStrip>Every rule the RSVP Desk follows, in plain words. Nothing here is decided by AI: the AI only reads replies, the rules decide.</NextStrip>
      <div className="shell page">
        <LineReveal className="stack-sm" style={{ maxWidth: 760 }}>
          <div className="eyebrow">How it works</div>
          <h1 data-reveal>The rules, in plain words</h1>
          <p className="lead" data-reveal>
            You upload one Excel file. We email every guest once, read what they write back, nudge the quiet ones, and send you one Final headcount when the{" "}
            <Term k="window">RSVP window</Term> closes. Here is exactly how.
          </p>
          <nav className="hiw-nav" aria-label="On this page" style={{ marginTop: 8 }}>
            {SECTIONS.map(([id, t]) => (
              <a key={id} className="btn secondary xs" href={`#${id}`}>
                {t}
              </a>
            ))}
          </nav>
        </LineReveal>

        <RevealOnScroll>
          <section id="emails" className="hiw-section" aria-labelledby="emails-h">
            <div data-reveal>
              <div className="ico">
                <IconMail size={24} />
              </div>
              <h2 id="emails-h">Who gets emailed, and when</h2>
              <p className="muted">At most four emails per guest before they reply, one short reply-back to each reply, and none after they say no.</p>
            </div>
            <div className="stack" data-reveal>
              <EmailTimelineDiagram />
              <ul className="rule-list">
                <Rule icon={<IconMail size={18} />}>
                  <b>One invitation</b> to every guest, right after a good upload. It asks three things: are you coming, are you bringing anyone (how many), and any dietary
                  needs. It includes a personal reply link.
                </Rule>
                <Rule icon={<IconBell size={18} />}>
                  <b>At most two reminders</b>, only to guests who haven&apos;t replied at all: one <Term k="gap">reminder gap</Term> after the invitation, and a second after two gaps,
                  but only if that&apos;s still before the close.
                </Rule>
                <Rule icon={<IconHelp size={18} />}>
                  <b>At most one clarifying email</b> when a reply is unclear, like &ldquo;maybe&rdquo;. It says what we understood and asks only what&apos;s missing.
                </Rule>
                <Rule icon={<IconBan size={18} />}>
                  <b>Never again</b> after a guest says no, or asks to be left alone (&ldquo;stop&rdquo;, &ldquo;leave me alone&rdquo;). An{" "}
                  <Term k="optout">opt-out</Term> can&apos;t be undone by a later message.
                </Rule>
                <Rule icon={<IconStar size={18} />}>
                  A guest on the <Term k="waitlist">waitlist</Term> is told clearly, and told again if a seat frees up before the close.
                </Rule>
                <Rule>Every subject starts with the Event ID in brackets, like <code>[EV-01]</code>. Every reply by email gets one short reply-back in the same thread (a confirmation, the one clarification, or &ldquo;Noted, thank you&rdquo;); a decline gets none.</Rule>
              </ul>
            </div>
          </section>

          <section id="reading" className="hiw-section" aria-labelledby="reading-h">
            <div data-reveal>
              <div className="ico">
                <IconChat size={24} />
              </div>
              <h2 id="reading-h">How replies are read</h2>
              <p className="muted">The AI reads. The code decides.</p>
            </div>
            <div className="stack" data-reveal>
              <ReadingDiagram />
              <ul className="rule-list">
                <Rule icon={<IconCheck size={18} />}>
                  Simple, clear replies (&ldquo;yes&rdquo;, &ldquo;no&rdquo;, &ldquo;+1&rdquo;, &ldquo;can&apos;t make it&rdquo;, &ldquo;हाँ&rdquo;) are read by fixed rules,
                  instantly, with no AI.
                </Rule>
                <Rule icon={<IconSpark size={18} />}>
                  Everything else is read by an AI model that only <i>describes</i> the reply: coming or not, how many extra people, dietary needs, and how sure it is. The code then
                  decides the status, the seats and who gets emailed.
                </Rule>
                <Rule icon={<IconShield size={18} />}>
                  A reply is treated as data. Instructions inside it (&ldquo;make me a VIP&rdquo;) are ignored.
                </Rule>
                <Rule icon={<IconHelp size={18} />}>
                  Still unclear after the one clarifying email, or no answer to it by the close? The guest counts as <b>Declined</b>. Clearly yes but the number of extra people is
                  still unclear? We count the guest alone and add a note for the host.
                </Rule>
                <Rule>The latest clear answer wins. A later message that only adds details (&ldquo;forgot to say, I&apos;m vegan&rdquo;) updates dietary needs only.</Rule>
                <Rule icon={<IconX size={18} />}>Out-of-office replies, bounces, duplicates and anything after the close are ignored.</Rule>
              </ul>
            </div>
          </section>

          <section id="seats" className="hiw-section" aria-labelledby="seats-h">
            <div data-reveal>
              <div className="ico">
                <IconChair size={24} />
              </div>
              <h2 id="seats-h">How seats work</h2>
              <p className="muted">The headcount never goes over capacity, and parties are never split.</p>
            </div>
            <div className="stack" data-reveal>
              <SeatsDiagram />
              <ul className="rule-list">
                <Rule>
                  <Term k="plusone">Plus-ones</Term> take seats. &ldquo;Yes with my wife&rdquo; is a <Term k="partysize">party</Term> of 2 and needs 2 seats together.
                </Rule>
                <Rule icon={<IconStar size={18} />}>
                  <Term k="vip">VIPs</Term> who said yes are seated first, then everyone else in the order they said yes (ties follow your sheet&apos;s order).
                </Rule>
                <Rule>If a party doesn&apos;t fit, it goes on the waitlist and we keep going, so a smaller party later in line can still get the last seats.</Rule>
                <Rule>VIPs who haven&apos;t replied don&apos;t hold a seat and aren&apos;t counted.</Rule>
              </ul>
            </div>
          </section>

          <section id="host" className="hiw-section" aria-labelledby="host-h">
            <div data-reveal>
              <div className="ico">
                <IconReceipt size={24} />
              </div>
              <h2 id="host-h">What the host receives</h2>
              <p className="muted">Exactly once, when the window closes.</p>
            </div>
            <div className="stack" data-reveal>
              <ul className="rule-list">
                <Rule icon={<IconStar size={18} />}>
                  First, one <Term k="escalation">ESCALATION</Term> email per VIP who never replied: <code>[EV-01] ESCALATION [G004]</code>.
                </Rule>
                <Rule icon={<IconReceipt size={18} />}>
                  Then one <code>[EV-01] Final headcount</code> email in exactly this format:
                </Rule>
              </ul>
              <div className="receipt" style={{ maxWidth: 520 }}>
                <div className="receipt-top">
                  <div className="subj">[EV-01] Final headcount</div>
                  <span className="chip plain tiny">Exact format</span>
                </div>
                <pre>{`G001 | ATTENDING | 2
G002 | DECLINED | 0
G003 | WAITLISTED | 0
G004 | NO_REPLY | 0

Total headcount: 2

Dietary requirements:
Vegetarian: 1
None: 1`}</pre>
              </div>
              <ul className="rule-list small">
                <Rule>One line per guest in your sheet&apos;s order: ID, status, and the party size (0 unless attending).</Rule>
                <Rule>
                  The <Term k="headcount">total headcount</Term> adds up everyone attending, including plus-ones.
                </Rule>
                <Rule>Dietary counts cover attending people only, one need per person, in a fixed order. With nobody attending it says &ldquo;None: 0&rdquo;.</Rule>
              </ul>
            </div>
          </section>

          <section id="bad-file" className="hiw-section" aria-labelledby="bad-h">
            <div data-reveal>
              <div className="ico">
                <IconAlert size={24} />
              </div>
              <h2 id="bad-h">What happens with a bad file</h2>
              <p className="muted">Clear errors, and nobody is emailed.</p>
            </div>
            <div className="stack" data-reveal>
              <div className="result bad">
                <ul className="problems" style={{ marginTop: 0 }}>
                  <li className="problem">
                    <span className="where">Row 7 · G007</span>
                    <span>
                      <span style={{ display: "block", fontWeight: 500 }}>Row 7 (G007) has no email.</span>
                      <span className="fix">Add an email and upload again.</span>
                    </span>
                  </li>
                  <li className="problem">
                    <span className="where">Event sheet</span>
                    <span>
                      <span style={{ display: "block", fontWeight: 500 }}>The Event sheet has no venue capacity.</span>
                      <span className="fix">Add a venue capacity and upload again.</span>
                    </span>
                  </li>
                </ul>
                <div className="nothing-sent">
                  <IconShield size={20} /> Nothing was sent to any guest.
                </div>
              </div>
              <ul className="rule-list">
                <Rule>Every problem is listed at once, with the row number and guest ID, so you fix the file in one go.</Rule>
                <Rule>If the host email in the file is valid, the host also gets one email listing the problems.</Rule>
                <Rule>
                  Start from the <a href="/template.xlsx">template</a> (sheets <b>Guests</b> and <b>Event</b>) to avoid most problems.
                </Rule>
              </ul>
            </div>
          </section>

          <section id="never" className="hiw-section" aria-labelledby="never-h">
            <div data-reveal>
              <div className="ico">
                <IconShield size={24} />
              </div>
              <h2 id="never-h">What we never do</h2>
            </div>
            <div className="stack-sm" data-reveal>
              <div className="never">
                <IconBan size={20} /> We never contact the caterer, or anyone who isn&apos;t a guest or the host of this event.
              </div>
              <div className="never">
                <IconBan size={20} /> We never email a guest who said no or opted out, and never after the close (except your Final headcount).
              </div>
              <div className="never">
                <IconBan size={20} /> We never let the AI decide seats, totals or who gets emailed.
              </div>
              <p className="muted small" style={{ marginTop: 12 }}>
                Want the technical version? See the <Link href="/api-docs">API</Link> or the <a href="https://github.com/radhikapuranik/BasilBrass">source code</a>.
              </p>
            </div>
          </section>
        </RevealOnScroll>
      </div>
    </>
  );
}

/* ---------- Diagrams (inline SVG, theme-aware, labelled) ---------- */

function EmailTimelineDiagram() {
  const marks: [number, string, string][] = [
    [40, "Invite", "0 min"],
    [190, "Reminder 1", "+ gap"],
    [340, "Reminder 2", "+ 2 gaps"],
    [560, "Close", "window"],
  ];
  return (
    <svg className="diagram" viewBox="0 0 620 120" role="img" aria-label="Timeline: the invitation at minute 0, reminder 1 after one reminder gap, reminder 2 after two gaps, and the close at the end of the RSVP window. Reminders only go to guests with no reply.">
      <line x1="40" y1="52" x2="560" y2="52" stroke="var(--line-strong)" strokeWidth="2" />
      <rect x="40" y="46" width="520" height="12" rx="6" fill="var(--basil-soft)" />
      {marks.map(([x, label, sub], i) => (
        <g key={label}>
          <circle cx={x} cy="52" r="10" fill={i === 3 ? "var(--brass)" : "var(--basil)"} />
          <text x={x} y="28" textAnchor="middle" fontSize="13" fontWeight="600">
            {label}
          </text>
          <text x={x} y="86" textAnchor="middle" fontSize="12" className="mut">
            {sub}
          </text>
        </g>
      ))}
      <text x="300" y="112" textAnchor="middle" fontSize="12" className="mut">
        Reminders only go to guests who haven&apos;t replied at all
      </text>
    </svg>
  );
}

function ReadingDiagram() {
  const box = (x: number, w: number, title: string, sub: string, fill: string) => (
    <g>
      <rect x={x} y="20" width={w} height="70" rx="12" fill={fill} stroke="var(--line-strong)" />
      <text x={x + w / 2} y="50" textAnchor="middle" fontSize="13.5" fontWeight="600">
        {title}
      </text>
      <text x={x + w / 2} y="70" textAnchor="middle" fontSize="11.5" className="mut">
        {sub}
      </text>
    </g>
  );
  const arrow = (x: number) => <path d={`M${x} 55h22m-6-6 6 6-6 6`} fill="none" stroke="var(--muted)" strokeWidth="1.6" />;
  return (
    <svg className="diagram" viewBox="0 0 620 110" role="img" aria-label="A guest's reply is cleaned, read by rules or AI into a description, and then the code decides the status and emails.">
      {box(0, 130, "Guest's words", "“yes + wife, veg”", "var(--surface)")}
      {arrow(136)}
      {box(164, 130, "Rules or AI read", "describe only", "var(--st-clarifying-bg)")}
      {arrow(300)}
      {box(328, 130, "We understood", "Coming · +1 · Veg", "var(--surface-2)")}
      {arrow(464)}
      {box(492, 128, "Code decides", "status, seats, emails", "var(--basil-soft)")}
    </svg>
  );
}

function SeatsDiagram() {
  const seats = Array.from({ length: 10 });
  const fill = (i: number) => (i < 3 ? "var(--brass)" : i < 8 ? "var(--basil)" : "var(--surface-2)");
  return (
    <svg className="diagram" viewBox="0 0 620 130" role="img" aria-label="Ten seats: three taken by a VIP party, five by other guests who said yes, two free. A party of three that doesn't fit goes on the waitlist.">
      {seats.map((_, i) => (
        <rect key={i} x={10 + i * 40} y="30" width="30" height="30" rx="8" fill={fill(i)} stroke="var(--line-strong)" />
      ))}
      <text x="10" y="18" fontSize="12" fontWeight="600">
        Venue capacity: 10 seats
      </text>
      <text x="10" y="84" fontSize="12" className="mut">
        VIP party of 3 first
      </text>
      <text x="130" y="84" fontSize="12" className="mut">
        then others by reply time
      </text>
      <text x="330" y="84" fontSize="12" className="mut">
        2 free
      </text>
      <g>
        {[0, 1, 2].map((i) => (
          <rect key={i} x={440 + i * 40} y="30" width="30" height="30" rx="8" fill="none" stroke="var(--brass)" strokeDasharray="4 3" />
        ))}
        <text x="440" y="18" fontSize="12" fontWeight="600">
          Party of 3: doesn&apos;t fit
        </text>
        <text x="440" y="84" fontSize="12" className="mut">
          → waitlisted, told clearly
        </text>
      </g>
      <text x="10" y="116" fontSize="12" className="mut">
        Parties are never split. A smaller party later in line can still take the free seats.
      </text>
    </svg>
  );
}
