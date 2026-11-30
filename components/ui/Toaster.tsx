"use client";

import { useEffect, useRef, useState } from "react";
import { IconAlert, IconCheck, IconInfo } from "./icons";
import { loadGsap, prefersReducedMotion } from "./motion";

type Kind = "ok" | "info" | "error";
interface T {
  id: number;
  text: string;
  kind: Kind;
}

/** Show a short toast from anywhere: toast("Reply read as: Coming +1"). */
export function toast(text: string, kind: Kind = "ok") {
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("bb-toast", { detail: { text, kind } }));
}

export function Toaster() {
  const [items, setItems] = useState<T[]>([]);
  const seq = useRef(0);
  useEffect(() => {
    const on = (e: Event) => {
      const d = (e as CustomEvent<{ text: string; kind: Kind }>).detail;
      const id = ++seq.current;
      setItems((l) => [...l.slice(-2), { id, ...d }]);
      setTimeout(() => setItems((l) => l.filter((x) => x.id !== id)), d.kind === "error" ? 9000 : 6000);
    };
    window.addEventListener("bb-toast", on);
    return () => window.removeEventListener("bb-toast", on);
  }, []);
  return (
    <div className="toasts" aria-live="polite" aria-atomic="false">
      {items.map((t) => (
        <ToastItem key={t.id} t={t} onClose={() => setItems((l) => l.filter((x) => x.id !== t.id))} />
      ))}
    </div>
  );
}

function ToastItem({ t, onClose }: { t: T; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (prefersReducedMotion() || !ref.current) return;
    void loadGsap().then(({ gsap }) => ref.current && gsap.from(ref.current, { y: 16, autoAlpha: 0, duration: 0.4 }));
  }, []);
  const Icon = t.kind === "error" ? IconAlert : t.kind === "info" ? IconInfo : IconCheck;
  return (
    <div ref={ref} className={`toast ${t.kind}`} role={t.kind === "error" ? "alert" : "status"}>
      <Icon size={20} />
      <span>{t.text}</span>
      <button type="button" onClick={onClose} aria-label="Dismiss">
        ×
      </button>
    </div>
  );
}
