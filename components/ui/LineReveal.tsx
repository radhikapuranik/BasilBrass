"use client";

import { useRef } from "react";
import { revealChildren, revealLines, useMotion } from "./motion";

/** Wraps a page header: the h1 slides up line by line, the rest fades in. Text is never changed. */
export function LineReveal({ children, className, style }: { children: React.ReactNode; className?: string; style?: React.CSSProperties }) {
  const ref = useRef<HTMLElement>(null);
  useMotion(ref, (lib, el) => {
    revealLines(lib, el.querySelector("h1"));
    revealChildren(lib, el, { y: 8, delay: 0.2 });
  });
  return (
    <header ref={ref} className={className} style={style}>
      {children}
    </header>
  );
}
