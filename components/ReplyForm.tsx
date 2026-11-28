"use client";

import { useState } from "react";

export function ReplyForm({ token }: { token: string }) {
  const [text, setText] = useState("");
  const [state, setState] = useState<"idle" | "busy" | "done" | "error" | "closed">("idle");
  const [msg, setMsg] = useState("");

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
      <div className="alert ok" role="status">
        <b>Thank you!</b> Your answer has been received. If we need anything else, we&apos;ll email you once.
      </div>
    );
  if (state === "closed")
    return (
      <div className="alert warn">
        <b>RSVP closed.</b> Sorry, the reply window has just ended.
      </div>
    );
  return (
    <form onSubmit={submit} className="stack">
      <div>
        <label htmlFor="reply">Your answer</label>
        <textarea id="reply" value={text} onChange={(e) => setText(e.target.value)} maxLength={5000} placeholder='For example: "Yes, coming with my wife. I am vegetarian."' required />
      </div>
      {state === "error" && <div className="alert error small">{msg}</div>}
      <button className="btn" type="submit" disabled={state === "busy" || !text.trim()}>
        {state === "busy" ? "Sending…" : "Send my answer"}
      </button>
    </form>
  );
}
