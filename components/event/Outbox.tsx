"use client";

import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { IconAlert, IconBell, IconCheck, IconHelp, IconHourglass, IconMail, IconReceipt, IconStar } from "../ui/icons";
import { istDateTime } from "../ui/logic";
import { loadGsap, prefersReducedMotion } from "../ui/motion";
import { Term } from "../ui/Term";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any;

export const TYPE: Record<string, { label: string; Icon: (p: { size?: number }) => React.ReactNode; host?: boolean }> = {
  INVITE: { label: "Invite", Icon: IconMail },
  REMINDER: { label: "Reminder", Icon: IconBell },
  CLARIFICATION: { label: "Clarification", Icon: IconHelp },
  WAITLIST: { label: "Waitlist notice", Icon: IconHourglass },
  SEAT_CONFIRMED: { label: "Seat confirmed", Icon: IconCheck },
  HOST_PROBLEMS: { label: "File problems (host)", Icon: IconAlert, host: true },
  ESCALATION: { label: "Escalation (host)", Icon: IconStar, host: true },
  FINAL: { label: "Final headcount (host)", Icon: IconReceipt, host: true },
};

export const STATUS_NOTE: Record<string, string> = {
  sent: "Delivered",
  test_address: "Recorded only (test address)",
  suppressed: "Recorded only (daily limit)",
  failed: "Failed",
  blocked: "Blocked",
  queued: "Queued",
};

export function Outbox({ emails }: { emails: Any[] }) {
  const [filter, setFilter] = useState("ALL");
  const list = useRef<HTMLUListElement>(null);
  const flipState = useRef<unknown>(null);
  const types = useMemo(() => Array.from(new Set(emails.map((e) => e.type))), [emails]);
  const shown = useMemo(() => [...emails].reverse().filter((e) => filter === "ALL" || e.type === filter), [emails, filter]);

  async function choose(t: string) {
    if (!prefersReducedMotion() && list.current) {
      const { Flip } = await loadGsap();
      flipState.current = Flip.getState(list.current.querySelectorAll("li"));
    }
    setFilter(t);
  }
  // Flip: items glide to their new place when the filter changes.
  useLayoutEffect(() => {
    const st = flipState.current;
    if (!st || !list.current) return;
    flipState.current = null;
    void loadGsap().then(({ gsap, Flip }) => {
      Flip.from(st as Parameters<typeof Flip.from>[0], {
        targets: list.current!.querySelectorAll("li"),
        duration: 0.45,
        ease: "power3.out",
        onEnter: (els) => gsap.fromTo(els, { autoAlpha: 0, y: 8 }, { autoAlpha: 1, y: 0, duration: 0.35 }),
      });
    });
  }, [filter]);

  if (!emails.length) return <div className="card empty muted">No emails yet.</div>;
  return (
    <div>
      <p className="muted small" style={{ marginTop: 0 }}>
        The <Term k="outbox">outbox</Term> shows every email the system created, newest first. Addresses like <span className="mono">@example.com</span> are recorded here but never
        delivered. In safe mode, real emails go to the test inbox with an &ldquo;Intended for&rdquo; line.
      </p>
      <div className="filters" role="group" aria-label="Filter emails by type">
        {["ALL", ...types].map((t) => (
          <button key={t} type="button" className="filter" aria-pressed={filter === t} onClick={() => void choose(t)}>
            {t === "ALL" ? "All" : TYPE[t]?.label ?? t}
            <span className="tiny" style={{ opacity: 0.7 }}>
              {t === "ALL" ? emails.length : emails.filter((e) => e.type === t).length}
            </span>
          </button>
        ))}
      </div>
      <ul className="mail-list" ref={list}>
        {shown.map((e) => {
          const T = TYPE[e.type] ?? { label: e.type, Icon: IconMail };
          return (
            <li key={e.id} data-flip-id={e.id}>
              <details className="mail">
                <summary>
                  <span className={`ticon${T.host ? " host" : ""}`} title={T.label}>
                    <T.Icon size={18} />
                  </span>
                  <span style={{ minWidth: 0 }}>
                    <span className="subj" style={{ display: "block" }}>
                      {e.subject}
                    </span>
                    <span className="to" style={{ display: "block" }}>
                      {T.label} · to {e.intended_to}
                    </span>
                  </span>
                  <span className="when">
                    <span style={{ display: "block" }}>{istDateTime(e.created_at)}</span>
                    <span>
                      <i className={`status-dot ${e.status}`} aria-hidden />
                      {STATUS_NOTE[e.status] ?? e.status}
                    </span>
                  </span>
                </summary>
                <div className="body">
                  {e.to !== e.intended_to && <p className="small muted">Delivered to the test inbox ({e.to}) with an &ldquo;Intended for&rdquo; line.</p>}
                  {e.error && <p className="small" style={{ color: "var(--danger)" }}>{e.error}</p>}
                  <pre>{e.body}</pre>
                </div>
              </details>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
