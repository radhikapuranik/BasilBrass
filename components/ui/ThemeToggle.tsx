"use client";

import { useEffect, useState } from "react";
import { IconMoon, IconSun } from "./icons";

type Mode = "light" | "dark";

function current(): Mode {
  const set = document.documentElement.dataset.theme;
  if (set === "light" || set === "dark") return set;
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

/** Follows the system by default; a click pins light or dark (remembered when storage is available). */
export function ThemeToggle() {
  const [mode, setMode] = useState<Mode | null>(null);
  useEffect(() => setMode(current()), []);
  function flip() {
    const next: Mode = current() === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem("bb-theme", next);
    } catch {}
    setMode(next);
  }
  return (
    <button type="button" className="icon-btn" onClick={flip} aria-label={mode === "dark" ? "Switch to light mode" : "Switch to dark mode"} title="Light / dark">
      {mode === "dark" ? <IconSun size={18} /> : <IconMoon size={18} />}
    </button>
  );
}
