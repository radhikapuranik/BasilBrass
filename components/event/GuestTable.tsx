"use client";

import { useEffect, useRef, useState } from "react";
import { StatusChip } from "../StatusChip";
import { IconChevron, IconSpark, IconStar } from "../ui/icons";
import { confidenceLevel, PARSER_LABEL, understood } from "../ui/logic";
import { loadGsap, prefersReducedMotion } from "../ui/motion";
import { Term } from "../ui/Term";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any;

export function displayStatus(g: Any, final: boolean): string {
  if (g.state === "OPTED_OUT") return "OPTED_OUT";
  if (!final && g.state === "CLARIFYING") return "CLARIFYING";
  return g.final_status;
}

export function GuestTable({ guests, final }: { guests: Any[]; final: boolean }) {
  return (
    <div>
      <table className="gtable">
        <caption className="sr-only">Guests, their status, party size, dietary needs and latest reply</caption>
        <thead>
          <tr>
            <th scope="col">Guest</th>
            <th scope="col">Status</th>
            <th scope="col">
              <Term k="partysize">Party</Term>
            </th>
            <th scope="col">Dietary</th>
            <th scope="col">Latest reply</th>
          </tr>
        </thead>
        <tbody>
          {guests.map((g) => (
            <GuestRow key={g.guest_id} g={g} final={final} />
          ))}
        </tbody>
      </table>
    </div>
  );
}

function GuestRow({ g, final }: { g: Any; final: boolean }) {
  const status = displayStatus(g, final);
  const chipRef = useRef<HTMLSpanElement>(null);
  const prev = useRef(status);
  const [open, setOpen] = useState(false);

  // Status chip morph: when a guest's status changes, the chip settles into its new state.
  useEffect(() => {
    if (prev.current === status) return;
    prev.current = status;
    if (prefersReducedMotion() || !chipRef.current) return;
    void loadGsap().then(({ gsap }) => gsap.fromTo(chipRef.current, { scale: 0.82, opacity: 0.3 }, { scale: 1, opacity: 1, duration: 0.5, ease: "back.out(2)", clearProps: "transform,opacity" }));
  }, [status]);

  const party = g.party_size || (g.state === "YES" ? g.requested_party_size : 0);
  const r = g.latest_reply;
  return (
    <tr>
      <td data-label="Guest" className="c-guest">
        <div className="row" style={{ gap: 6 }}>
          <span className="gname">{g.name}</span>
          {g.is_vip && (
            <span className="chip vip">
              <IconStar size={12} /> <Term k="vip">VIP</Term>
            </span>
          )}
        </div>
        <div className="muted small">
          <span className="mono tiny">{g.guest_id}</span> · {g.email}
        </div>
      </td>
      <td data-label="Status">
        <span ref={chipRef} style={{ display: "inline-block" }}>
          <StatusChip status={status} />
        </span>
        {status === "OPTED_OUT" && <div className="muted tiny" style={{ marginTop: 4 }}>Counts as Declined</div>}
        {g.state === "YES" && g.seat_state === "WAITLISTED" && (
          <div className="muted tiny" style={{ marginTop: 4 }}>
            Wants {g.requested_party_size} seat{g.requested_party_size === 1 ? "" : "s"}
          </div>
        )}
      </td>
      <td data-label="Party" className="num">
        {party ? (
          <>
            <b>{party}</b>
            <span className="muted tiny"> {party === 1 ? "person" : `people (guest +${party - 1})`}</span>
          </>
        ) : (
          <span className="muted">0</span>
        )}
      </td>
      <td data-label="Dietary" className={`c-diet${g.dietary.length ? "" : " none"}`}>
        {g.dietary.length ? (
          <div className="diet">
            {g.dietary.map((d: Any, i: number) => (
              <span key={i} className="chip">
                {d.category}
                <span className="muted tiny">{d.who === "guest" ? "guest" : "+1"}</span>
              </span>
            ))}
          </div>
        ) : (
          <span className="muted small">None stated</span>
        )}
      </td>
      <td data-label="Latest reply" className="c-reply" style={{ maxWidth: 420 }}>
        {r ? (
          <>
            <div className="reply-q small">&ldquo;{r.text.length > 140 && !open ? r.text.slice(0, 140) + "…" : r.text}&rdquo;</div>
            {r.parsed && (
              <button type="button" className="reply-toggle" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
                <IconChevron size={14} style={{ transform: open ? "rotate(90deg)" : undefined, transition: "transform .2s" }} />
                {open ? "Hide how we read it" : `We understood: ${understood(r.parsed)}`}
              </button>
            )}
            {open && r.parsed && <Reading r={r} />}
          </>
        ) : (
          <span className="muted small">
            No reply yet
            {g.reminders_sent ? ` · ${g.reminders_sent} reminder${g.reminders_sent > 1 ? "s" : ""} sent` : ""}
          </span>
        )}
        {g.notes.map((n: string, i: number) => (
          <div key={i} className="tiny" style={{ color: "var(--brass-ink)", marginTop: 6 }}>
            Note: {n}
          </div>
        ))}
      </td>
    </tr>
  );
}

/** The AI's reading made visible: their words → what we understood, confidence, reason, and what the code did. */
export function Reading({ r }: { r: Any }) {
  const p = r.parsed;
  const lvl = confidenceLevel(p.confidence);
  return (
    <div className="reading">
      <div className="row" style={{ justifyContent: "space-between" }}>
        <span className="row" style={{ gap: 6 }}>
          <IconSpark size={16} /> <span className="understood">We understood: {understood(p)}</span>
        </span>
        <span className={`conf ${lvl}`} title="How sure the reader was">
          {Math.round(p.confidence * 100)}% sure
        </span>
      </div>
      <div className="why">
        {PARSER_LABEL[r.parser] ?? "Read"}: {p.reason}
      </div>
      {r.effect && <div className="effect">What happened: {r.effect}</div>}
    </div>
  );
}
