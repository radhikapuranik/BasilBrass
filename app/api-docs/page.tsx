import { CopyButton } from "@/components/event/Report";
import { NextStrip } from "@/components/ui/NextStrip";

export const metadata = { title: "API · Basil & Brass RSVP Desk" };

const BASE = "https://basilbrass.vercel.app";
type Ep = { m: "GET" | "POST" | "GET/POST"; p: string; d: string; ex?: string; ret?: string };

const GROUPS: [string, Ep[]][] = [
  [
    "Events",
    [
      {
        m: "POST",
        p: "/api/events",
        d: "Upload one Excel file (multipart field `file`, or JSON {filename, file_base64}). Validates it, creates a run and sends the invitations.",
        ret: "201 {ok, run_id, event_id, guests, warnings[], errors[], invites_sent, closes_at} · 422 {ok:false, errors[], warnings[], guest_emails_sent:0}",
        ex: `curl -F "file=@BasilBrass_Input_Template.xlsx" ${BASE}/api/events`,
      },
      { m: "GET", p: "/api/events", d: "List recent runs.", ex: `curl ${BASE}/api/events` },
      {
        m: "GET",
        p: "/api/events/{runId}",
        d: "Full status: run times, counts, and per guest: state, final status, party size, dietary needs, replies with how each was read, emails sent.",
        ex: `curl ${BASE}/api/events/RUN_ID`,
      },
      { m: "GET", p: "/api/events/by-event-id/{eventId}", d: "The latest run for an Event ID (Event IDs may be re-used).", ex: `curl ${BASE}/api/events/by-event-id/EV-01` },
    ],
  ],
  [
    "Replies, emails and the report",
    [
      {
        m: "POST",
        p: "/api/events/{runId}/replies",
        d: "Inject a guest reply. Same pipeline as a real email reply. JSON {guest_id | email | token, text, received_at?, subject?}.",
        ex: `curl -X POST ${BASE}/api/events/RUN_ID/replies \\\n  -H 'content-type: application/json' \\\n  -d '{"guest_id":"G001","text":"yes with my wife"}'`,
      },
      { m: "GET", p: "/api/events/{runId}/outbox", d: "Every email: to, intended_to, subject, body, type, status, time.", ex: `curl ${BASE}/api/events/RUN_ID/outbox` },
      {
        m: "GET",
        p: "/api/events/{runId}/report",
        d: "The exact Final headcount text and the escalations. A live preview until the run is final.",
        ret: "{final, subject, body, escalations:[{subject, body}]}",
        ex: `curl ${BASE}/api/events/RUN_ID/report`,
      },
    ],
  ],
  [
    "Demo controls",
    [
      { m: "POST", p: "/api/events/{runId}/fast-forward", d: "Move this run's clock forward. JSON {minutes}. Reminders and the close happen in order.", ex: `curl -X POST ${BASE}/api/events/RUN_ID/fast-forward \\\n  -H 'content-type: application/json' -d '{"minutes":30}'` },
      { m: "POST", p: "/api/events/{runId}/close-now", d: "Close the window now and finalize this run.", ex: `curl -X POST ${BASE}/api/events/RUN_ID/close-now` },
    ],
  ],
  [
    "System",
    [
      { m: "POST", p: "/api/inbound", d: "Kept for compatibility; replies are read from the app's Gmail inbox on every tick (no webhook)." },
      { m: "GET/POST", p: "/api/tick", d: "Process due work for all open runs. Needs Authorization: Bearer CRON_SECRET (401 otherwise)." },
      { m: "GET", p: "/api/health", d: "{ok, db, email, ai}. Never throws.", ex: `curl ${BASE}/api/health` },
      { m: "GET", p: "/template.xlsx", d: "The input template." },
    ],
  ],
];

const slug = (s: string) => s.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").toLowerCase();

export default function ApiDocs() {
  return (
    <>
      <NextStrip>JSON in, JSON out. No login. Every example below can be copied and run as is.</NextStrip>
      <div className="shell page grid grid-12">
        <aside className="span-4" aria-label="Endpoints">
          <div style={{ position: "sticky", top: 96 }} className="stack-sm">
            <div className="eyebrow">Reference</div>
            <h1 style={{ fontSize: 40 }}>API</h1>
            <p className="muted small">
              CORS is open for GET and POST. Errors are always <code>{"{ok:false, errors:[...]}"}</code> with a proper status code (400, 404, 422, 429, 500), never an HTML page.
            </p>
            <nav className="stack-sm small" style={{ gap: 4 }}>
              {GROUPS.flatMap(([, eps]) => eps).map((e) => (
                <a key={e.m + e.p} href={`#${slug(e.m + e.p)}`} className="mono tiny" style={{ textDecoration: "none" }}>
                  <span className={`method ${e.m === "GET/POST" ? "ANY" : e.m}`}>{e.m === "GET/POST" ? "ANY" : e.m}</span> {e.p}
                </a>
              ))}
            </nav>
          </div>
        </aside>
        <div className="span-8">
          {GROUPS.map(([title, eps]) => (
            <section key={title} aria-labelledby={slug(title)} style={{ marginBottom: 32 }}>
              <h2 id={slug(title)} style={{ fontSize: 22 }}>
                {title}
              </h2>
              {eps.map((e) => (
                <article className="endpoint" key={e.m + e.p} id={slug(e.m + e.p)}>
                  <div className="row">
                    <span className={`method ${e.m === "GET/POST" ? "ANY" : e.m}`}>{e.m}</span>
                    <span className="path">{e.p}</span>
                  </div>
                  <p style={{ margin: 0 }}>{e.d}</p>
                  {e.ret && (
                    <p className="small muted" style={{ margin: 0 }}>
                      Returns <code>{e.ret}</code>
                    </p>
                  )}
                  {e.ex && (
                    <div className="code-block">
                      <pre className="code">{e.ex}</pre>
                      <CopyButton text={e.ex.replace(/\\\n\s*/g, "")} className="btn xs copy" />
                    </div>
                  )}
                </article>
              ))}
            </section>
          ))}
        </div>
      </div>
    </>
  );
}
