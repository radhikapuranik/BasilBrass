"use client";

import Link from "next/link";
import { useRef, useState } from "react";

const MAX = 5 * 1024 * 1024;

interface Result {
  ok: boolean;
  run_id?: string;
  event_id?: string;
  guests?: number;
  invites_sent?: number;
  closes_at?: string;
  warnings?: string[];
  errors?: string[];
  host_notified?: boolean;
}

export function UploadPanel() {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [result, setResult] = useState<Result | null>(null);

  async function send(f: File) {
    setFile(f);
    setResult(null);
    if (f.size > MAX) {
      setResult({ ok: false, errors: [`The file is too large (${(f.size / 1024 / 1024).toFixed(1)} MB). The limit is 5 MB.`, "No emails have been sent to guests."] });
      return;
    }
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append("file", f);
      const res = await fetch("/api/events", { method: "POST", body: fd });
      const json = (await res.json().catch(() => null)) as Result | null;
      setResult(json ?? { ok: false, errors: ["The server sent an unexpected answer. Please try again.", "No emails have been sent to guests."] });
    } catch {
      setResult({ ok: false, errors: ["Could not reach the server. Check your connection and try again."] });
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  return (
    <section className="stack">
      <div
        className={`drop${over ? " over" : ""}`}
        role="button"
        tabIndex={0}
        aria-label="Upload the guest list Excel file"
        onClick={() => input.current?.click()}
        onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && input.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          const f = e.dataTransfer.files?.[0];
          if (f) void send(f);
        }}
      >
        <strong>{busy ? "Checking the file and sending invitations…" : "Drop your guest list here, or click to choose"}</strong>
        <span className="muted small">One Excel file (.xlsx or .xls) for one event, up to 5 MB.</span>
        <input
          ref={input}
          type="file"
          accept=".xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void send(f);
          }}
        />
      </div>
      <div className="row">
        <a className="btn secondary" href="/template.xlsx" download>
          ⬇ Download template
        </a>
        {file && !busy && <span className="small muted">Last file: {file.name}</span>}
      </div>

      {result && !result.ok && (
        <div className="alert error" role="alert">
          <h3>We couldn&apos;t use this file</h3>
          <ul>
            {(result.errors ?? []).filter((e) => !/No emails have been sent/.test(e)).map((e, i) => (
              <li key={i}>{e}</li>
            ))}
          </ul>
          <p style={{ margin: "10px 0 0", fontWeight: 600 }}>No emails were sent to guests.</p>
          {result.host_notified && <p className="small muted" style={{ margin: "4px 0 0" }}>The host was emailed this list of problems.</p>}
          {!!result.warnings?.length && (
            <>
              <p className="small" style={{ margin: "10px 0 0", fontWeight: 600 }}>Also note:</p>
              <ul className="small">{result.warnings.map((w, i) => <li key={i}>{w}</li>)}</ul>
            </>
          )}
        </div>
      )}

      {result?.ok && (
        <div className="alert ok" role="status">
          <h3>
            ✓ {result.event_id}: {result.invites_sent} invitation{result.invites_sent === 1 ? "" : "s"} sent
          </h3>
          <p style={{ margin: 0 }}>
            {result.guests} guests. The RSVP closes at{" "}
            <b>{result.closes_at ? new Date(result.closes_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" }) + " IST" : "—"}</b>.
          </p>
          {!!result.warnings?.length && (
            <ul className="small">{result.warnings.map((w, i) => <li key={i}>⚠ {w}</li>)}</ul>
          )}
          <p style={{ margin: "12px 0 0" }}>
            <Link className="btn" href={`/events/${result.run_id}`}>
              Open the event dashboard →
            </Link>
          </p>
        </div>
      )}
    </section>
  );
}
