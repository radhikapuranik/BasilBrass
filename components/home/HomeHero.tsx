"use client";

import { useRef } from "react";
import { IconPlay } from "../ui/icons";
import { revealChildren, revealLines, useMotion } from "../ui/motion";

export function HomeHero() {
  const ref = useRef<HTMLElement>(null);
  useMotion(ref, (lib, el) => {
    revealLines(lib, el.querySelector("h1"), 0.05);
    revealChildren(lib, el, { y: 10, stagger: 0.07, delay: 0.25 });
  });
  return (
    <section className="hero" ref={ref} data-tour="hero" aria-labelledby="hero-title">
      <div className="eyebrow" data-reveal>
        RSVP Desk for one event
      </div>
      <h1 id="hero-title" data-reveal>
        Upload your guest list. We&apos;ll get you a headcount you can trust.
      </h1>
      <p className="lead" data-reveal>
        We email every guest, read their replies in their own words, chase the ones who stay quiet, and send you one clear Final headcount when the RSVP window closes. No
        login, no spreadsheets to chase.
      </p>
      <div className="row hero-actions" data-reveal>
        <a className="btn" href="#upload-title">
          Upload a guest list
        </a>
        <button type="button" className="btn secondary" onClick={() => window.dispatchEvent(new Event("bb-tour"))}>
          <IconPlay size={18} /> How this works
        </button>
      </div>
    </section>
  );
}
