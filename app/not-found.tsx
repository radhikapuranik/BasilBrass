import Link from "next/link";

export default function NotFound() {
  return (
    <div className="card" style={{ maxWidth: 560, margin: "40px auto" }}>
      <h1>Page not found</h1>
      <p className="muted">We couldn&apos;t find that page. It may have moved, or the link may be mistyped.</p>
      <div className="row">
        <Link className="btn" href="/">
          Upload a guest list
        </Link>
        <Link className="btn ghost" href="/events">
          See events
        </Link>
      </div>
    </div>
  );
}
