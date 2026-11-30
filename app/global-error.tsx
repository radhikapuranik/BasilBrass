"use client";

export default function GlobalError({ reset }: { error: Error; reset: () => void }) {
  return (
    <html lang="en-IN">
      <body style={{ margin: 0, minHeight: "100vh", display: "grid", placeItems: "center", fontFamily: "system-ui, sans-serif", background: "#faf7f2", color: "#1b1a17", padding: 24 }}>
        <div style={{ maxWidth: 480, textAlign: "center" }}>
          <p style={{ letterSpacing: "0.12em", textTransform: "uppercase", fontSize: 12, color: "#86621f", fontWeight: 600 }}>Basil &amp; Brass · RSVP Desk</p>
          <h1 style={{ fontFamily: "Georgia, serif", fontWeight: 500 }}>Something went wrong</h1>
          <p style={{ color: "#6b665e" }}>Please try again in a moment. No emails were affected.</p>
          <button onClick={() => reset()} style={{ padding: "12px 22px", borderRadius: 999, border: 0, background: "#2f5d46", color: "#fff", fontWeight: 600, cursor: "pointer" }}>
            Try again
          </button>
        </div>
      </body>
    </html>
  );
}
