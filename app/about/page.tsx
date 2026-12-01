import Link from "next/link";
import { IconArrowRight, IconChat, IconCode, IconShield, IconSpark } from "@/components/ui/icons";
import { LineReveal } from "@/components/ui/LineReveal";
import { NextStrip } from "@/components/ui/NextStrip";

export const metadata = { title: "About · Basil & Brass RSVP Desk" };

const PRINCIPLES: [React.ReactNode, string, string][] = [
  [<IconShield key="s" size={22} />, "Predictable by design", "Fixed limits: one invitation, at most two reminders, one clarifying question, one Final headcount. Every email is recorded in the outbox."],
  [<IconSpark key="a" size={22} />, "AI reads, code decides", "The AI only describes what a guest wrote. Seats, totals and who gets emailed are decided by plain, tested rules."],
  [<IconChat key="c" size={22} />, "Guests write like people", "Typos, Hinglish, Devanagari, emojis and long forwarded emails are all fine. 241 sample replies are tested on every change."],
  [<IconCode key="o" size={22} />, "Open and checkable", "No login. A JSON API for everything the dashboard shows. The source code is public."],
];

export default function About() {
  return (
    <>
      <NextStrip>The RSVP Desk is built for Basil &amp; Brass Events, Pune, to take RSVP chasing off the host&apos;s plate.</NextStrip>
      <div className="shell page stack">
        <LineReveal className="stack-sm" style={{ maxWidth: 760 }}>
          <div className="eyebrow">About</div>
          <h1 data-reveal>A calm RSVP concierge for one event at a time</h1>
          <p className="lead" data-reveal>
            Hosts used to chase guests on the phone and still end up with a headcount nobody trusted. The RSVP Desk does the chasing politely, reads every answer carefully, and hands
            the host one clear number, with dietary needs, when the window closes.
          </p>
        </LineReveal>
        <div className="grid grid-2">
          {PRINCIPLES.map(([icon, t, d]) => (
            <section key={t} className="card">
              <div className="ico" style={{ width: 44, height: 44, borderRadius: 12, display: "grid", placeItems: "center", background: "var(--basil-soft)", color: "var(--basil-ink)", marginBottom: 14 }}>
                {icon}
              </div>
              <h2 style={{ fontSize: 20 }}>{t}</h2>
              <p className="muted" style={{ margin: 0 }}>
                {d}
              </p>
            </section>
          ))}
        </div>
        <section className="card">
          <h2 style={{ fontSize: 20 }}>Built with</h2>
          <p className="muted" style={{ margin: 0 }}>
            Next.js on Vercel · Neon Postgres · Gemini Flash for reading replies · Gmail (Google sign-in) for sending and reading email · SheetJS for Excel · zod, Vitest and Playwright for checks · GSAP for motion.
          </p>
        </section>
        <div className="row">
          <Link className="btn" href="/how-it-works">
            Read the rules <IconArrowRight size={16} />
          </Link>
          <a className="btn secondary" href="https://github.com/radhikapuranik/BasilBrass">
            Source on GitHub
          </a>
        </div>
      </div>
    </>
  );
}
