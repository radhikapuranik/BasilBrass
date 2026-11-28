import { runNow } from "@/lib/engine";
import { getDeps } from "@/lib/server";
import { formatIST } from "@/lib/templates";
import { ReplyForm } from "@/components/ReplyForm";

export const dynamic = "force-dynamic";
export const metadata = { title: "Your RSVP · Basil & Brass" };

export default async function ReplyPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  let info: { first: string; event: string; eventId: string; closed: boolean; closes: string | null } | null = null;
  let unavailable = false;
  try {
    const deps = getDeps();
    const g = /^bb[a-z2-9]{22}$/i.test(token) ? await deps.store.findGuestByToken(token) : null;
    if (g) {
      const run = await deps.store.getRun(g.run_id);
      if (run) {
        const closed = run.status === "final" || (!!run.closes_at && runNow(run, deps.now()).getTime() >= Date.parse(run.closes_at));
        info = { first: g.name.split(/\s+/)[0], event: run.name, eventId: run.event_id, closed, closes: run.closes_at };
      }
    }
  } catch {
    unavailable = true;
  }
  return (
    <div style={{ maxWidth: 620, margin: "0 auto" }} className="stack">
      {unavailable && <div className="notice">This page is having trouble right now. Please try again in a minute, or simply reply to the invitation email.</div>}
      {!unavailable && !info && (
        <div className="card">
          <h1>Link not found</h1>
          <p>This reply link isn&apos;t valid. Please use the link in your invitation email, or just reply to that email.</p>
        </div>
      )}
      {info && (
        <div className="card stack">
          <span className="chip plain mono">{info.eventId}</span>
          <h1>Hi {info.first}, are you coming to {info.event}?</h1>
          {info.closed ? (
            <div className="alert warn">
              <b>RSVP closed.</b> The reply window for this event has ended, so we can&apos;t take new answers. Thank you!
            </div>
          ) : (
            <>
              <p className="muted" style={{ margin: 0 }}>Please answer in your own words, in one message:</p>
              <ol style={{ margin: 0 }}>
                <li>Are you coming?</li>
                <li>Are you bringing anyone? If yes, how many people?</li>
                <li>Any dietary requirements (for you and anyone you bring)?</li>
              </ol>
              <ReplyForm token={token} />
              <p className="muted small" style={{ margin: 0 }}>Please reply by {formatIST(info.closes)}.</p>
            </>
          )}
        </div>
      )}
    </div>
  );
}
