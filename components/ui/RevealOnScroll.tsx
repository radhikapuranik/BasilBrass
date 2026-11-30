"use client";

import { useRef } from "react";
import { revealOnScroll, useMotion } from "./motion";

/** Wraps server-rendered content and reveals its [data-reveal] children as they scroll into view. */
export function RevealOnScroll({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useMotion(ref, (lib, el) => revealOnScroll(lib, el));
  return <div ref={ref}>{children}</div>;
}
