"use client";

import { useState } from "react";
import { IconChat, IconClock, IconFlag } from "../ui/icons";
import { understood } from "../ui/logic";
import { Term } from "../ui/Term";
import { toast } from "../ui/Toaster";
import { Reading } from "./GuestTable";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any;

const EXAMPLES = ["yes with my wife", "maybe, let me check", "yess +1", "leave me alone", "can't make it", "Coming with my husband and two kids, all veg"];

/** Demo-only controls. Every action goes through the same public API as a real reply or tick. */
export function DemoPanel({ runId, guests, final, onDone }: { runId: string; guests: Any[]; final: boolean; onDone: () => Promise<void> }) {
  const [guestId, setGuestId] = useState(guests[0]?.guest_id ?? "");
  const [text, setText] = useState("");
  const [minutes, setMinutes] = useState(15);
  const [busy, setBusy] = useState<string | null>(null);
  const [out, setOut] = useState<Any>(null);

  async function call(kind: string, url: string, body: unknown) {
    setBusy(kind);
    setOut(null);
    try {
      const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      const j = await res.json();
      setOut({ kind, ...j });
      if (j.ok === false) toast((j.errors ?? ["That didn't work."]).join(" "), "error");
      else if (kind === "reply") {
        if (j.ignored_reason) toast(`Reply from ${j.guest_id ?? guestId} was ignored: ${j.effect ?? j.ignored_reason}`, "info");
        else toast(`Reply from ${j.guest_id} read as: ${j.parsed ? understood(j.parsed) : j.effect}`);
        setText("");
      } else if (kind === "ff") toast(`Moved this event's clock forward ${minutes} min. Anything that was due has now happened.`);
      else if (kind === "close") toast("RSVP closed. The Final headcount was sent to the host.");
      await onDone();
    } catch {
      toast("Couldn't reach the server. Please try again.", "error");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="stack">
      <div className="notice info small" style={{ display: "flex", gap: 10, alignItems: "flex-start" }}>
        <span className="chip demo">Demo</span>
        <span>
          These <Term k="demo">demo controls</Term> let you try the whole flow in two minutes. They use the same public API and the same rules as real email replies. Only this
          event is affected.
        </span>
      </div>
      <div className="grid grid-2">
        <section className="card demo-panel stack" aria-labelledby="sim-title">
          <div>
            <span className="chip demo">Demo</span>
            <h3 id="sim-title" className="row" style={{ marginTop: 10, gap: 8 }}>
              <IconChat size={18} /> Simulate a guest reply
            </h3>
            <p className="muted small" style={{ margin: 0 }}>
              Type what a guest might write back. We read it exactly like a real email.
            </p>
          </div>
          <div>
            <label htmlFor="demo-guest">Guest</label>
            <select id="demo-guest" value={guestId} onChange={(e) => setGuestId(e.target.value)}>
              {guests.map((g) => (
                <option key={g.guest_id} value={g.guest_id}>
                  {g.guest_id} · {g.name}
                  {g.is_vip ? " (VIP)" : ""}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="demo-text">Their reply, in their own words</label>
            <textarea id="demo-text" value={text} onChange={(e) => setText(e.target.value)} placeholder='e.g. "yes, will bring my wife. I am veg"' />
            <div className="examples" style={{ marginTop: 8 }} aria-label="Example replies">
              {EXAMPLES.map((s) => (
                <button key={s} className="btn secondary xs" type="button" onClick={() => setText(s)}>
                  {s}
                </button>
              ))}
            </div>
          </div>
          <button className="btn" disabled={!!busy || !text.trim() || !guestId || final} onClick={() => call("reply", `/api/events/${runId}/replies`, { guest_id: guestId, text })}>
            {busy === "reply" ? "Reading the reply…" : final ? "RSVP is closed" : "Send this reply"}
          </button>
          {out?.kind === "reply" && out.parsed && (
            <div aria-live="polite">
              <p className="small" style={{ margin: "0 0 6px" }}>
                <b>{out.guest_id}</b>: {out.effect}
              </p>
              <Reading r={{ parsed: out.parsed, parser: out.parser, effect: out.emails?.length ? `Emails sent: ${out.emails.map((e: Any) => e.subject).join("; ")}` : null }} />
            </div>
          )}
        </section>

        <section className="card demo-panel stack" aria-labelledby="clock-title">
          <div>
            <span className="chip demo">Demo</span>
            <h3 id="clock-title" className="row" style={{ marginTop: 10, gap: 8 }}>
              <IconClock size={18} /> Move this event&apos;s clock
            </h3>
            <p className="muted small" style={{ margin: 0 }}>
              Skip ahead to see reminders and the close happen in order, without waiting. Other events keep real time.
            </p>
          </div>
          <div>
            <label htmlFor="demo-min">Minutes to skip</label>
            <div className="row" style={{ flexWrap: "nowrap" }}>
              <input id="demo-min" type="number" min={1} value={minutes} onChange={(e) => setMinutes(Number(e.target.value))} style={{ maxWidth: 120 }} />
              <button className="btn secondary" disabled={!!busy || final || !(minutes > 0)} onClick={() => call("ff", `/api/events/${runId}/fast-forward`, { minutes })}>
                {busy === "ff" ? "Moving…" : `Fast-forward ${minutes} min`}
              </button>
            </div>
          </div>
          <hr style={{ margin: "4px 0" }} />
          <div>
            <h3 className="row" style={{ gap: 8 }}>
              <IconFlag size={18} /> Close the RSVP now
            </h3>
            <p className="muted small">Ends the window immediately: sends any VIP escalations, then the one Final headcount email to the host.</p>
            <button className="btn danger" disabled={!!busy || final} onClick={() => call("close", `/api/events/${runId}/close-now`, {})}>
              {busy === "close" ? "Closing…" : final ? "Already closed" : "Close RSVP now and send the final report"}
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
