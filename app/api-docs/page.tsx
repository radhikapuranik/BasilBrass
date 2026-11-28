export const metadata = { title: "API · Basil & Brass RSVP Desk" };

const BASE = "https://<your-app>";
const ENDPOINTS: [string, string, string, string?][] = [
  ["POST", "/api/events", "Upload one Excel file. Multipart field `file`, or JSON {filename, file_base64}. Validates, creates a run, sends invites. 201 {ok, run_id, event_id, guests, warnings[], errors[], invites_sent, closes_at}; 422 {ok:false, errors[], warnings[], guest_emails_sent:0}.", `curl -F "file=@BasilBrass_Input_Template.xlsx" ${BASE}/api/events`],
  ["GET", "/api/events", "List recent runs."],
  ["GET", "/api/events/{runId}", "Full status: run times, counts, and per guest: state, final status, party size, dietary, replies with the parsed reading, emails sent."],
  ["GET", "/api/events/by-event-id/{eventId}", "The latest run for an Event ID (Event IDs may be re-used)."],
  ["POST", "/api/events/{runId}/replies", "Inject a guest reply (same pipeline as email). JSON {guest_id | email | token, text, received_at?, subject?}.", `curl -X POST ${BASE}/api/events/RUN_ID/replies -H 'content-type: application/json' -d '{"guest_id":"G001","text":"yes with my wife"}'`],
  ["GET", "/api/events/{runId}/outbox", "Every email (to, intended_to, subject, body, type, status, time)."],
  ["GET", "/api/events/{runId}/report", "{final, subject, body, escalations:[{subject, body}]}: the exact text (a preview until final)."],
  ["POST", "/api/events/{runId}/close-now", "Demo: close the window now and finalize this run.", `curl -X POST ${BASE}/api/events/RUN_ID/close-now`],
  ["POST", "/api/events/{runId}/fast-forward", "Demo: move this run's clock forward. JSON {minutes}.", `curl -X POST ${BASE}/api/events/RUN_ID/fast-forward -H 'content-type: application/json' -d '{"minutes":30}'`],
  ["POST", "/api/inbound", "Resend `email.received` webhook (signature verified)."],
  ["GET/POST", "/api/tick", "Process due work for all open runs. Needs Authorization: Bearer CRON_SECRET (401 otherwise)."],
  ["GET", "/api/health", "{ok, db, email, ai}. Never throws."],
  ["GET", "/template.xlsx", "The input template."],
];

export default function ApiDocs() {
  return (
    <div className="stack" style={{ maxWidth: 940 }}>
      <h1>API</h1>
      <p className="lead">JSON in, JSON out. No login. CORS is open for GET and POST. Errors are always {"{ok:false, errors:[...]}"} with a proper status code (400, 404, 422, 429, 500).</p>
      {ENDPOINTS.map(([m, p, d, ex]) => (
        <section className="card" key={m + p}>
          <div className="row">
            <span className="chip plain mono">{m}</span>
            <code style={{ fontWeight: 700 }}>{p}</code>
          </div>
          <p style={{ margin: "8px 0 0" }}>{d}</p>
          {ex && (
            <pre className="report small" style={{ marginTop: 10 }}>
              {ex}
            </pre>
          )}
        </section>
      ))}
    </div>
  );
}
