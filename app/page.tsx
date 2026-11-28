import Link from "next/link";
import { UploadPanel } from "@/components/UploadPanel";

export default function Home() {
  return (
    <div className="stack">
      <section>
        <h1>Upload one guest list. Get a headcount you can trust.</h1>
        <p className="lead">
          We email every guest, read their replies in their own words, chase non-repliers (twice at most), ask one clear question when an answer is unclear, and
          send you one final headcount with a dietary summary when the RSVP window closes.
        </p>
      </section>
      <UploadPanel />
      <section className="grid grid-2">
        <div className="card">
          <h3>What the file needs</h3>
          <p className="small muted" style={{ margin: 0 }}>
            Two sheets. <b>Guests</b>: guest_id, name, email, vip. <b>Event</b>: event_id, event_name, venue_capacity, host_email, reminder_gap_minutes,
            rsvp_window_minutes. Use the <a href="/template.xlsx">template</a>.
          </p>
        </div>
        <div className="card">
          <h3>What you get</h3>
          <p className="small muted" style={{ margin: 0 }}>
            An email titled <code>[EV-01] Final headcount</code> with one line per guest, the total including plus-ones, and dietary counts. VIPs who never replied
            are flagged to you separately. See <Link href="/about">how it works</Link>.
          </p>
        </div>
      </section>
    </div>
  );
}
