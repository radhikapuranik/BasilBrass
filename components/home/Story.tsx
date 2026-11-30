"use client";

import Link from "next/link";
import { useRef } from "react";
import { IconChat, IconMail, IconReceipt, IconSheet } from "../ui/icons";
import { useMotion } from "../ui/motion";

const STEPS = [
  {
    Icon: IconSheet,
    title: "Upload the Excel",
    text: "One file: your guest list and the event details. We check it first.",
    more: "If anything is wrong (a missing email, a duplicate ID), we list every problem at once and email nobody.",
    anchor: "bad-file",
  },
  {
    Icon: IconMail,
    title: "We email every guest",
    text: "One invitation each: are you coming, are you bringing anyone, any dietary needs?",
    more: "Each guest also gets a personal reply link, so they can answer from their phone in seconds.",
    anchor: "emails",
  },
  {
    Icon: IconChat,
    title: "Guests reply in their own words",
    text: "AI reads each reply, our rules decide. We chase the silent ones, twice at most.",
    more: "\"Yes with my wife, she's vegan\" becomes: coming, party of 2, 1 vegan. Unclear replies get one short question.",
    anchor: "reading",
  },
  {
    Icon: IconReceipt,
    title: "You get one Final headcount",
    text: "When the window closes: one line per guest, the total, and the dietary counts.",
    more: "VIPs who never replied are flagged to you in a separate email, just before the final one.",
    anchor: "host",
  },
];

export function Story() {
  const ref = useRef<HTMLOListElement>(null);
  useMotion(ref, ({ gsap }, el) => {
    const line = el.querySelector(".story-line");
    const steps = Array.from(el.querySelectorAll<HTMLElement>("[data-reveal]"));
    const icons = el.querySelectorAll(".story-icon");
    const tl = gsap.timeline({ delay: 0.15, onStart: () => steps.forEach((s) => s.classList.add("revealed")) });
    if (line && getComputedStyle(line).display !== "none") tl.fromTo(line, { scaleX: 0 }, { scaleX: 1, duration: 0.8, ease: "power3.inOut" }, 0);
    tl.fromTo(steps, { autoAlpha: 0, y: 14 }, { autoAlpha: 1, y: 0, duration: 0.55, stagger: 0.14, clearProps: "transform" }, 0.05);
    tl.fromTo(icons, { scale: 0.85 }, { scale: 1, duration: 0.5, stagger: 0.14, ease: "back.out(2)", clearProps: "transform" }, 0.05);
  });
  return (
    <ol className="story" ref={ref} aria-label="How it works in four steps" style={{ listStyle: "none", padding: 0 }} data-tour="story">
      <li className="story-line" aria-hidden role="presentation" />
      {STEPS.map((s, i) => (
        <li key={s.title} className="story-step" data-reveal>
          <div className="story-icon">
            <s.Icon size={24} />
            <span className="n" aria-hidden>
              {i + 1}
            </span>
          </div>
          <div>
            <h3>
              <span className="sr-only">Step {i + 1}: </span>
              {s.title}
            </h3>
            <p>{s.text}</p>
            <StepMore text={s.more} anchor={s.anchor} />
          </div>
        </li>
      ))}
    </ol>
  );
}

function StepMore({ text, anchor }: { text: string; anchor: string }) {
  return (
    <details className="how-link">
      <summary style={{ cursor: "pointer", color: "var(--basil-ink)", fontWeight: 500 }}>How it works</summary>
      <p className="small muted" style={{ margin: "6px 0 0" }}>
        {text} <Link href={`/how-it-works#${anchor}`}>More</Link>
      </p>
    </details>
  );
}
