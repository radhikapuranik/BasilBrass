"use client";

import { useEffect } from "react";
import { prefersReducedMotion } from "./motion";

/** Global click feedback: a soft ripple on every .btn (skipped with reduced motion). */
export function Interactions() {
  useEffect(() => {
    const on = (e: PointerEvent) => {
      const btn = (e.target as HTMLElement | null)?.closest?.(".btn") as HTMLElement | null;
      if (!btn || btn.hasAttribute("disabled") || prefersReducedMotion()) return;
      const r = btn.getBoundingClientRect();
      const size = Math.max(r.width, r.height) * 2;
      const s = document.createElement("span");
      s.className = "ripple";
      s.style.width = s.style.height = `${size}px`;
      s.style.left = `${e.clientX - r.left - size / 2}px`;
      s.style.top = `${e.clientY - r.top - size / 2}px`;
      btn.appendChild(s);
      s.animate([{ transform: "scale(0)", opacity: 0.22 }, { transform: "scale(1)", opacity: 0 }], { duration: 550, easing: "cubic-bezier(0.22,1,0.36,1)" }).onfinish = () => s.remove();
    };
    document.addEventListener("pointerdown", on);
    return () => document.removeEventListener("pointerdown", on);
  }, []);
  return null;
}
