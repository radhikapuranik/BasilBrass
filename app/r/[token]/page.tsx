import { runNow } from "@/lib/engine";
import { getDeps } from "@/lib/server";
import { ReplyForm } from "@/components/ReplyForm";
import { IconClock, IconHourglass, IconMail } from "@/components/ui/icons";
import { istDateTime, relTime } from "@/components/ui/logic";
import { NextStrip } from "@/components/ui/NextStrip";

export const dynamic = "force-dynamic";
export const metadata = { title: "Your RSVP · Basil & Brass" };

export default async function ReplyPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  let info: { first: string; event: string; eventId: string; closed: boolean; closes: string | null; nowMs: number } | null = null;
  let unavailable = false;
  try {
    const deps = getDeps();
    const g = /^bb[a-z2-9]{22}$/i.test(token) ? await deps.store.findGuestByToken(token) : null;
    if (g) {
      const run = await deps.store.getRun(g.run_id);
      if (run) {
        const now = runNow(run, deps.now()).getTime();
        const closed = run.status === "final" || (!!run.closes_at && now >= Date.parse(run.closes_at));
        info = { first: g.name.split(/\s+/)[0], event: run.name, eventId: run.event_id, closed, closes: run.closes_at, nowMs: now };
      }
    }
  } catch {
    unavailable = true;
  }
  return (
    <>
      <NextStrip>
        {info && !info.closed
          ? "Your answer goes straight to the host's headcount. It takes about 20 seconds."
          : info?.closed
            ? "Replies for this event have closed."
            : "Personal RSVP link"}
      </NextStrip>
      <div className="shell page">
        <div className="reply-shell stack">
          {unavailable && (
            <div className="notice">
              This page is having trouble right now. Please try again in a minute, or simply reply to the invitation email.
            </div>
          )}
          {!unavailable && !info && (
            <div className="card reply-card empty">
              <div className="art">
                <IconMail size={30} />
              </div>
              <h1 style={{ fontSize: 28 }}>This link doesn&apos;t work</h1>
              <p className="muted">Please use the link in your invitation email, or just reply to that email in your own words.</p>
            </div>
          )}
          {info && (
            <div className="card reply-card stack">
              <div className="row">
                <span className="chip id">{info.eventId}</span>
                {!info.closed && info.closes && (
                  <span className="chip live">
                    <IconClock size={13} /> Reply {relTime(Date.parse(info.closes) - info.nowMs).replace(/^in /, "within ")}
                  </span>
                )}
              </div>
              <h1 style={{ fontSize: "clamp(26px, 7vw, 36px)", margin: 0 }}>
                Hi {info.first}, will you join us at {info.event}?
              </h1>
              {info.closed ? (
                <div className="thanks">
                  <div className="empty" style={{ padding: 0 }}>
                    <div className="art">
                      <IconHourglass size={30} />
                    </div>
                  </div>
                  <h2 style={{ fontSize: 22, margin: 0 }}>RSVP closed</h2>
                  <p className="muted" style={{ margin: 0 }}>
                    The reply window for this event has ended, so we can&apos;t take new answers here. If something has changed, please contact the host directly.
                  </p>
                </div>
              ) : (
                <>
                  <p className="muted" style={{ margin: 0 }}>
                    Just answer in your own words, in one message. Any language is fine.
                  </p>
                  <ol className="qs">
                    <li>Are you coming?</li>
                    <li>Are you bringing anyone? If yes, how many people?</li>
                    <li>Any dietary needs, for you or anyone you bring?</li>
                  </ol>
                  <ReplyForm token={token} />
                  <p className="muted small" style={{ margin: 0 }}>
                    Please reply by <b>{istDateTime(info.closes)}</b>. You can also simply reply to the invitation email.
                  </p>
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </>
  );
}
