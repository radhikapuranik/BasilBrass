"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Activity } from "./event/Activity";
import { DemoPanel } from "./event/DemoPanel";
import { GuestTable, displayStatus } from "./event/GuestTable";
import { Outbox } from "./event/Outbox";
import { CapacityRing, Count, Countdown, Journey, StatusDonut } from "./event/parts";
import { Report } from "./event/Report";
import { StatusChip } from "./StatusChip";
import { IconAlert, IconArrowRight, IconCheck, IconClock, IconMail, IconUsers } from "./ui/icons";
import { istTime, journey, relTime } from "./ui/logic";
import { revealChildren, useMotion } from "./ui/motion";
import { NextStrip } from "./ui/NextStrip";
import { Term } from "./ui/Term";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any;

const TABS = [
  ["guests", "Guests"],
  ["activity", "Activity"],
  ["outbox", "Outbox"],
  ["report", "Final report"],
  ["demo", "Demo"],
] as const;
type Tab = (typeof TABS)[number][0];

export function EventDashboard({ runId }: { runId: string }) {
  const [view, setView] = useState<Any>(null);
  const [outbox, setOutbox] = useState<Any[]>([]);
  const [report, setReport] = useState<Any>(null);
  const [error, setError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [tab, setTab] = useState<Tab>("guests");
  const [offset, setOffset] = useState(0);
  const [tickNow, setTickNow] = useState(() => Date.now());

  const load = useCallback(async () => {
    try {
      const v = await fetch(`/api/events/${runId}`, { cache: "no-store" });
      if (v.status === 404) {
        setNotFound(true);
        return;
      }
      const vj = await v.json();
      if (!vj.ok) throw new Error(vj.errors?.[0] ?? "Could not load");
      setView(vj);
      setOffset(Date.parse(vj.run.now) - Date.now());
      const [o, r] = await Promise.all([fetch(`/api/events/${runId}/outbox`, { cache: "no-store" }).then((x) => x.json()), fetch(`/api/events/${runId}/report`, { cache: "no-store" }).then((x) => x.json())]);
      if (o.ok) setOutbox(o.emails);
      if (r.ok) setReport(r);
      setError(null);
    } catch {
      setError("Couldn't refresh just now. Retrying automatically.");
    }
  }, [runId]);

  useEffect(() => {
    void load();
    const poll = setInterval(load, 20_000);
    const t = setInterval(() => setTickNow(Date.now()), 1000);
    return () => {
      clearInterval(poll);
      clearInterval(t);
    };
  }, [load]);

  const nowMs = tickNow + offset;
  const closesMs = view?.run?.closes_at ? Date.parse(view.run.closes_at) : null;
  const closesIn = closesMs == null ? 0 : closesMs - nowMs;
  useEffect(() => {
    if (view && view.run.status === "open" && closesIn <= 0 && closesIn > -5000) void load();
  }, [closesIn <= 0, view?.run?.status]); // eslint-disable-line react-hooks/exhaustive-deps

  // Restore the last tab for this event (per-viewer convenience only).
  useEffect(() => {
    try {
      const t = sessionStorage.getItem(`bb-tab-${runId}`) as Tab | null;
      if (t && TABS.some(([k]) => k === t)) setTab(t);
    } catch {}
  }, [runId]);
  const pick = (t: Tab) => {
    setTab(t);
    try {
      sessionStorage.setItem(`bb-tab-${runId}`, t);
    } catch {}
  };

  const steps = useMemo(() => (view ? journey(view.run, outbox, nowMs) : []), [view, outbox, Math.floor(nowMs / 15000)]); // eslint-disable-line react-hooks/exhaustive-deps

  if (notFound)
    return (
      <>
        <NextStrip>This link doesn&apos;t match any event.</NextStrip>
        <div className="shell page">
          <div className="card empty">
            <div className="art">
              <IconAlert size={30} />
            </div>
            <h1 style={{ fontSize: 30 }}>Event not found</h1>
            <p className="muted">We couldn&apos;t find this event. The link may be mistyped or incomplete.</p>
            <Link className="btn" href="/events">
              See all events
            </Link>
          </div>
        </div>
      </>
    );

  if (!view)
    return (
      <>
        <NextStrip>Loading this event…</NextStrip>
        <div className="shell page stack" aria-busy="true">
          <div className="skeleton" style={{ width: "45%", height: 40 }} />
          <div className="skeleton" style={{ height: 110 }} />
          <div className="skeleton" style={{ height: 180 }} />
          <div className="skeleton" style={{ height: 320 }} />
          {error && <div className="notice">{error}</div>}
        </div>
      </>
    );

  const { run, counts, guests } = view;
  const final = run.status === "final";
  const vipSeats = guests.filter((g: Any) => g.is_vip && g.final_status === "ATTENDING").reduce((s: number, g: Any) => s + g.party_size, 0);
  const shownCounts = { ...counts, CLARIFYING: counts.awaiting_clarification };
  const nextRem = steps.find((s) => s.key.startsWith("rem") && (s.state === "active" || s.state === "upcoming"));

  return (
    <>
      <NextStrip live={!final}>
        {final ? (
          <>
            <b>Closed.</b> The Final headcount ({counts.headcount} of {run.capacity} seats) was sent to {run.host_email} at {istTime(run.finalized_at)}. Nothing else will be sent.
          </>
        ) : (
          <>
            <b>
              Invites sent to {guests.length} guest{guests.length === 1 ? "" : "s"}.
            </b>{" "}
            {nextRem?.at ? `Next reminder ${relTime(Date.parse(nextRem.at) - nowMs)} (${istTime(nextRem.at)}), only to guests with no reply. ` : "No more reminders before the close. "}
            Window closes at {istTime(run.closes_at)}.
          </>
        )}
      </NextStrip>

      <div className="shell page stack">
        <Header run={run} final={final} closesMs={closesMs} nowMs={nowMs} />

        {error && <div className="notice">{error}</div>}
        {!!run.warnings?.length && (
          <div className="notice small">
            <b>Heads-up from the file check:</b>
            <ul style={{ margin: "6px 0 0", paddingLeft: 18 }}>
              {run.warnings.map((w: string, i: number) => (
                <li key={i}>{w}</li>
              ))}
            </ul>
          </div>
        )}

        <section className="card" aria-labelledby="journey-title">
          <div className="card-head">
            <h2 id="journey-title" style={{ fontSize: 20 }}>
              Where this event is
            </h2>
            <span className="muted small">All times IST</span>
          </div>
          <Journey steps={steps} nowMs={nowMs} final={final} />
        </section>

        <div className="grid grid-12">
          <section className="card span-5" aria-label="Seats">
            <CapacityRing headcount={counts.headcount} vipSeats={vipSeats} capacity={run.capacity} />
          </section>
          <section className="card span-7" aria-labelledby="counts-title">
            <div className="card-head">
              <h2 id="counts-title" style={{ fontSize: 20 }}>
                Guests by answer
              </h2>
              <span className="muted small">
                {counts.guests} guest{counts.guests === 1 ? "" : "s"} invited
              </span>
            </div>
            <div className="donut-wrap" style={{ marginBottom: 16 }}>
              <StatusDonut counts={shownCounts} />
              <p className="muted small" style={{ margin: 0 }}>
                Each guest is counted once here (people, not seats). {final ? "These are final." : "This changes as replies come in."}
              </p>
            </div>
            <div className="counts">
              {(
                [
                  ["ATTENDING", "Attending", "headcount"],
                  ["WAITLISTED", "Waitlisted", "waitlist"],
                  ["DECLINED", "Declined", null],
                  ["NO_REPLY", "No reply", "noreply"],
                  ["CLARIFYING", "Waiting for clarification", "clarification"],
                ] as const
              ).map(([k, label, term]) => (
                <div className="count" key={k}>
                  <Count value={shownCounts[k] ?? 0} className="n" />
                  <span className="l">
                    <StatusChip status={k} short />
                    <span className="sr-only">{label}</span>
                    {term && (
                      <span className="tiny" style={{ display: "block", marginTop: 4 }}>
                        <Term k={term}>What&apos;s this?</Term>
                      </span>
                    )}
                  </span>
                </div>
              ))}
            </div>
          </section>
        </div>

        <section aria-label="Details">
          <div className="tabs" role="tablist" aria-label="Event details">
            {TABS.map(([k, l]) => (
              <button key={k} id={`tab-${k}`} role="tab" aria-selected={tab === k} aria-controls={`panel-${k}`} tabIndex={tab === k ? 0 : -1} onClick={() => pick(k)} onKeyDown={(e) => tabKeys(e, k, pick)}>
                {l}
                {k === "guests" && <span className="badge">{guests.length}</span>}
                {k === "outbox" && <span className="badge">{outbox.length}</span>}
                {k === "report" && final && <IconCheck size={14} />}
                {k === "demo" && <span className="chip demo" style={{ padding: "0 6px" }}>Demo</span>}
              </button>
            ))}
          </div>
          <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`}>
            {tab === "guests" && <GuestTable guests={guests} final={final} />}
            {tab === "activity" && <Activity guests={guests} outbox={outbox} />}
            {tab === "outbox" && <Outbox emails={outbox} />}
            {tab === "report" && <Report report={report} />}
            {tab === "demo" && <DemoPanel runId={runId} guests={guests} final={final} onDone={load} />}
          </div>
        </section>
        <p className="muted small">
          Need to change something? Upload a corrected file as a new event: <Link href="/">Upload page <IconArrowRight size={12} /></Link>. Guests who already replied keep their
          answers in this event.
        </p>
      </div>
    </>
  );
}

function tabKeys(e: React.KeyboardEvent, k: Tab, pick: (t: Tab) => void) {
  const i = TABS.findIndex(([t]) => t === k);
  let n = -1;
  if (e.key === "ArrowRight") n = (i + 1) % TABS.length;
  if (e.key === "ArrowLeft") n = (i - 1 + TABS.length) % TABS.length;
  if (e.key === "Home") n = 0;
  if (e.key === "End") n = TABS.length - 1;
  if (n < 0) return;
  e.preventDefault();
  pick(TABS[n][0]);
  document.getElementById(`tab-${TABS[n][0]}`)?.focus();
}

function Header({ run, final, closesMs, nowMs }: { run: Any; final: boolean; closesMs: number | null; nowMs: number }) {
  const ref = useRef<HTMLElement>(null);
  useMotion(ref, (lib, el) => revealChildren(lib, el, { y: 8 }));
  return (
    <section className="ev-head" ref={ref}>
      <div>
        <div className="row" data-reveal>
          <span className="chip id">
            <Term k="eventid">{run.event_id}</Term>
          </span>
          {final ? (
            <span className="chip final">
              <IconCheck size={14} /> Final
            </span>
          ) : (
            <span className="chip live">
              <IconClock size={14} /> RSVP open
            </span>
          )}
          {run.clock_offset_min > 0 && <span className="chip demo">Demo clock +{Math.round(run.clock_offset_min)} min</span>}
        </div>
        <h1 style={{ margin: "12px 0 10px", fontSize: "clamp(28px, 4.4vw, 44px)" }} data-reveal>
          {run.name}
        </h1>
        <div className="meta" data-reveal>
          <span>
            <IconMail size={15} /> Host: {run.host_email}
          </span>
          <span>
            <IconUsers size={15} />
            <span>
              <Term k="capacity">Capacity</Term>: {run.capacity} seats
            </span>
          </span>
          <span>
            <IconClock size={15} />
            <span>
              <Term k="gap">Reminder gap</Term>: {run.reminder_gap_min} min
            </span>
          </span>
          <span>
            <IconClock size={15} />
            <span>
              <Term k="window">RSVP window</Term>: {run.window_min} min
            </span>
          </span>
          <span className="mono tiny file">{run.filename}</span>
        </div>
      </div>
      <div data-reveal>
        <Countdown closesMs={closesMs} nowMs={nowMs} final={final} finalizedAt={run.finalized_at} />
      </div>
    </section>
  );
}

export { displayStatus };
