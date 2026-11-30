import Link from "next/link";
import { EventsLive } from "@/components/events/EventsLive";
import { IconSheet, IconUpload } from "@/components/ui/icons";
import { NextStrip } from "@/components/ui/NextStrip";
import { finalStatusOf } from "@/lib/report";
import { partySize } from "@/lib/seats";
import { getDeps } from "@/lib/server";
import type { RunSummary } from "@/lib/store/types";

export const dynamic = "force-dynamic";
export const metadata = { title: "Events · Basil & Brass RSVP Desk" };

export interface EventCardData extends RunSummary {
  headcount: number | null;
  replied: number | null;
}

/** Read-only: lists runs and (for the most recent ones) the current headcount. No processing happens here. */
async function loadEvents(): Promise<{ runs: EventCardData[]; failed: boolean }> {
  try {
    const store = getDeps().store;
    const runs = await store.listRuns(100);
    const withCounts = await Promise.all(
      runs.map(async (r, i): Promise<EventCardData> => {
        if (i >= 24) return { ...r, headcount: null, replied: null };
        try {
          const guests = await store.getGuests(r.id);
          const attending = guests.filter((g) => (g.final_status ?? finalStatusOf(g)) === "ATTENDING");
          return { ...r, headcount: attending.reduce((s, g) => s + partySize(g), 0), replied: guests.filter((g) => g.state !== "PENDING").length };
        } catch {
          return { ...r, headcount: null, replied: null };
        }
      }),
    );
    return { runs: withCounts, failed: false };
  } catch {
    return { runs: [], failed: true };
  }
}

export default async function EventsPage() {
  const { runs, failed } = await loadEvents();
  const open = runs.filter((r) => r.status !== "final").length;
  return (
    <>
      <NextStrip live={open > 0}>
        {failed ? (
          "The event list is temporarily unavailable. Uploading still works."
        ) : runs.length === 0 ? (
          <>
            <b>No events yet.</b> Upload a guest list to create your first one.
          </>
        ) : (
          <>
            <b>
              {open} open event{open === 1 ? "" : "s"}
            </b>{" "}
            collecting replies, {runs.length - open} closed. Open events send their Final headcount automatically when the window closes.
          </>
        )}
      </NextStrip>
      <div className="shell page stack">
        <div className="spread">
          <div>
            <div className="eyebrow">All uploads</div>
            <h1 style={{ margin: 0 }}>Events</h1>
            <p className="muted" style={{ margin: "8px 0 0" }}>
              Each upload is its own event, even if the Event ID repeats. Newest first.
            </p>
          </div>
          <Link className="btn" href="/">
            <IconUpload size={18} /> Upload a guest list
          </Link>
        </div>
        {failed && <div className="notice">We couldn&apos;t load the list just now. Please refresh in a moment.</div>}
        {!failed && runs.length === 0 && (
          <div className="card empty">
            <div className="art">
              <IconSheet size={32} />
            </div>
            <h2>No events yet</h2>
            <p className="muted" style={{ maxWidth: 420 }}>
              Upload your first guest list and it will appear here with a live countdown and headcount.
            </p>
            <div className="row" style={{ justifyContent: "center" }}>
              <Link className="btn" href="/">
                <IconUpload size={18} /> Upload your first guest list
              </Link>
              <a className="btn secondary" href="/samples/demo_10_guests_capacity_8.xlsx" download>
                Get a sample file
              </a>
            </div>
          </div>
        )}
        {runs.length > 0 && <EventsLive runs={runs} />}
      </div>
    </>
  );
}
