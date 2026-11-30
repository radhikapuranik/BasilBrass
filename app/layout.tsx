import type { Metadata, Viewport } from "next";
import "@fontsource-variable/hanken-grotesk";
import "@fontsource-variable/bricolage-grotesque";
import "@fontsource-variable/jetbrains-mono";
import "./globals.css";
import { Header } from "@/components/ui/Header";
import { Interactions } from "@/components/ui/Interactions";
import { Toaster } from "@/components/ui/Toaster";

export const metadata: Metadata = {
  title: "Basil & Brass · RSVP Desk",
  description: "Upload your guest list. We email every guest, read their replies, chase the silent ones, and send you one headcount you can trust.",
};
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#eadcc6" },
    { media: "(prefers-color-scheme: dark)", color: "#1e1712" },
  ],
};

/* Runs before paint: apply a saved theme and enable reveal motion only when allowed (no flash, no layout shift). */
const BOOT = `try{var t=localStorage.getItem("bb-theme");if(t==="light"||t==="dark")document.documentElement.dataset.theme=t}catch(e){}try{if(!matchMedia("(prefers-reduced-motion: reduce)").matches)document.documentElement.classList.add("motion")}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-IN" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: BOOT }} />
      </head>
      <body>
        <a className="skip" href="#content">
          Skip to content
        </a>
        <Header />
        <main id="content">{children}</main>
        <footer className="foot plate">
          <div className="shell spread">
            <span>
              Basil &amp; Brass Events, Pune. The RSVP Desk only ever writes to your guests and to you. It never contacts the caterer.
            </span>
            <span className="row">
              <a href="/how-it-works">How it works</a>
              <span aria-hidden>·</span>
              <a href="/api-docs">API</a>
              <span aria-hidden>·</span>
              <a href="https://github.com/radhikapuranik/BasilBrass">Source on GitHub</a>
            </span>
          </div>
        </footer>
        <Toaster />
        <Interactions />
      </body>
    </html>
  );
}
