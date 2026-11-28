import type { Metadata, Viewport } from "next";
import { Fraunces, Inter } from "next/font/google";
import Link from "next/link";
import "./globals.css";

const sans = Inter({ variable: "--font-sans", subsets: ["latin"] });
const serif = Fraunces({ variable: "--font-serif", subsets: ["latin"], weight: ["500", "600"] });

export const metadata: Metadata = {
  title: "Basil & Brass RSVP Desk",
  description: "Upload one guest list, get a reliable headcount and dietary summary. No chasing.",
};
export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className={`${sans.variable} ${serif.variable}`}>
        <header className="topbar">
          <div className="shell">
            <Link href="/" className="brand" aria-label="Basil & Brass RSVP Desk home">
              <span className="brand-mark" aria-hidden>
                B
              </span>
              <span>
                Basil &amp; Brass
                <small>RSVP Desk</small>
              </span>
            </Link>
            <nav className="links" aria-label="Main">
              <Link href="/">Upload</Link>
              <Link href="/events">Events</Link>
              <Link href="/about">How it works</Link>
              <Link href="/api-docs">API</Link>
            </nav>
          </div>
        </header>
        <main>
          <div className="shell">{children}</div>
        </main>
        <footer className="foot">
          <div className="shell spread">
            <span>Basil &amp; Brass Events, Pune · The system talks only to guests and the host. It never contacts the caterer.</span>
            <a href="https://github.com/radhikapuranik/BasilBrass">Source on GitHub</a>
          </div>
        </footer>
      </body>
    </html>
  );
}
