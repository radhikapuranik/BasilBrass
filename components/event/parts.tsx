"use client";

import { useEffect, useRef } from "react";
import { IconBell, IconCheck, IconFlag, IconMail, IconReceipt, IconUpload } from "../ui/icons";
import { clock, istTime, relTime, type JourneyStep } from "../ui/logic";
import { countTo, loadGsap, prefersReducedMotion } from "../ui/motion";
import { Term } from "../ui/Term";

/** A number that counts up/down smoothly when it changes (static with reduced motion). */
export function Count({ value, className }: { value: number; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const prev = useRef(value);
  useEffect(() => {
    const from = prev.current;
    prev.current = value;
    if (from === value || prefersReducedMotion()) {
      if (ref.current) ref.current.textContent = String(value);
      return;
    }
    void loadGsap().then((lib) => countTo(lib, ref.current, value, from));
  }, [value]);
  return (
    <span ref={ref} className={className}>
      {value}
    </span>
  );
}

const STEP_ICON: Record<string, (p: { size?: number }) => React.ReactNode> = {
  upload: IconUpload,
  invites: IconMail,
  rem1: IconBell,
  rem2: IconBell,
  close: IconFlag,
  final: IconReceipt,
};

/** The event journey stepper with done / active / upcoming / skipped states and real IST times. */
export function Journey({ steps, nowMs, final }: { steps: JourneyStep[]; nowMs: number; final: boolean }) {
  const ref = useRef<HTMLOListElement>(null);
  const activeKey = steps.find((s) => s.state === "active")?.key;
  useEffect(() => {
    if (prefersReducedMotion() || !ref.current || !activeKey) return;
    let tween: { kill(): void } | null = null;
    void loadGsap().then(({ gsap }) => {
      const p = ref.current?.querySelector(".jstep.active .pulse");
      if (p) tween = gsap.fromTo(p, { scale: 0.8, opacity: 0.7 }, { scale: 1.35, opacity: 0, duration: 1.6, ease: "power2.out", repeat: -1, repeatDelay: 0.6 });
    });
    return () => tween?.kill();
  }, [activeKey]);
  return (
    <ol className="journey" ref={ref} aria-label="Event journey">
      {steps.map((s) => {
        const Icon = s.state === "done" ? IconCheck : STEP_ICON[s.key];
        const t = s.at ? Date.parse(s.at) : null;
        return (
          <li key={s.key} className={`jstep ${s.state}`} aria-current={s.state === "active" ? "step" : undefined}>
            <span className="jdot">
              <Icon size={15} />
              {s.state === "active" && <span className="pulse" aria-hidden />}
            </span>
            <span>
              <span className="jt" style={{ display: "block" }}>
                {s.key.startsWith("rem") ? (
                  <Term k="gap" place="below">
                    {s.title}
                  </Term>
                ) : s.key === "close" ? (
                  <Term k="window" place="below">
                    {s.title}
                  </Term>
                ) : (
                  s.title
                )}
              </span>
              <span className="js" style={{ display: "block" }}>
                {s.state === "skipped" ? "Skipped" : t ? `${istTime(s.at)}${!final && s.state !== "done" ? ` · ${relTime(t - nowMs)}` : ""}` : "—"}
              </span>
              <span className="js" style={{ display: "block" }}>
                <span className="sr-only">{s.state === "done" ? "Done. " : s.state === "active" ? "Next. " : s.state === "skipped" ? "" : "Upcoming. "}</span>
                {s.note}
              </span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}

/** Capacity ring: seats taken (VIP seats in brass) out of venue capacity. */
export function CapacityRing({ headcount, vipSeats, capacity }: { headcount: number; vipSeats: number; capacity: number }) {
  const r = 62;
  const c = 2 * Math.PI * r;
  const cap = Math.max(1, capacity);
  const other = Math.max(0, headcount - vipSeats);
  const vipLen = (Math.min(vipSeats, cap) / cap) * c;
  const otherLen = (Math.min(other, cap - Math.min(vipSeats, cap)) / cap) * c;
  const ref = useRef<SVGSVGElement>(null);
  const prev = useRef<{ v: number; o: number }>({ v: 0, o: 0 });
  useEffect(() => {
    const from = prev.current;
    prev.current = { v: vipLen, o: otherLen };
    if (prefersReducedMotion() || !ref.current) return;
    void loadGsap().then(({ gsap }) => {
      const [vip, oth] = Array.from(ref.current!.querySelectorAll(".seg"));
      gsap.fromTo(vip, { attr: { "stroke-dasharray": `${from.v} ${c}` } }, { attr: { "stroke-dasharray": `${vipLen} ${c}` }, duration: 0.8 });
      gsap.fromTo(oth, { attr: { "stroke-dasharray": `${from.o} ${c}`, "stroke-dashoffset": -from.v } }, { attr: { "stroke-dasharray": `${otherLen} ${c}`, "stroke-dashoffset": -vipLen }, duration: 0.8 });
    });
  }, [vipLen, otherLen, c]);
  const pct = Math.round((100 * headcount) / cap);
  return (
    <div className="capacity">
      <div className="ring" role="img" aria-label={`${headcount} of ${capacity} seats taken (${pct}%), ${vipSeats} of them by VIPs and their guests.`}>
        <svg ref={ref} width="148" height="148" viewBox="0 0 148 148">
          <circle cx="74" cy="74" r={r} fill="none" stroke="var(--surface-2)" strokeWidth="12" />
          <circle className="seg" cx="74" cy="74" r={r} fill="none" stroke="var(--brass)" strokeWidth="12" strokeDasharray={`${vipLen} ${c}`} />
          <circle className="seg" cx="74" cy="74" r={r} fill="none" stroke="var(--basil)" strokeWidth="12" strokeDasharray={`${otherLen} ${c}`} strokeDashoffset={-vipLen} />
        </svg>
        <div className="center" aria-hidden>
          <Count value={headcount} className="n" />
          <span className="of">of {capacity} seats</span>
        </div>
      </div>
      <div className="stack-sm">
        <h2 style={{ margin: 0, fontSize: 22 }}>
          <Term k="headcount">Headcount</Term> <Count value={headcount} className="num" /> / {capacity} seats
        </h2>
        <p className="muted small" style={{ margin: 0 }}>
          Guests who said yes and got a seat, plus their <Term k="plusone">plus-ones</Term>. It can never go over the venue capacity.
        </p>
        <div className="cap-legend">
          <span>
            <i className="sw" style={{ background: "var(--brass)" }} />
            <Term k="vip">VIP</Term> parties: {vipSeats} seat{vipSeats === 1 ? "" : "s"}
          </span>
          <span>
            <i className="sw" style={{ background: "var(--basil)" }} />
            Other guests: {other} seat{other === 1 ? "" : "s"}
          </span>
          <span>
            <i className="sw" style={{ background: "var(--surface-2)", border: "1px solid var(--line-strong)" }} />
            Free: {Math.max(0, capacity - headcount)}
          </span>
        </div>
      </div>
    </div>
  );
}

const DONUT: [string, string, string][] = [
  ["ATTENDING", "var(--st-attending)", "Attending"],
  ["WAITLISTED", "var(--brass)", "Waitlisted"],
  ["DECLINED", "var(--st-declined)", "Declined"],
  ["NO_REPLY", "var(--line-strong)", "No reply"],
  ["CLARIFYING", "var(--st-clarifying)", "Waiting for clarification"],
];

/** Status donut: guests (not seats) by status. */
export function StatusDonut({ counts }: { counts: Record<string, number> }) {
  const total = DONUT.reduce((s, [k]) => s + (counts[k] ?? 0), 0) || 1;
  const r = 26;
  const c = 2 * Math.PI * r;
  let acc = 0;
  const label = DONUT.map(([k, , l]) => `${counts[k] ?? 0} ${l}`).join(", ");
  return (
    <svg width="72" height="72" viewBox="0 0 72 72" role="img" aria-label={`Guests by status: ${label}`} style={{ transform: "rotate(-90deg)", flex: "none" }}>
      <circle cx="36" cy="36" r={r} fill="none" stroke="var(--surface-2)" strokeWidth="10" />
      {DONUT.map(([k, color]) => {
        const len = ((counts[k] ?? 0) / total) * c;
        const el = <circle key={k} cx="36" cy="36" r={r} fill="none" stroke={color} strokeWidth="10" strokeDasharray={`${len} ${c}`} strokeDashoffset={-acc} />;
        acc += len;
        return el;
      })}
    </svg>
  );
}

export function Countdown({ closesMs, nowMs, final, finalizedAt }: { closesMs: number | null; nowMs: number; final: boolean; finalizedAt: string | null }) {
  if (final)
    return (
      <div className="countdown">
        <div className="lbl">RSVP closed</div>
        <div className="big">{istTime(finalizedAt)}</div>
        <div className="muted small">Final headcount sent to the host</div>
      </div>
    );
  const left = closesMs == null ? 0 : closesMs - nowMs;
  return (
    <div className="countdown">
      <div className="lbl">
        <Term k="window" place="below">
          RSVP window
        </Term>{" "}
        closes in
      </div>
      <div className="big" aria-hidden>
        {left > 0 ? clock(left) : "closing…"}
      </div>
      <div className="sr-only">{left > 0 ? relTime(left) : "now"}</div>
      <div className="muted small">at {closesMs ? istTime(new Date(closesMs).toISOString()) : "—"}</div>
    </div>
  );
}
