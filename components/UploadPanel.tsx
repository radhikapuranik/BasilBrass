"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { IconAlert, IconArrowRight, IconDownload, IconShield, IconSheet, IconUpload } from "./ui/icons";
import { friendlyProblem, istDateTime, relTime } from "./ui/logic";
import { loadGsap, prefersReducedMotion } from "./ui/motion";
import { Term } from "./ui/Term";

const MAX = 5 * 1024 * 1024;
const NOT_SENT = /No emails have been sent/;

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
  const resultRef = useRef<HTMLDivElement>(null);
  const zone = useRef<HTMLDivElement>(null);
  const [over, setOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [result, setResult] = useState<Result | null>(null);

  useEffect(() => {
    if (!result || !resultRef.current) return;
    resultRef.current.focus({ preventScroll: true });
    resultRef.current.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth", block: "nearest" });
    if (prefersReducedMotion()) return;
    void loadGsap().then(({ gsap }) => {
      const el = resultRef.current;
      if (!el) return;
      gsap.fromTo(el, { autoAlpha: 0, y: 10 }, { autoAlpha: 1, y: 0, duration: 0.45 });
      const path = el.querySelector<SVGPathElement>(".draw");
      if (path) {
        const len = path.getTotalLength();
        gsap.fromTo(path, { strokeDasharray: len, strokeDashoffset: len }, { strokeDashoffset: 0, duration: 0.6, delay: 0.15, ease: "power2.out" });
      }
    });
  }, [result]);

  async function send(f: File) {
    setFile(f);
    setResult(null);
    if (f.size > MAX) {
      setResult({ ok: false, errors: [`The file is too large (${(f.size / 1024 / 1024).toFixed(1)} MB). The limit is 5 MB.`] });
      return;
    }
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append("file", f);
      const res = await fetch("/api/events", { method: "POST", body: fd });
      const json = (await res.json().catch(() => null)) as Result | null;
      setResult(json ?? { ok: false, errors: ["The server sent an unexpected answer. Please try again."] });
    } catch {
      setResult({ ok: false, errors: ["We couldn't reach the server. Check your connection and try again."] });
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  const problems = (result?.errors ?? []).filter((e) => !NOT_SENT.test(e));

  return (
    <section className="stack" aria-labelledby="upload-title">
      <div className="spread">
        <div>
          <div className="eyebrow">Start here</div>
          <h2 id="upload-title" style={{ margin: 0 }}>
            Upload your guest list
          </h2>
        </div>
        <div className="row" data-tour="template">
          <a className="btn secondary sm" href="/template.xlsx" download>
            <IconDownload size={16} /> Download the template
          </a>
          <a className="btn ghost sm" href="/samples/demo_10_guests_capacity_8.xlsx" download>
            <IconSheet size={16} /> Sample: 10 guests, 8 seats
          </a>
        </div>
      </div>

      <div
        ref={zone}
        data-tour="upload"
        className={`drop${over ? " over" : ""}${busy ? " busy" : ""}`}
        role="button"
        tabIndex={0}
        aria-busy={busy}
        aria-describedby="drop-help"
        aria-label="Upload the guest list Excel file. Press Enter to choose a file."
        onClick={() => !busy && input.current?.click()}
        onKeyDown={(e) => {
          if (!busy && (e.key === "Enter" || e.key === " ")) {
            e.preventDefault();
            input.current?.click();
          }
        }}
        onDragOver={(e) => {
          e.preventDefault();
          if (!over) setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          const f = e.dataTransfer.files?.[0];
          if (f && !busy) void send(f);
        }}
      >
        <span className="drop-icon">
          <IconUpload size={28} />
        </span>
        <strong>{busy ? `Checking ${file?.name ?? "your file"}…` : over ? "Drop it here" : "Drag your Excel file here, or click to choose"}</strong>
        {busy ? (
          <>
            <div className="progress" aria-hidden>
              <span />
            </div>
            <span className="muted small">If the file is fine, we&apos;ll send the invitations right away.</span>
          </>
        ) : (
          <span id="drop-help" className="muted small">
            One .xlsx or .xls file for one event, up to 5 MB. Two sheets: <b>Guests</b> and <b>Event</b>.
          </span>
        )}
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
      <p className="muted small" style={{ margin: 0, display: "flex", gap: 8, alignItems: "center" }}>
        <IconShield size={16} /> Nothing is sent until the whole file checks out. Guests only ever hear from us about this event.
      </p>

      <div ref={resultRef} tabIndex={-1} style={{ outline: "none" }} aria-live="polite">
        {result && !result.ok && (
          <div className="result bad" role="alert">
            <div className="result-head">
              <span className="result-badge">
                <IconAlert size={22} />
              </span>
              <div>
                <h3 style={{ margin: 0 }}>
                  {problems.length === 1 ? "One thing to fix in this file" : `${problems.length} things to fix in this file`}
                </h3>
                <p className="muted small" style={{ margin: "4px 0 0" }}>
                  {file?.name ? <span className="mono">{file.name}</span> : "Your file"} wasn&apos;t used. Fix these, save, and upload again.
                </p>
              </div>
            </div>
            <ul className="problems">
              {problems.map((e, i) => {
                const p = friendlyProblem(e);
                return (
                  <li className="problem" key={i}>
                    <span className="where">{p.where}</span>
                    <span>
                      <span style={{ display: "block", fontWeight: 500 }}>{p.text}</span>
                      <span className="fix">{p.fix}</span>
                    </span>
                  </li>
                );
              })}
            </ul>
            <div className="nothing-sent">
              <IconShield size={20} /> Nothing was sent to any guest.
            </div>
            {result.host_notified && <p className="muted small" style={{ margin: "10px 0 0" }}>We also emailed the host this list of problems.</p>}
            {!!result.warnings?.length && (
              <ul className="warn-list">
                {result.warnings.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            )}
            <div className="row" style={{ marginTop: 16 }}>
              <a className="btn secondary sm" href="/template.xlsx" download>
                <IconDownload size={16} /> Download the template
              </a>
              <button type="button" className="btn sm" onClick={() => input.current?.click()}>
                <IconUpload size={16} /> Upload a fixed file
              </button>
            </div>
          </div>
        )}

        {result?.ok && (
          <div className="result ok" role="status">
            <div className="result-head">
              <span className="result-badge">
                <svg width="26" height="26" viewBox="0 0 24 24" aria-hidden>
                  <path className="draw" d="m5 12.5 4.5 4.5L19 7.5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </span>
              <div>
                <h3 style={{ margin: 0 }}>
                  {result.event_id}: {result.invites_sent} invitation{result.invites_sent === 1 ? "" : "s"} on the way
                </h3>
                <p style={{ margin: "6px 0 0" }}>
                  {result.guests} guest{result.guests === 1 ? "" : "s"} on the list. The <Term k="window">RSVP window</Term> closes{" "}
                  <b>{result.closes_at ? `${istDateTime(result.closes_at)} (${relTime(Date.parse(result.closes_at) - Date.now())})` : "—"}</b>. Then you get the Final headcount email.
                </p>
              </div>
            </div>
            {!!result.warnings?.length && (
              <ul className="warn-list">
                {result.warnings.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            )}
            <div className="row" style={{ marginTop: 16 }}>
              <Link className="btn" href={`/events/${result.run_id}`}>
                Open the event dashboard <IconArrowRight size={16} />
              </Link>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
