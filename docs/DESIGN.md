# Design v2: editorial, craft, calm

The look is inspired by letterpress and packaging studios (see [REFERENCE_NOTES.md](REFERENCE_NOTES.md)). The app should feel like warm card stock: pressed headlines, raised paper tiles and dark recessed plates. It must still answer, in 10 seconds: **what is this, what do I do, what happens next.**

**The rule for this version:** look and feel only. Every word, explanation, feature, page, route, API response, email and the report format are unchanged. Two automated checks prove it:
- `tests/contract.test.ts` hashes every `app/api` and `lib` file and snapshots a full fixture run, including every email and the exact Final headcount and ESCALATION text.
- The visible text of every static page was compared, character by character, with the previous live version: identical.

## Material
- **Paper:** a warm kraft base with a very light SVG grain over everything (2.8% opacity; inverted in dark mode).
- **Pressed type:** display headings are uppercase, tight and debossed (a light lower edge and a dark upper edge, done with `text-shadow`).
- **Raised tiles:** cards, buttons, chips and icons have a hairline highlight on the top-left, a soft drop shadow, and no heavy shadows. Pressing a button debosses it (inset shadow).
- **Wells:** inputs, the upload zone and code blocks are recessed.
- **Dark plates:** the footer and the home "What you receive" band are recessed dark panels. The receipt sits on the plate like a printed ticket.
- **Dashed rules:** links and nav are dashed-underlined (solid on hover). Spec rows (event cards, event details, the guest table) use small uppercase labels with dashed dividers.

## Tokens (`app/globals.css`)
| Token | Light | Dark |
|---|---|---|
| Paper (bg) | `#EADCC6` | `#1E1712` |
| Surface (raised) | `#F2E8D8` | `#282019` |
| Surface 2 (wells) | `#E2D0B6` | `#31271E` |
| Ink | `#2B1F15` | `#F0E4D2` |
| Muted | `#5C4938` | `#BEA98F` |
| Basil (the one strong accent) | `#2F5D46` | `#8CC4A5` |
| Brass (VIP, attention; text `#74511A`) | `#A9792E` | `#D9B26E` |
| Ticket paper | `#FBF6EC` | `#2C231B` |
| Plate | `#2B2118` | `#15100C` |

Status chips keep an **icon and a word**. All 39 text/background pairs (both modes and the plate) pass WCAG AA (≥ 4.5:1).

**Type** (self-hosted via `@fontsource-variable`): Bricolage Grotesque for display (uppercase, weight 760, narrowed width), Hanken Grotesk for text, JetBrains Mono for IDs, subjects and the report.

**Rhythm:** 8 px scale with large section gaps (112 px on desktop). Section pattern: eyebrow, big heading, one lead line, then content. 12-column grid from 1024 px, single column below. 16 px gutters on phones, no sideways scrolling.

## Motion (GSAP, lazy-loaded, `components/ui/motion.ts`)
- Headlines slide up **line by line** out of a mask (GSAP SplitText). The split happens after the fonts load, and the text and aria-label stay the same. The split is removed when the animation ends.
- The numbered steps reveal in sequence along a drawn connecting line. Cards and the dark band rise gently on scroll (ScrollTrigger).
- Counts and the capacity ring count up when the data changes. Status chips settle into their new state. Outbox filtering glides (Flip).
- The receipt **prints in** once per event (per browser session) when the final report exists.
- Buttons lift on hover and press in (deboss) on click.
- The dashboard uses less motion: no headline split, and no smooth scrolling. Lenis was not added; native scrolling is kept everywhere.
- Everything runs inside `gsap.matchMedia()`. With reduced motion everything is static. Durations stay under 0.8 s with one easing family (`power3.out`), and only transforms and opacity are animated. Content is still shown if JS is slow (a CSS fallback after 1.6 s).

## Kept from v1
The guided tour, the "what happens next" strip, the journey stepper with live countdown, glossary tooltips, self-explaining numbers, visible AI readings with confidence, teaching error cards, guiding empty states, the receipt with Copy and Download .txt, and full keyboard and screen-reader support.
