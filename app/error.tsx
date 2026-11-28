"use client";

import Link from "next/link";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="card" style={{ maxWidth: 560, margin: "40px auto" }}>
      <h1>Something went wrong</h1>
      <p className="muted">This page hit a problem. Nothing you did caused it, and no emails were affected.</p>
      <div className="row">
        <button className="btn" onClick={() => reset()}>
          Try again
        </button>
        <Link className="btn ghost" href="/">
          Go to the upload page
        </Link>
      </div>
    </div>
  );
}
