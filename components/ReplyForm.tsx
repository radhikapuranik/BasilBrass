"use client";

import { useEffect, useRef, useState } from "react";
import { IconHourglass, IconSend } from "./ui/icons";
import { loadGsap, prefersReducedMotion } from "./ui/motion";

const EXAMPLES = ["Yes, I'll be there!", "Yes, coming with my wife. We're both vegetarian.", "Sorry, I can't make it."];

/** Posts to /api/r/{token} (unchanged). Shows a friendly thank-you or an "RSVP closed" state. */
export function ReplyForm({ token }: { token: string }) {
  const [text, setText] = useState("");
  const [state, setState] = useState<"idle" | "busy" | "done" | "error" | "closed">("idle");
  const [msg, setMsg] = useState("");
  const done = useRef<HTMLDivElement>(null);
  const area = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (state !== "done" || !done.current) return;
    done.current.focus();
    if (prefersReducedMotion()) return;
    void loadGsap().then(({ gsap }) => {
      const el = done.current;
      if (!el) return;
      const path = el.querySelector<SVGPathElement>("path");
      const len = path?.getTotalLength() ?? 40;
      gsap.fromTo(el.querySelector("circle"), { scale: 0.6, transformOrigin: "50% 50%" }, { scale: 1, duration: 0.5, ease: "back.out(2)" });
      if (path) gsap.fromTo(path, { strokeDasharray: len, strokeDashoffset: len }, { strokeDashoffset: 0, duration: 0.55, delay: 0.2 });
      gsap.from(el.querySelectorAll("h2, p"), { autoAlpha: 0, y: 8, duration: 0.45, stagger: 0.08, delay: 0.25 });
    });
  }, [state]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    setState("busy");
    try {
      const res = await fetch(`/api/r/${token}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text }) });
      const j = await res.json().catch(() => ({}));
      if (j.ok) setState("done");
      else if (j.closed) setState("closed");
      else {
        setState("error");
        setMsg(j.errors?.[0] ?? "Something went wrong. Please try again.");
      }
    } catch {
      setState("error");
      setMsg("We couldn't reach the server. Please check your connection and try again.");
    }
  }

  if (state === "done")
    return (
      <div className="thanks" ref={done} tabIndex={-1} role="status" style={{ outline: "none" }}>
        <svg className="check-draw" viewBox="0 0 72 72" aria-hidden>
          <circle cx="36" cy="36" r="34" />
          <path d="M22 37.5 31.5 47 50 27" />
        </svg>
        <h2 style={{ fontSize: 24, margin: 0 }}>Thank you, we&apos;ve got it!</h2>
        <p className="muted" style={{ margin: 0, maxWidth: 380 }}>
          Your answer is with the host. If anything is unclear, we&apos;ll email you one short question. Otherwise, there&apos;s nothing else to do.
        </p>
      </div>
    );
  if (state === "closed")
    return (
      <div className="thanks" role="status">
        <IconHourglass size={32} />
        <h2 style={{ fontSize: 22, margin: 0 }}>RSVP closed</h2>
        <p className="muted" style={{ margin: 0 }}>Sorry, the reply window has just ended.</p>
      </div>
    );
  return (
    <form onSubmit={submit} className="stack-sm" style={{ gap: 12 }}>
      <div>
        <label htmlFor="reply">Your answer</label>
        <textarea
          ref={area}
          id="reply"
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={5000}
          placeholder='For example: "Yes, coming with my wife. I am vegetarian."'
          required
          aria-describedby="reply-hint"
          style={{ minHeight: 130, fontSize: 16 }}
        />
        <div id="reply-hint" className="hint">
          Tap an example to start, then edit it.
        </div>
        <div className="examples" style={{ marginTop: 8 }}>
          {EXAMPLES.map((s) => (
            <button
              key={s}
              type="button"
              className="btn secondary xs"
              onClick={() => {
                setText(s);
                area.current?.focus();
              }}
            >
              {s}
            </button>
          ))}
        </div>
      </div>
      {state === "error" && (
        <div className="notice error small" role="alert">
          {msg}
        </div>
      )}
      <button className="btn" type="submit" disabled={state === "busy" || !text.trim()} style={{ width: "100%" }}>
        <IconSend size={18} /> {state === "busy" ? "Sending…" : "Send my answer"}
      </button>
    </form>
  );
}
