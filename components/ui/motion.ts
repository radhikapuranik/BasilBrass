"use client";

/**
 * Motion rules (see docs/DESIGN.md):
 * - GSAP is loaded lazily per page (dynamic import), never on the critical path.
 * - Everything runs inside gsap.matchMedia(): with prefers-reduced-motion nothing animates.
 * - One easing family (power3.out), durations under 0.8 s, transforms/opacity only (no layout shift).
 * - Content is visible without JS: [data-reveal] is only hidden when <html> has the "motion" class,
 *   and a CSS fallback reveals it after 1.6 s even if GSAP never loads.
 */
import { useEffect, useRef, type DependencyList, type RefObject } from "react";

type Gsap = typeof import("gsap").gsap;
let gsapPromise: Promise<{ gsap: Gsap; ScrollTrigger: typeof import("gsap/ScrollTrigger").ScrollTrigger; Flip: typeof import("gsap/Flip").Flip }> | null = null;

export function loadGsap() {
  if (!gsapPromise) {
    gsapPromise = Promise.all([import("gsap"), import("gsap/ScrollTrigger"), import("gsap/Flip")]).then(([g, st, fl]) => {
      g.gsap.registerPlugin(st.ScrollTrigger, fl.Flip);
      g.gsap.defaults({ ease: "power3.out", duration: 0.6 });
      return { gsap: g.gsap, ScrollTrigger: st.ScrollTrigger, Flip: fl.Flip };
    });
  }
  return gsapPromise;
}

export const prefersReducedMotion = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

type Lib = Awaited<ReturnType<typeof loadGsap>>;

/** Run a GSAP setup scoped to `scope` that only applies when motion is allowed. Reverted on unmount / deps change. */
export function useMotion(scope: RefObject<HTMLElement | null>, setup: (lib: Lib, el: HTMLElement) => void | (() => void), deps: DependencyList = []) {
  const setupRef = useRef(setup);
  setupRef.current = setup;
  useEffect(() => {
    let mm: ReturnType<Gsap["matchMedia"]> | null = null;
    let cancelled = false;
    const el = scope.current;
    if (!el) return;
    loadGsap()
      .then((lib) => {
        if (cancelled) return;
        mm = lib.gsap.matchMedia(el);
        mm.add("(prefers-reduced-motion: no-preference)", () => setupRef.current(lib, el));
        mm.add("(prefers-reduced-motion: reduce)", () => {
          el.querySelectorAll("[data-reveal]").forEach((n) => n.classList.add("revealed"));
        });
      })
      .catch(() => el.querySelectorAll("[data-reveal]").forEach((n) => n.classList.add("revealed")));
    return () => {
      cancelled = true;
      mm?.revert();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}

/** Reveal [data-reveal] children with a short stagger. */
export function revealChildren(lib: Lib, el: HTMLElement, opts: { y?: number; stagger?: number; delay?: number } = {}) {
  const items = Array.from(el.querySelectorAll<HTMLElement>("[data-reveal]:not(.revealed)"));
  if (!items.length) return;
  lib.gsap.fromTo(
    items,
    { autoAlpha: 0, y: opts.y ?? 12 },
    { autoAlpha: 1, y: 0, duration: 0.6, stagger: opts.stagger ?? 0.08, delay: opts.delay ?? 0, onStart: () => items.forEach((n) => n.classList.add("revealed")), clearProps: "transform" },
  );
}

/** Reveal [data-reveal] children as they scroll into view (below-the-fold content). */
export function revealOnScroll(lib: Lib, el: HTMLElement) {
  const items = Array.from(el.querySelectorAll<HTMLElement>("[data-reveal]"));
  items.forEach((n) => {
    n.classList.add("revealed");
    lib.gsap.from(n, { autoAlpha: 0, y: 16, duration: 0.6, clearProps: "transform,opacity,visibility", scrollTrigger: { trigger: n, start: "top 88%", once: true } });
  });
}

/** Count a number up from its previous value (used for stats; never for table or report text). */
export function countTo(lib: Lib, node: HTMLElement | null, to: number, from: number) {
  if (!node || from === to) return;
  const o = { v: from };
  lib.gsap.to(o, { v: to, duration: 0.7, onUpdate: () => { node.textContent = String(Math.round(o.v)); }, onComplete: () => { node.textContent = String(to); } });
}
