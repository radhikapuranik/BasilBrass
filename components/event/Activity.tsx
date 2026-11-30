"use client";

import { useEffect, useMemo, useRef } from "react";
import { IconChat } from "../ui/icons";
import { istDateTime } from "../ui/logic";
import { loadGsap, prefersReducedMotion } from "../ui/motion";
import { STATUS_NOTE, TYPE } from "./Outbox";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any;

interface Item {
  id: string;
  t: string;
  kind: "email" | "reply";
  type?: string;
  text: string;
  sub?: string;
}

/** Everything that happened, newest first. New items slide in; existing ones never move while reading. */
export function Activity({ guests, outbox }: { guests: Any[]; outbox: Any[] }) {
  const items = useMemo(() => {
    const list: Item[] = [];
    for (const e of outbox)
      list.push({ id: `e${e.id}`, t: e.created_at, kind: "email", type: e.type, text: `${TYPE[e.type]?.label ?? e.type} to ${e.intended_to}`, sub: `${e.subject} · ${STATUS_NOTE[e.status] ?? e.status}` });
    for (const g of guests)
      for (const r of g.replies)
        list.push({
          id: `r${r.id}`,
          t: r.received_at,
          kind: "reply",
          text: `${g.name} (${g.guest_id}) replied: “${(r.cleaned_text || r.raw_text).slice(0, 140)}”`,
          sub: r.ignored_reason ? `Ignored: ${r.ignored_reason}` : r.effect ?? "",
        });
    return list.sort((a, b) => b.t.localeCompare(a.t));
  }, [guests, outbox]);

  const ref = useRef<HTMLOListElement>(null);
  const seen = useRef<Set<string> | null>(null);
  useEffect(() => {
    const ids = new Set(items.map((i) => i.id));
    const before = seen.current;
    seen.current = ids;
    if (!before || prefersReducedMotion() || !ref.current) return;
    const fresh = items.filter((i) => !before.has(i.id)).map((i) => ref.current!.querySelector(`[data-id="${i.id}"]`)).filter(Boolean);
    if (fresh.length) void loadGsap().then(({ gsap }) => gsap.from(fresh, { autoAlpha: 0, x: -12, duration: 0.45, stagger: 0.05, clearProps: "all" }));
  }, [items]);

  if (!items.length) return <div className="card empty muted">Nothing has happened yet.</div>;
  return (
    <div className="card">
      <ol className="tl" ref={ref} aria-label="Activity, newest first">
        {items.map((i) => {
          const T = i.type ? TYPE[i.type] : null;
          const Icon = i.kind === "reply" ? IconChat : T?.Icon ?? IconChat;
          return (
            <li key={i.id} data-id={i.id}>
              <span className={`tdot${i.kind === "reply" ? " reply" : T?.host ? " host" : ""}`} aria-hidden>
                <Icon size={15} />
              </span>
              <span>
                <span className="tt" style={{ display: "block" }}>
                  {i.text}
                </span>
                {i.sub && (
                  <span className="ts" style={{ display: "block" }}>
                    {i.sub}
                  </span>
                )}
                <span className="ts" style={{ display: "block" }}>
                  {istDateTime(i.t)}
                </span>
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
