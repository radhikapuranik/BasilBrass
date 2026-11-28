# PROGRESS

## Done
- Phase 1: template read → `lib/format.ts`, Excel parser + validation, state machine, seat engine, final report formatter, unit tests.
- Phase 2: rule parser + Gemini reader (`gemini-3.8-flash`) + 241-case reply suite (full pipeline 99.6%, rules decide 187/241 alone with 0 mistakes).
- Phase 3: Neon schema (auto-migrates), JSON API, Resend outbox (safe mode), inbound webhook, reply links, `processDue`, ticks.
- Phase 4: UI (upload, events, dashboard with demo controls, reply page, about, API docs, error pages).

## Doing
- Phase 5/6: deploy to Vercel (Git integration), live checks, README, demo script, SUBMISSION.md.

## Next
- Inbound email: user creates the Resend webhook / finds the receiving address (see README "Receiving replies by email").
- cron-job.org every minute + GitHub Actions secrets.

## Open questions
- None blocking. Inbound address must be read from the Resend dashboard (no API for it).
