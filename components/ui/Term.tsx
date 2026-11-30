"use client";

import { useEffect, useId, useRef, useState } from "react";
import { GLOSSARY, type GlossaryKey } from "./glossary";

/**
 * A glossary term with a tooltip. Works with mouse (hover), keyboard (focus) and touch (tap).
 * Escape closes it. The definition is also exposed to screen readers via aria-describedby.
 */
export function Term({ k, children, place }: { k: GlossaryKey; children?: React.ReactNode; place?: "below" | "left" | "right" }) {
  const g = GLOSSARY[k];
  const id = useId();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    const onDown = (e: PointerEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [open]);

  return (
    <span className="term" ref={ref} onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)}>
      <button type="button" className="term-btn" aria-describedby={id} onFocus={() => setOpen(true)} onBlur={() => setOpen(false)} onClick={() => setOpen((o) => !o)}>
        {children ?? g.term}
      </button>
      <span role="tooltip" id={id} className={`tip${place ? ` ${place}` : ""}`} hidden={!open}>
        <b>{g.term}</b>
        {g.text}
      </span>
    </span>
  );
}
