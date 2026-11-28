"use client";

export default function GlobalError({ reset }: { error: Error; reset: () => void }) {
  return (
    <html lang="en">
      <body style={{ fontFamily: "system-ui, sans-serif", padding: 40, background: "#f7f5f0", color: "#1f2a24" }}>
        <h1>Something went wrong</h1>
        <p>Please try again in a moment.</p>
        <button onClick={() => reset()} style={{ padding: "8px 16px" }}>
          Try again
        </button>
      </body>
    </html>
  );
}
