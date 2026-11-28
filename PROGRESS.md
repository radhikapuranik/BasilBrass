# PROGRESS

## Done
- Phase 1: template read → `lib/format.ts`, Excel parser + validation, state machine, seat engine, final report formatter, unit tests.
- Phase 2: rule parser + Gemini reader (`gemini-3.8-flash`) + 241-case reply suite (full pipeline 99.6%, rules decide 187/241 alone with 0 mistakes).
- Phase 3: Neon schema (auto-migrates), JSON API, Resend outbox (safe mode), inbound webhook, reply links, `processDue`, ticks.
- Phase 4: UI (upload, events, dashboard with demo controls, reply page, about, API docs, error pages).

- Phase 5: 74 unit + end-to-end tests green (scenarios a–j, idempotency, caps, blocks).
- Phase 6: live on https://basilbrass.vercel.app via Vercel Git integration (prod commit = GitHub main); Playwright smoke 4/4 on live; webhook created + verified; GitHub Actions tick secrets set; safe-mode emails verified in TEST_INBOX; reply suite 241/241 with Gemini.

## Doing
- Waiting on the user for the 3 items below.

## Next (needs the user)
- RESEND_INBOUND_ADDRESS from the Resend dashboard (then set it in Vercel + redeploy, test a real email reply).
- cron-job.org job every minute (POST /api/tick with Bearer CRON_SECRET).
- Record the demo video (docs/DEMO_SCRIPT.md) and add the link to SUBMISSION.md.

## Open questions
- None blocking. Inbound address must be read from the Resend dashboard (no API for it).
