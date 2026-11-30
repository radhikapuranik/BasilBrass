# Design: "a calm, elegant RSVP concierge"

Warm, trustworthy, Pune hospitality, not a generic SaaS dashboard. Ivory paper, basil green for "yes / done", brass for "attention / VIP", hairlines instead of heavy shadows. Every screen answers three questions in 10 seconds: **what is this, what do I do, what happens next.**

## Principles
1. **Explain everything.** The home page tells the whole story in four steps. A "what happens next" strip sits under the header on every page. Every term (RSVP window, reminder gap, plus-one, VIP, waitlist, escalation, clarification, no reply, headcount) has a keyboard-reachable tooltip (`components/ui/glossary.ts`). Every number says what it counts.
2. **Make the AI's work visible.** Each reply shows the guest's words, then "We understood: Coming · bringing 1 · Vegetarian", a confidence chip, the reason, and what the code did.
3. **Errors teach.** A bad file gives one card per problem ("Row 7 (G007) has no email." + how to fix it), a template button, and "Nothing was sent to any guest."
4. **Presentation only.** The UI never changes the API, emails, report text or logic. `tests/contract.test.ts` hashes every `app/api` and `lib` file and snapshots a full fixture run (views, every email, the Final headcount and ESCALATION text). UI work must leave it green.

## Tokens (`app/globals.css`)
| Token | Light | Dark |
|---|---|---|
| Background | `#FAF7F2` ivory | `#121310` |
| Surface | `#FFFFFF` | `#1A1C18` |
| Ink | `#1B1A17` | `#EDEAE3` |
| Muted | `#6B665E` | `#A39E94` |
| Hairline | `#E8E2D8` | `#2B2E28` |
| Basil | `#2F5D46` | `#7FB89A` |
| Brass | `#B8893B` (text: `#86621F`) | `#D8B06A` (text: `#E5C17E`) |
| Highlight | `#F3E3B6` | `#4A3C1D` |

Status chips always pair an **icon and a word**: Attending (basil ✓), Waitlisted (brass ⌛), Declined (red-brown ✕), No reply (grey …), Waiting for clarification (blue ?), Opted out (slate ⦸). All text/background pairs pass WCAG AA (≥ 4.5:1) in both modes.

Dark mode follows the system; the header toggle pins light or dark (saved in `localStorage`, wrapped in try/catch).

**Type** (self-hosted via `@fontsource-variable`, no CDN): Fraunces for headlines and big numbers, Inter for text, JetBrains Mono for IDs, subjects and the report. Tabular numbers everywhere a number changes.

**Layout:** 12-column grid from 768 px, 8 px spacing scale, max width 1200 px, 16 px side gutter on phones. Mobile-first from 360 px: the guest table becomes stacked cards and tooltips become a bottom sheet. No page scrolls sideways (tested).

## Signature elements
Capacity ring (VIP seats in brass) · status donut + counts row · event journey stepper with live countdown · guest table with VIP badge, status chip, party size, dietary chips and the expandable AI reading · outbox styled as a mail list with type filters · the Final headcount as a printed ticket with Copy and Download .txt · drag-and-drop upload zone.

## Motion rules (GSAP, `components/ui/motion.ts`)
- GSAP is **lazy-loaded** per page (dynamic import), never on the first paint.
- Everything runs inside `gsap.matchMedia()`. With `prefers-reduced-motion`, nothing animates and everything is fully readable.
- One easing family (`power3.out`), durations under 0.8 s, transforms and opacity only (no layout shift).
- Content never depends on JS: `[data-reveal]` items are hidden only when `<html>` has the `motion` class, and a CSS fallback reveals them after 1.6 s even if GSAP never loads.
- Motion explains rather than decorates. The four-step story draws in with its connecting line. Capacity and counts count up when data changes. The active journey step pulses gently. New activity slides in. A status chip settles when a guest's status changes. Outbox filtering glides (Flip). The upload zone lifts on drag and draws a success check. The tour spotlight glides between elements. Buttons depress and ripple, and copy buttons turn into a check. Demo actions show a toast saying what happened.
- **Never** animated: the report text, error messages, or table content while someone is reading it.

## Tour
Five steps on the home page (spotlight with a glide). It is skippable with Escape and works with the arrow keys. It is remembered in `localStorage` and can be reopened from "How this works". It never auto-opens for automated browsers (`navigator.webdriver`), and the spotlight never blocks clicks.

## Accessibility
Skip link. Visible brass focus rings. One `h1` per page. Real table markup with a caption. Tabs follow the ARIA tabs pattern (arrow keys, Home and End). `aria-live` on the next-step strip, toasts and upload results. Charts carry text labels (`role="img"` + `aria-label`). Tooltips work on hover, focus and tap.
