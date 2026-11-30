"use client";

import { useState } from "react";
import { IconCheck, IconCopy, IconDownload, IconStar } from "../ui/icons";
import { istDateTime } from "../ui/logic";
import { Term } from "../ui/Term";
import { toast } from "../ui/Toaster";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any;

export function CopyButton({ text, label = "Copy", className = "btn secondary xs" }: { text: string; label?: string; className?: string }) {
  const [done, setDone] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setDone(true);
      setTimeout(() => setDone(false), 1600);
    } catch {
      toast("Couldn't copy automatically. Select the text and copy it by hand.", "error");
    }
  }
  return (
    <button type="button" className={className} onClick={copy} aria-live="polite">
      {done ? <IconCheck size={14} /> : <IconCopy size={14} />} {done ? "Copied" : label}
    </button>
  );
}

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** The Final headcount as a printed ticket. The text is shown exactly as sent (never animated or reformatted). */
export function Report({ report }: { report: Any }) {
  if (!report) return <div className="skeleton" style={{ height: 240 }} />;
  const full = `Subject: ${report.subject}\n\n${report.body}\n`;
  return (
    <div className="receipt-wrap">
      <div>
        <div className="receipt" data-testid="final-report">
          <div className="receipt-top">
            <div>
              <div className="tiny muted">
                {report.final ? "Sent" : "Preview"} · to {report.to}
              </div>
              <div className="subj">{report.subject}</div>
            </div>
            <span className={`chip ${report.final ? "st-ATTENDING" : "st-CLARIFYING"}`}>{report.final ? <><IconCheck size={14} /> Sent to host</> : "Preview, updates live"}</span>
          </div>
          <pre>{report.body}</pre>
        </div>
        <div className="receipt-actions">
          <CopyButton text={report.body} label="Copy report" />
          <button type="button" className="btn secondary xs" onClick={() => download(`${report.event_id}-final-headcount.txt`, full)}>
            <IconDownload size={14} /> Download .txt
          </button>
        </div>
        {!report.final && (
          <p className="muted small" style={{ marginTop: 12 }}>
            This is exactly what the host will receive if the window closed right now. It&apos;s sent once, at {istDateTime(report.closes_at)}.
          </p>
        )}
        {report.final && <p className="muted small" style={{ marginTop: 12 }}>Sent once, at {istDateTime(report.finalized_at)}. It never changes after that.</p>}
      </div>
      <div className="card">
        <div className="card-head">
          <h3 className="row" style={{ gap: 8 }}>
            <IconStar size={18} /> <Term k="escalation">Escalations</Term>
          </h3>
          <span className="muted small">VIPs with no reply</span>
        </div>
        {report.escalations.length === 0 && (
          <p className="muted small" style={{ margin: 0 }}>
            None{report.final ? "." : " so far."} Every <Term k="vip">VIP</Term> has answered{report.final ? "" : " (or there's still time)"}.
          </p>
        )}
        <div className="stack-sm">
          {report.escalations.map((e: Any, i: number) => (
            <details key={i} className="mail" style={{ border: "1px solid var(--line)", borderRadius: 12 }}>
              <summary style={{ gridTemplateColumns: "1fr" }}>
                <span className="subj mono">{e.subject}</span>
              </summary>
              <div className="body" style={{ paddingLeft: 16 }}>
                <pre>{e.body}</pre>
              </div>
            </details>
          ))}
        </div>
        {!report.final && <p className="muted small" style={{ margin: "12px 0 0" }}>Escalations go to the host at the close, just before the Final headcount.</p>}
      </div>
    </div>
  );
}
