"use client";

import Link from "next/link";
import { IconAlert } from "@/components/ui/icons";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="shell page">
      <div className="card empty" style={{ maxWidth: 560, margin: "24px auto" }} role="alert">
        <div className="art">
          <IconAlert size={32} />
        </div>
        <h1 style={{ fontSize: 30 }}>Something went wrong on this page</h1>
        <p className="muted">Nothing you did caused it, and no emails were affected. Scheduled reminders and the Final headcount keep running.</p>
        <div className="row" style={{ justifyContent: "center" }}>
          <button className="btn" onClick={() => reset()}>
            Try again
          </button>
          <Link className="btn secondary" href="/">
            Go to the upload page
          </Link>
        </div>
      </div>
    </div>
  );
}
