"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { IconMenu, IconPlay, IconX, Logo } from "./icons";
import { ThemeToggle } from "./ThemeToggle";

const LINKS: [string, string][] = [
  ["/", "Upload"],
  ["/events", "Events"],
  ["/how-it-works", "How it works"],
  ["/api-docs", "API"],
  ["/about", "About"],
];

export function Header() {
  const path = usePathname() ?? "/";
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const isActive = (href: string) => (href === "/" ? path === "/" : path.startsWith(href));

  function startTour() {
    setOpen(false);
    if (path === "/") window.dispatchEvent(new Event("bb-tour"));
    else router.push("/?tour=1");
  }

  return (
    <header className="topbar">
      <div className="shell">
        <Link href="/" className="brand" aria-label="Basil and Brass RSVP Desk, home">
          <Logo />
          <span className="brand-name">
            Basil &amp; Brass<span className="dot">·</span>
            <span className="desk">RSVP Desk</span>
          </span>
        </Link>
        <nav className="nav" aria-label="Main">
          <div className="nav-links">
            {LINKS.map(([href, label]) => (
              <Link key={href} href={href} aria-current={isActive(href) ? "page" : undefined}>
                {label}
              </Link>
            ))}
          </div>
          <button type="button" className="navbtn nav-links" onClick={startTour} style={{ alignItems: "center", gap: 6 }}>
            <IconPlay size={16} /> How this works
          </button>
          <ThemeToggle />
          <button type="button" className="icon-btn menu-btn" aria-expanded={open} aria-controls="mobile-nav" aria-label={open ? "Close menu" : "Open menu"} onClick={() => setOpen((o) => !o)} style={{ marginLeft: 6 }}>
            {open ? <IconX size={18} /> : <IconMenu size={18} />}
          </button>
        </nav>
      </div>
      {open && (
        <div className="shell">
          <nav id="mobile-nav" className="mobile-nav" aria-label="Mobile">
            {LINKS.map(([href, label]) => (
              <Link key={href} href={href} aria-current={isActive(href) ? "page" : undefined} onClick={() => setOpen(false)}>
                {label}
              </Link>
            ))}
            <button type="button" className="btn secondary" onClick={startTour} style={{ marginTop: 8 }}>
              <IconPlay size={16} /> How this works (30-second tour)
            </button>
          </nav>
        </div>
      )}
    </header>
  );
}
