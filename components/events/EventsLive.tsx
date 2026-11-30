"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { EventCardData } from "@/app/events/page";
import { IconCheck, IconClock, IconUsers } from "../ui/icons";
import { clock, istDateTime, relTime } from "../ui/logic";
import { revealChildren, useMotion } from "../ui/motion";

export function EventsLive({ runs }: { runs: EventCardData[] }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const ref = useRef<HTMLUListElement>(null);
  useMotion(ref, (lib, el) => revealChildren(lib, el, { stagger: 0.04 }));

  return (
    <ul className="ev-grid" ref={ref} style={{ listStyle: "none", padding: 0, margin: 0 }}>
      {runs.map((r) => {
        const closes = r.closes_at ? Date.parse(r.closes_at) : null;
        const final = r.status === "final";
        const left = closes == null ? 0 : closes - now;
        const pct = r.headcount == null ? 0 : Math.min(100, Math.round((100 * r.headcount) / Math.max(1, r.capacity)));
        return (
          <li key={r.id} data-reveal>
            <Link href={`/events/${r.id}`} className="card ev-card" aria-label={`${r.event_id}, ${r.name}, ${final ? "closed" : "open"}`}>
              <div className="spread" style={{ gap: 8 }}>
                <span className="chip id">{r.event_id}</span>
                {final ? (
                  <span className="chip final">
                    <IconCheck size={13} /> Final
                  </span>
                ) : left > 0 ? (
                  <span className="chip live">
                    <IconClock size={13} /> Closes in <span className="num">{clock(left)}</span>
                  </span>
                ) : (
                  <span className="chip live">Closing…</span>
                )}
              </div>
              <h3>{r.name}</h3>
              <div className="stack-sm">
                <div className="kv">
                  <span className="k">Headcount</span>
                  <span className="num">
                    {r.headcount == null ? "—" : <b>{r.headcount}</b>} / {r.capacity} seats
                  </span>
                </div>
                <div className="bar" aria-hidden>
                  <span style={{ width: `${pct}%` }} />
                </div>
                <div className="kv">
                  <span className="k">
                    <IconUsers size={14} style={{ verticalAlign: -2 }} /> Guests
                  </span>
                  <span className="num">
                    {r.guests}
                    {r.replied != null && <span className="muted"> · {r.replied} replied</span>}
                  </span>
                </div>
                <div className="kv">
                  <span className="k">{final ? "Closed" : "Closes"}</span>
                  <span>
                    {istDateTime(r.closes_at)}
                    {!final && closes ? <span className="muted"> ({relTime(left)})</span> : null}
                  </span>
                </div>
              </div>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
