import Link from "next/link";
import { getDeps } from "@/lib/server";
import type { RunSummary } from "@/lib/store/types";

export const dynamic = "force-dynamic";

const ist = (iso: string | null) => (iso ? new Date(iso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" }) + " IST" : "—");

export default async function EventsPage() {
  let runs: RunSummary[] = [];
  let failed = false;
  try {
    runs = await getDeps().store.listRuns(100);
  } catch {
    failed = true;
  }
  return (
    <div className="stack">
      <div className="spread">
        <h1>Events</h1>
        <Link className="btn" href="/">
          + Upload a guest list
        </Link>
      </div>
      {failed && <div className="notice">The event list is temporarily unavailable. Please refresh in a moment.</div>}
      {!failed && runs.length === 0 && (
        <div className="card">
          <p style={{ margin: 0 }}>No events yet. Upload a guest list to start.</p>
        </div>
      )}
      {runs.length > 0 && (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Event</th>
                <th>Status</th>
                <th>Guests</th>
                <th className="hide-sm">Uploaded</th>
                <th>RSVP closes</th>
              </tr>
            </thead>
            <tbody>
              {runs.map((r) => (
                <tr key={r.id}>
                  <td>
                    <Link href={`/events/${r.id}`}>
                      <b>{r.event_id}</b> · {r.name}
                    </Link>
                  </td>
                  <td>{r.status === "final" ? <span className="chip ATTENDING">✓ Final</span> : <span className="chip CLARIFYING">● Open</span>}</td>
                  <td>
                    {r.guests} <span className="muted small">/ {r.capacity} seats</span>
                  </td>
                  <td className="hide-sm small">{ist(r.uploaded_at)}</td>
                  <td className="small">{ist(r.closes_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
