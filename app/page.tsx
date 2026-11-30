import Link from "next/link";
import { HomeHero } from "@/components/home/HomeHero";
import { Story } from "@/components/home/Story";
import { Tour } from "@/components/home/Tour";
import { UploadPanel } from "@/components/UploadPanel";
import { RevealOnScroll } from "@/components/ui/RevealOnScroll";
import { IconArrowRight, IconBell, IconHelp, IconShield, IconStar } from "@/components/ui/icons";
import { NextStrip } from "@/components/ui/NextStrip";
import { Term } from "@/components/ui/Term";

const SAMPLE = `G001 | ATTENDING | 2
G002 | DECLINED | 0
G003 | WAITLISTED | 0
G004 | NO_REPLY | 0

Total headcount: 2

Dietary requirements:
Vegetarian: 1
None: 1`;

/* Static page: renders even if the database, email or AI is down. */
export default function Home() {
  return (
    <>
      <NextStrip>
        <b>Nothing has been sent yet.</b> Upload a guest list and every guest gets one invitation straight away.
      </NextStrip>
      <div className="shell page">
        <HomeHero />
        <Story />

        <div className="section">
          <UploadPanel />
        </div>

        <RevealOnScroll>
        <section className="section grid grid-12 plate" aria-labelledby="get-title" data-reveal>
          <div className="span-5 stack-sm">
            <div className="eyebrow">What you receive</div>
            <h2 id="get-title">One clear email with everything the kitchen needs</h2>
            <p className="muted">
              When the <Term k="window">RSVP window</Term> closes, the host gets <b>[EV-01] Final headcount</b>: one line per guest in your sheet&apos;s order, the{" "}
              <Term k="headcount">total headcount</Term> including <Term k="plusone">plus-ones</Term>, and how many people need each diet.
            </p>
            <ul className="rule-list" style={{ marginTop: 8 }}>
              <li>
                <IconStar size={18} />
                <span>
                  A <Term k="vip">VIP</Term> who never replied? You get a separate <Term k="escalation">ESCALATION</Term> email first.
                </span>
              </li>
              <li>
                <IconBell size={18} />
                <span>
                  Guests who stay silent get at most two reminders, one every <Term k="gap">reminder gap</Term>.
                </span>
              </li>
              <li>
                <IconHelp size={18} />
                <span>
                  A &quot;maybe&quot; gets exactly one <Term k="clarification">clarifying question</Term>.
                </span>
              </li>
              <li>
                <IconShield size={18} />
                <span>We only ever write to your guests and to you. Never the caterer.</span>
              </li>
            </ul>
            <div className="row" style={{ marginTop: 12 }}>
              <Link className="btn secondary sm" href="/how-it-works">
                Read all the rules <IconArrowRight size={16} />
              </Link>
            </div>
          </div>
          <div className="span-7" data-tour="receipt">
            <div className="receipt" aria-label="Example of the Final headcount email">
              <div className="receipt-top">
                <div>
                  <div className="tiny muted">Subject</div>
                  <div className="subj">[EV-01] Final headcount</div>
                </div>
                <span className="chip plain tiny">Example</span>
              </div>
              <pre>{SAMPLE}</pre>
            </div>
          </div>
        </section>
        </RevealOnScroll>
      </div>
      <Tour />
    </>
  );
}
