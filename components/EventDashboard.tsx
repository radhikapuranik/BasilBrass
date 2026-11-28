"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { StatusChip } from "./StatusChip";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any;

const ist = (iso: string | null | undefined, withDate = false) =>
  iso
    ? new Date(iso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", ...(withDate ? { dateStyle: "medium" } : {}), timeStyle: withDate ? "short" : "medium" } as Intl.DateTimeFormatOptions) + " IST"
    : "—";

function fmtLeft(ms: number) {
  if (ms <= 0) return "closed";
  const s = Math.floor(ms / 1000);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return `${h ? `${h}h ` : ""}${m}m ${String(sec).padStart(2, "0")}s`;
}

const TYPE_LABEL: Record<string, string> = {
  INVITE: "Invite",
  REMINDER: "Reminder",
  CLARIFICATION: "Clarification",
  WAITLIST: "Waitlist notice",
  SEAT_CONFIRMED: "Seat confirmed",
  HOST_PROBLEMS: "Problems (host)",
  ESCALATION: "Escalation (host)",
  FINAL: "Final headcount (host)",
};
const STATUS_NOTE: Record<string, string> = {
  sent: "Sent",
  test_address: "Recorded (test address, not delivered)",
  suppressed: "Recorded only",
  failed: "Failed",
  blocked: "Blocked",
  queued: "Queued",
};

export function EventDashboard({ runId }: { runId: string }) {
  const [view, setView] = useState<Any>(null);
  const [outbox, setOutbox] = useState<Any[]>([]);
  const [report, setReport] = useState<Any>(null);
  const [error, setError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [tab, setTab] = useState("guests");
  const [offset, setOffset] = useState(0);
  const [tickNow, setTickNow] = useState(Date.now());

  const load = useCallback(async () => {
    try {
      const v = await fetch(`/api/events/${runId}`, { cache: "no-store" });
      if (v.status === 404) {
        setNotFound(true);
        return;
      }
      const vj = await v.json();
      if (!vj.ok) throw new Error(vj.errors?.[0] ?? "Could not load");
      setView(vj);
      setOffset(Date.parse(vj.run.now) - Date.now());
      const [o, r] = await Promise.all([fetch(`/api/events/${runId}/outbox`, { cache: "no-store" }).then((x) => x.json()), fetch(`/api/events/${runId}/report`, { cache: "no-store" }).then((x) => x.json())]);
      if (o.ok) setOutbox(o.emails);
      if (r.ok) setReport(r);
      setError(null);
    } catch {
      setError("Couldn't refresh just now; retrying automatically.");
    }
  }, [runId]);

  useEffect(() => {
    void load();
    const poll = setInterval(load, 20_000);
    const clock = setInterval(() => setTickNow(Date.now()), 1000);
    return () => {
      clearInterval(poll);
      clearInterval(clock);
    };
  }, [load]);

  const closesIn = view?.run?.closes_at ? Date.parse(view.run.closes_at) - (tickNow + offset) : 0;
  useEffect(() => {
    if (view && view.run.status === "open" && closesIn <= 0 && closesIn > -5000) void load();
  }, [closesIn <= 0, view?.run?.status]); // eslint-disable-line react-hooks/exhaustive-deps

  if (notFound)
    return (
      <div className="card">
        <h1>Event not found</h1>
        <p>We couldn&apos;t find this event. It may have been mistyped.</p>
        <Link className="btn" href="/events">
          See all events
        </Link>
      </div>
    );
  if (!view)
    return (
      <div className="stack">
        <div className="skeleton" style={{ width: "40%", height: 30 }} />
        <div className="skeleton" style={{ height: 90 }} />
        <div className="skeleton" style={{ height: 300 }} />
        {error && <div className="notice">{error}</div>}
      </div>
    );

  const { run, counts, guests } = view;
  const final = run.status === "final";
  const pct = Math.min(100, Math.round((100 * counts.headcount) / Math.max(1, run.capacity)));

  return (
    <div className="stack">
      <div className="spread">
        <div>
          <div className="row">
            <span className="chip plain mono">{run.event_id}</span>
            {final ? <span className="chip ATTENDING">✓ Final</span> : <span className="chip CLARIFYING">● RSVP open</span>}
          </div>
          <h1 style={{ marginTop: 8 }}>{run.name}</h1>
          <div className="muted small">
            Host: {run.host_email} · Reminders every {run.reminder_gap_min} min · Window {run.window_min} min · File: {run.filename}
          </div>
        </div>
        <div className="card stat" style={{ minWidth: 220 }}>
          <div className="l">{final ? "Closed at" : "RSVP closes in"}</div>
          <div className="n">{final ? ist(run.finalized_at) : fmtLeft(closesIn)}</div>
          <div className="muted small">{final ? "Final email sent to host" : `at ${ist(run.closes_at)}`}</div>
          {run.clock_offset_min > 0 && <div className="small" style={{ color: "var(--brass)" }}>Demo clock: +{Math.round(run.clock_offset_min)} min</div>}
        </div>
      </div>

      {error && <div className="notice">{error}</div>}
      {!!run.warnings?.length && (
        <div className="alert warn small">
          <b>File warnings</b>
          <ul>{run.warnings.map((w: string, i: number) => <li key={i}>{w}</li>)}</ul>
        </div>
      )}

      <div className="card">
        <div className="spread">
          <h3 style={{ margin: 0 }}>
            Headcount {counts.headcount} of {run.capacity} seats
          </h3>
          <span className="muted small">{final ? "final" : "so far (updates as guests reply)"}</span>
        </div>
        <div className="bar" style={{ marginTop: 10 }} role="progressbar" aria-valuenow={counts.headcount} aria-valuemin={0} aria-valuemax={run.capacity}>
          <span style={{ width: `${pct}%` }} />
        </div>
        <div className="grid grid-4" style={{ marginTop: 14 }}>
          {(["ATTENDING", "WAITLISTED", "DECLINED", "NO_REPLY"] as const).map((s) => (
            <div key={s} className="stat" style={{ padding: 0 }}>
              <div className="n">{counts[s]}</div>
              <div className="l">
                <StatusChip status={s} />
              </div>
            </div>
          ))}
          {!final && (
            <div className="stat" style={{ padding: 0 }}>
              <div className="n">{counts.awaiting_clarification}</div>
              <div className="l">
                <StatusChip status="CLARIFYING" />
              </div>
            </div>
          )}
        </div>
      </div>

      <div>
        <div className="tabs" role="tablist">
          {[
            ["guests", `Guests (${guests.length})`],
            ["timeline", "Timeline"],
            ["outbox", `Outbox (${outbox.length})`],
            ["report", final ? "Final report" : "Report preview"],
            ["demo", "Demo controls"],
          ].map(([k, l]) => (
            <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>
              {l}
            </button>
          ))}
        </div>
        {tab === "guests" && <GuestTable guests={guests} final={final} />}
        {tab === "timeline" && <Timeline guests={guests} outbox={outbox} />}
        {tab === "outbox" && <Outbox emails={outbox} />}
        {tab === "report" && <Report report={report} />}
        {tab === "demo" && <DemoPanel runId={runId} guests={guests} final={final} onDone={load} />}
      </div>
    </div>
  );
}

function displayStatus(g: Any, final: boolean) {
  if (!final && g.state === "CLARIFYING") return "CLARIFYING";
  return g.final_status;
}

function GuestTable({ guests, final }: { guests: Any[]; final: boolean }) {
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th>ID</th>
            <th>Guest</th>
            <th>Status</th>
            <th>Party</th>
            <th className="hide-sm">Dietary</th>
            <th>Latest reply and how we read it</th>
          </tr>
        </thead>
        <tbody>
          {guests.map((g) => (
            <tr key={g.guest_id}>
              <td className="mono">{g.guest_id}</td>
              <td>
                <div>
                  {g.name} {g.is_vip && <span className="chip vip">★ VIP</span>}
                </div>
                <div className="muted small">{g.email}</div>
              </td>
              <td>
                <StatusChip status={displayStatus(g, final)} />
                {g.state === "YES" && g.seat_state === "WAITLISTED" && <div className="muted small">wants {g.requested_party_size}</div>}
              </td>
              <td>{g.party_size || (g.state === "YES" ? g.requested_party_size : 0)}</td>
              <td className="hide-sm small">
                {g.dietary.length ? g.dietary.map((d: Any, i: number) => <div key={i}>{d.who === "guest" ? "Guest" : "Plus-one"}: {d.category}</div>) : <span className="muted">—</span>}
              </td>
              <td className="small">
                {g.latest_reply ? (
                  <>
                    <div>“{g.latest_reply.text.slice(0, 160)}”</div>
                    {g.latest_reply.parsed && (
                      <div className="reading">
                        {g.latest_reply.parser === "ai" ? "AI" : g.latest_reply.parser === "rule" ? "Rules" : "Rules (AI unavailable)"}: {g.latest_reply.parsed.attending}
                        {g.latest_reply.parsed.plus_ones != null ? `, +${g.latest_reply.parsed.plus_ones}` : ""} · confidence {Math.round(g.latest_reply.parsed.confidence * 100)}% · {g.latest_reply.parsed.reason}
                      </div>
                    )}
                    {g.latest_reply.effect && <div className="reading">→ {g.latest_reply.effect}</div>}
                  </>
                ) : (
                  <span className="muted">No reply yet{g.reminders_sent ? ` · ${g.reminders_sent} reminder${g.reminders_sent > 1 ? "s" : ""} sent` : ""}</span>
                )}
                {g.notes.map((n: string, i: number) => (
                  <div key={i} className="reading" style={{ color: "var(--brass)" }}>
                    Note: {n}
                  </div>
                ))}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Timeline({ guests, outbox }: { guests: Any[]; outbox: Any[] }) {
  const items = useMemo(() => {
    const byUuid = new Map<string, string>();
    const list: { t: string; kind: string; text: string; sub?: string }[] = [];
    for (const e of outbox) list.push({ t: e.created_at, kind: "email", text: `${TYPE_LABEL[e.type] ?? e.type} → ${e.intended_to}`, sub: `${e.subject} · ${STATUS_NOTE[e.status] ?? e.status}` });
    for (const g of guests) {
      byUuid.set(g.guest_id, g.name);
      for (const r of g.replies)
        list.push({ t: r.received_at, kind: "reply", text: `Reply from ${g.guest_id} (${g.name}) via ${r.source}: “${(r.cleaned_text || r.raw_text).slice(0, 120)}”`, sub: r.ignored_reason ? `Ignored: ${r.ignored_reason}` : r.effect ?? "" });
    }
    return list.sort((a, b) => b.t.localeCompare(a.t));
  }, [guests, outbox]);
  if (!items.length) return <div className="card muted">Nothing has happened yet.</div>;
  return (
    <div className="card">
      <ul className="timeline">
        {items.map((i, k) => (
          <li key={k}>
            <span className="muted small">{ist(i.t)}</span>
            <span>
              <span className={`chip ${i.kind === "email" ? "plain" : "CLARIFYING"}`}>{i.kind === "email" ? "✉ Email" : "↩ Reply"}</span> {i.text}
              {i.sub && <div className="muted small">{i.sub}</div>}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Outbox({ emails }: { emails: Any[] }) {
  if (!emails.length) return <div className="card muted">No emails yet.</div>;
  return (
    <div>
      <p className="muted small" style={{ marginTop: 0 }}>
        Every email the system created, in order. In safe mode real emails go to the test inbox with an “Intended for” line; addresses like @example.com are recorded
        here only.
      </p>
      {[...emails].reverse().map((e) => (
        <details key={e.id} className="mail">
          <summary>
            <span className="chip plain">{TYPE_LABEL[e.type] ?? e.type}</span>
            <b>{e.subject}</b>
            <span className="muted small">
              to {e.intended_to} · {STATUS_NOTE[e.status] ?? e.status} · {ist(e.created_at)}
            </span>
          </summary>
          <div className="body">
            {e.to !== e.intended_to && <p className="small muted">Delivered to test inbox: {e.to}</p>}
            {e.error && <p className="small" style={{ color: "var(--red)" }}>{e.error}</p>}
            <pre className="report">{e.body}</pre>
          </div>
        </details>
      ))}
    </div>
  );
}

function Report({ report }: { report: Any }) {
  if (!report) return <div className="skeleton" style={{ height: 200 }} />;
  return (
    <div className="grid grid-2">
      <div className="card">
        <div className="spread">
          <h3 style={{ margin: 0 }}>{report.subject}</h3>
          <span className={`chip ${report.final ? "ATTENDING" : "CLARIFYING"}`}>{report.final ? "✓ Sent to host" : "Preview"}</span>
        </div>
        <p className="muted small">To: {report.to}</p>
        <pre className="report">{report.body}</pre>
      </div>
      <div className="card">
        <h3>Escalations (VIPs with no reply)</h3>
        {report.escalations.length === 0 && <p className="muted small">None{report.final ? "." : " so far."}</p>}
        {report.escalations.map((e: Any, i: number) => (
          <div key={i} style={{ marginBottom: 12 }}>
            <b className="small">{e.subject}</b>
            <pre className="report small" style={{ marginTop: 6 }}>
              {e.body}
            </pre>
          </div>
        ))}
        {!report.final && <p className="muted small">Escalations are sent at close, right before the final email.</p>}
      </div>
    </div>
  );
}

function DemoPanel({ runId, guests, final, onDone }: { runId: string; guests: Any[]; final: boolean; onDone: () => Promise<void> }) {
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
      setOut(await res.json());
      await onDone();
    } catch {
      setOut({ ok: false, errors: ["Could not reach the server."] });
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="grid grid-2">
      <div className="card stack">
        <h3>Simulate a guest reply</h3>
        <p className="muted small" style={{ margin: 0 }}>
          Goes through exactly the same reading pipeline as a real email reply.
        </p>
        <div>
          <label htmlFor="g">Guest</label>
          <select id="g" value={guestId} onChange={(e) => setGuestId(e.target.value)}>
            {guests.map((g) => (
              <option key={g.guest_id} value={g.guest_id}>
                {g.guest_id} · {g.name}
                {g.is_vip ? " (VIP)" : ""}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="t">Their reply, in their own words</label>
          <textarea id="t" value={text} onChange={(e) => setText(e.target.value)} placeholder='e.g. "yes, will bring my wife. I am veg"' />
        </div>
        <div className="row">
          {["yes with my wife", "maybe, let me check", "yess +1", "leave me alone", "can't make it"].map((s) => (
            <button key={s} className="btn ghost small" type="button" onClick={() => setText(s)} style={{ minHeight: 32, padding: "4px 10px", fontSize: 13 }}>
              {s}
            </button>
          ))}
        </div>
        <button className="btn" disabled={!!busy || !text.trim() || !guestId} onClick={() => call("reply", `/api/events/${runId}/replies`, { guest_id: guestId, text })}>
          {busy === "reply" ? "Reading the reply…" : "Send this reply"}
        </button>
      </div>
      <div className="card stack">
        <h3>Clock controls (this event only)</h3>
        <p className="muted small" style={{ margin: 0 }}>
          Move this event&apos;s clock forward to see reminders and the close happen, or close the RSVP now. Other events are not affected.
        </p>
        <div className="row">
          <input type="number" min={1} value={minutes} onChange={(e) => setMinutes(Number(e.target.value))} style={{ width: 110 }} aria-label="Minutes" />
          <button className="btn secondary" disabled={!!busy || final || !(minutes > 0)} onClick={() => call("ff", `/api/events/${runId}/fast-forward`, { minutes })}>
            {busy === "ff" ? "Moving…" : `Fast-forward ${minutes} min`}
          </button>
        </div>
        <button className="btn danger" disabled={!!busy || final} onClick={() => call("close", `/api/events/${runId}/close-now`, {})}>
          {busy === "close" ? "Closing…" : final ? "Already closed" : "Close RSVP now and send the final report"}
        </button>
        {out && (
          <div className={`alert ${out.ok === false ? "error" : "ok"} small`}>
            {out.ok === false && <div>{(out.errors ?? []).join(" ")}</div>}
            {out.decision && (
              <div>
                <b>{out.guest_id}</b>: {out.effect}
                {out.parsed && (
                  <div className="muted">
                    Read by {out.parser === "ai" ? "AI" : out.parser === "rule" ? "rules" : "rules (AI unavailable)"} as {out.parsed.attending}
                    {out.parsed.plus_ones != null ? ` +${out.parsed.plus_ones}` : ""} ({Math.round(out.parsed.confidence * 100)}%): {out.parsed.reason}
                  </div>
                )}
                {!!out.emails?.length && <div>Emails sent: {out.emails.map((e: Any) => e.subject).join("; ")}</div>}
              </div>
            )}
            {out.ignored_reason && <div>Ignored: {out.effect}</div>}
            {out.result && <div>Done. Status: {out.result.status}.</div>}
          </div>
        )}
      </div>
    </div>
  );
}
