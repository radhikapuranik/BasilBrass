# PROGRESS

## Done
- Phase 1: template read → `lib/format.ts`, Excel parser + validation, state machine, seat engine, final report formatter, unit tests.
- Phase 2: rule parser + Gemini reader (`gemini-3.8-flash`) + 241-case reply suite (full pipeline 99.6%, rules decide 187/241 alone with 0 mistakes).
- Phase 3: Neon schema (auto-migrates), JSON API, Resend outbox (safe mode), inbound webhook, reply links, `processDue`, ticks.
- Phase 4: UI (upload, events, dashboard with demo controls, reply page, about, API docs, error pages).

- Phase 5: 74 unit + end-to-end tests green (scenarios a–j, idempotency, caps, blocks).
- Phase 6: live on https://basilbrass.vercel.app via Vercel Git integration (prod commit = GitHub main); Playwright smoke 4/4 on live; webhook created + verified; GitHub Actions tick secrets set; safe-mode emails verified in TEST_INBOX; reply suite 241/241 with Gemini.

- Phase 7: scheduling hardened. A live 3-minute event left untouched showed reminders were skipped without a frequent tick (GitHub Actions really runs only every few hours), while the final report was still correct (10 parallel checks identical, one Final headcount). Fixes: cron-job.org job "Basil & Brass tick" created via its API (every minute, POST, Bearer CRON_SECRET) as the main scheduler; lazy ticks + GitHub Actions + daily Vercel Cron as backups; reads wait up to 25 s for an in-progress close. RESEND_INBOUND_ADDRESS set on Vercel.

- Phase 8: live re-test with the template, untouched (only cron-job.org ticks): reminder 1 due min 15, sent 15.6; reminder 2 due min 30, sent 30.4; close due min 45, ESCALATION + Final headcount at 45.6; exactly 1 Final headcount; 10 parallel report checks identical.
- Phase 9: UI/UX redesign (presentation only). New home story + tour, "what happens next" strip, event journey stepper, capacity ring, status donut, AI readings ("We understood: …"), friendly file errors, receipt-style report, /how-it-works, redesigned events list, reply page, API docs, 404/error pages, dark mode, GSAP motion (lazy, reduced-motion safe). API/logic frozen and proven by tests/contract.test.ts. See docs/DESIGN.md.

- Phase 10: UI v2, editorial look inspired by relevovinco.com (paper grain, pressed uppercase headlines, raised tiles, dark plates, dashed spec rows, line-by-line headline reveal, receipt print-in). Look and feel only: page text compared with the previous version, identical; API/lib unchanged (contract test).

## Doing
- Nothing.

## Next (needs the user)
- Record the demo video (docs/DEMO_SCRIPT.md) and add the link to SUBMISSION.md.
- After grading: rotate the Neon, Gemini and cron-job.org keys (they were pasted in chat); the Resend key is no longer used (delete it in Resend).

## Open questions
- Gmail sign-in must be done once by the account owner (`npm run gmail:auth`).

- Phase 8 (Mihirr's instructions): email switched from Resend to **Gmail via Google sign-in (OAuth)**. Emails go to the REAL guests and host (no test-inbox redirect, no safe mode). One Gmail thread per guest (threadId + In-Reply-To + References, `Re: [EV-01] …`). Replies are read from the Gmail inbox on every tick and labelled `RSVP-Processed` (processed once). Every email reply gets one reply-back decided by code; declines get none (`ACK_ON_DECLINE=false`, to confirm with Mihirr). Resend code, webhook body and env vars removed (`/api/inbound` kept as a no-op for the route list). Tests 88/88; report/API fixture snapshot unchanged.
