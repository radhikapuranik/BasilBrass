# PROGRESS

## Done
- Phase 1: template read → `lib/format.ts`, Excel parser + validation, state machine, seat engine, final report formatter, unit tests.
- Phase 2: rule parser + Gemini reader (`gemini-3.8-flash`) + 241-case reply suite (full pipeline 99.6%, rules decide 187/241 alone with 0 mistakes).
- Phase 3: Neon schema (auto-migrates), JSON API, Resend outbox (safe mode), inbound webhook, reply links, `processDue`, ticks.
- Phase 4: UI (upload, events, dashboard with demo controls, reply page, about, API docs, error pages).

- Phase 5: 74 unit + end-to-end tests green (scenarios a–j, idempotency, caps, blocks).
- Phase 6: live on https://basilbrass.vercel.app via Vercel Git integration (prod commit = GitHub main); Playwright smoke 4/4 on live; webhook created + verified; GitHub Actions tick secrets set; safe-mode emails verified in TEST_INBOX; reply suite 241/241 with Gemini.

- Phase 7: scheduling hardened. A live 3-minute event left untouched showed reminders were skipped without a frequent tick (GitHub Actions really runs only every few hours), while the final report was still correct (10 parallel checks identical, one Final headcount). Fixes: cron-job.org job "Basil & Brass tick" created via its API (every minute, POST, Bearer CRON_SECRET) as the main scheduler; lazy ticks + GitHub Actions + daily Vercel Cron as backups; reads wait up to 25 s for an in-progress close. RESEND_INBOUND_ADDRESS set on Vercel.

## Doing
- Live re-test with the template (45-minute window, reminders due at minute 15 and 30) with nobody calling the app.

## Next (needs the user)
- Record the demo video (docs/DEMO_SCRIPT.md) and add the link to SUBMISSION.md.
- After grading: rotate the Neon, Gemini, Resend and cron-job.org keys (they were pasted in chat).

## Open questions
- None blocking. Inbound address must be read from the Resend dashboard (no API for it).
