"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { loadGsap, prefersReducedMotion } from "../ui/motion";

const KEY = "bb-tour-done";
const STEPS = [
  { sel: '[data-tour="hero"]', title: "What this is", text: "The RSVP Desk collects RSVPs for one event and gives you a headcount you can trust. No login, no chasing guests yourself." },
  { sel: '[data-tour="story"]', title: "The whole job in four steps", text: "You upload a file. We email every guest, read their replies, and nudge the silent ones. When the window closes, you get one Final headcount email." },
  { sel: '[data-tour="template"]', title: "Start from the template", text: "Two sheets: Guests (ID, name, email, VIP) and Event (ID, capacity, host email, reminder gap, RSVP window). Or try the 10-guest sample." },
  { sel: '[data-tour="upload"]', title: "Drop the file here", text: "We check everything first. If something is wrong, you see every problem at once, and nobody is emailed." },
  { sel: '[data-tour="receipt"]', title: "What you'll receive", text: "This exact format: one line per guest, the total headcount including plus-ones, and the dietary counts." },
];

function read(): boolean {
  try {
    return localStorage.getItem(KEY) === "1";
  } catch {
    return true; // storage blocked: don't auto-open, the button still works
  }
}
function remember() {
  try {
    localStorage.setItem(KEY, "1");
  } catch {}
}

/** First-visit spotlight tour (5 steps, skippable, remembered, reopenable from "How this works"). */
export function Tour() {
  const [i, setI] = useState<number | null>(null);
  const hole = useRef<HTMLDivElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const nextBtn = useRef<HTMLButtonElement>(null);
  const lastFocus = useRef<HTMLElement | null>(null);

  const open = useCallback(() => {
    lastFocus.current = document.activeElement as HTMLElement | null;
    setI(0);
  }, []);
  const close = useCallback(() => {
    remember();
    setI(null);
    lastFocus.current?.focus?.();
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("tour") === "1") {
      window.history.replaceState(null, "", window.location.pathname);
      setTimeout(open, 300);
    } else if (!read() && !navigator.webdriver && window.innerWidth >= 360) setTimeout(open, 900);
    window.addEventListener("bb-tour", open);
    return () => window.removeEventListener("bb-tour", open);
  }, [open]);

  // Position the spotlight + card for the current step.
  useEffect(() => {
    if (i == null) return;
    const target = document.querySelector<HTMLElement>(STEPS[i].sel);
    if (!target) return;
    const reduced = prefersReducedMotion();
    target.scrollIntoView({ block: "center", behavior: reduced ? "auto" : "smooth" });
    const place = async () => {
      const r = target.getBoundingClientRect();
      const pad = 10;
      const box = { left: r.left - pad, top: r.top - pad, width: r.width + pad * 2, height: r.height + pad * 2 };
      const cw = Math.min(360, window.innerWidth - 32);
      const below = r.bottom + 16 + 220 < window.innerHeight;
      const cardPos = {
        left: Math.max(16, Math.min(window.innerWidth - cw - 16, r.left)),
        top: below ? Math.min(window.innerHeight - 240, r.bottom + 20) : Math.max(16, r.top - 20 - (card.current?.offsetHeight ?? 200)),
      };
      if (reduced) {
        Object.assign(hole.current!.style, { left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px`, height: `${box.height}px` });
        Object.assign(card.current!.style, { left: `${cardPos.left}px`, top: `${cardPos.top}px` });
      } else {
        const { gsap } = await loadGsap();
        gsap.to(hole.current, { ...box, duration: 0.55, ease: "power3.out" });
        gsap.to(card.current, { ...cardPos, duration: 0.55, ease: "power3.out" });
      }
      nextBtn.current?.focus({ preventScroll: true });
    };
    const t = setTimeout(place, reduced ? 0 : 380);
    const onResize = () => void place();
    window.addEventListener("resize", onResize);
    return () => {
      clearTimeout(t);
      window.removeEventListener("resize", onResize);
    };
  }, [i]);

  useEffect(() => {
    if (i == null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
      if (e.key === "ArrowRight") setI((n) => (n != null && n < STEPS.length - 1 ? n + 1 : n));
      if (e.key === "ArrowLeft") setI((n) => (n ? n - 1 : n));
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [i, close]);

  if (i == null) return null;
  const s = STEPS[i];
  const last = i === STEPS.length - 1;
  return (
    <>
      <div ref={hole} className="tour-hole" aria-hidden style={{ left: "50%", top: "40%", width: 0, height: 0 }} />
      <div ref={card} className="tour-card" role="dialog" aria-modal="true" aria-labelledby="tour-title" aria-describedby="tour-text" style={{ left: 16, top: 90 }}>
        <div className="spread" style={{ marginBottom: 10 }}>
          <span className="tiny muted">
            Step {i + 1} of {STEPS.length}
          </span>
          <div className="tour-dots" aria-hidden>
            {STEPS.map((_, k) => (
              <i key={k} className={k === i ? "on" : ""} />
            ))}
          </div>
        </div>
        <h3 id="tour-title">{s.title}</h3>
        <p id="tour-text" className="small" style={{ margin: "0 0 16px" }}>
          {s.text}
        </p>
        <div className="spread">
          <button type="button" className="btn ghost xs" onClick={close}>
            Skip tour
          </button>
          <div className="row">
            {i > 0 && (
              <button type="button" className="btn secondary xs" onClick={() => setI(i - 1)}>
                Back
              </button>
            )}
            <button ref={nextBtn} type="button" className="btn xs" onClick={() => (last ? close() : setI(i + 1))}>
              {last ? "Got it" : "Next"}
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
