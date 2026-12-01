# Basil & Brass RSVP Desk

**Live:** https://basilbrass.vercel.app · **API docs:** https://basilbrass.vercel.app/api-docs · **Repo:** https://github.com/radhikapuranik/BasilBrass

The host uploads ONE Excel file for ONE event. The system emails every guest, reads their replies in their own words, chases non-repliers (at most twice), asks one clarifying question when a reply is unclear, manages seats against the venue capacity (VIPs first), and, when the RSVP window closes, emails the host one **Final headcount** with a dietary summary. VIPs who never replied are escalated to the host separately. It talks only to guests and the host and **never contacts the caterer**. No login anywhere.

![Event dashboard](docs/screenshots/event-guests-1440-light.jpg)

## How it works (in four steps)
1. **Upload the Excel.** Open the live link, click **Download the template**, fill in the two sheets (`Guests`, `Event`) and drop the file on the upload page. See [docs/INPUT_FORMAT.md](docs/INPUT_FORMAT.md). If anything is wrong, every problem is listed at once (one card per problem, with how to fix it) and **nothing is sent to any guest**.
2. **We email every guest.** One invitation each: coming? bringing anyone? dietary needs? Each guest also gets a personal reply link.
3. **Guests reply in their own words.** The AI reads each reply and the code decides. Silent guests get at most two reminders; unclear replies get one clarifying question.
4. **You get one Final headcount** when the RSVP window closes, plus a separate ESCALATION email for each VIP who never replied.

The full rules, in plain words, are at [/how-it-works](https://basilbrass.vercel.app/how-it-works). A 5-step guided tour opens on the first visit and can be reopened from **How this works**.

**The event dashboard** shows:
- a journey stepper: Uploaded → Invites sent → Reminder 1 → Reminder 2 → Window closes → Final headcount sent, with IST times and a live countdown
- a capacity ring (VIP seats marked) and counts by status
- every guest, with an expandable **"We understood: …"** reading, a confidence chip and the reason
- an activity timeline and the outbox
- the Final headcount as a printed ticket you can copy or download as .txt
- **Demo** controls: simulate a reply, fast-forward this event's clock, close now

| Phone: guest reply page | Phone: home | Dark mode |
|---|---|---|
| ![Reply page on a phone](docs/screenshots/reply-360-light.jpg) | ![Home on a phone](docs/screenshots/home-360-light.jpg) | ![Dashboard in dark mode](docs/screenshots/event-guests-1440-dark.jpg) |

Design notes (editorial "paper and press" look, colour tokens, motion rules): [docs/DESIGN.md](docs/DESIGN.md) · reference study: [docs/REFERENCE_NOTES.md](docs/REFERENCE_NOTES.md).

Sample files: [`public/samples/demo_10_guests_capacity_8.xlsx`](public/samples/demo_10_guests_capacity_8.xlsx) and [`public/samples/broken_guest_list.xlsx`](public/samples/broken_guest_list.xlsx).

## The final email (exact format)
Subject `[EV-01] Final headcount`, plain text:
```
G001 | ATTENDING | 2
G002 | DECLINED | 0
G003 | WAITLISTED | 0
G004 | NO_REPLY | 0

Total headcount: 2

Dietary requirements:
Vegetarian: 1
None: 1
```
- One line per guest in the original sheet order, single spaces around the pipes, statuses in capitals.
- The number is the party size (guest + plus-ones) for ATTENDING and 0 otherwise (`REPORT_NUMBER = "PARTY_SIZE"`).
- Total headcount = sum of ATTENDING party sizes; never more than capacity.
- Dietary counts cover attending people only (guests + plus-ones), one category per person, fixed order: Vegetarian, Vegan, Jain, Eggetarian, Gluten-free, Nut allergy, Dairy-free, Halal, Kosher, No beef, No pork, Seafood allergy, Diabetic, Other, None. Zero counts are left out; with nobody attending it says `None: 0`.
- An optional `Notes:` section can follow the dietary block (e.g. plus-one assumptions, a declined guest who later said yes, an invited guest named as a plus-one, late replies). Nothing above it ever changes.
- For each VIP with no reply, a separate host email is sent first: subject `[EV-01] ESCALATION [G004]`.

## Rules and assumptions
| Topic | Rule |
|---|---|
| Subjects | Every email subject starts with `[<EventID>]`. |
| Invite | Once per guest, right after a valid upload. Asks: coming? bringing anyone (how many)? dietary? Includes a reply-by-email line, a personal link `/r/<token>`, and `Ref: <token>`. |
| Reminders | Only to guests with no reply of any kind, at `first_email + gap` and `first_email + 2×gap`, only if strictly before close. Never more than 2. |
| Clarification | Exactly one per guest, ever. Restates what we understood and asks only what's missing (+ dietary if not stated). |
| Unclear | Still unclear after the clarification (or no answer by close) → **DECLINED** (`UNCLEAR_FINAL_STATUS = "DECLINED"`). |
| Plus-one fallback | Clearly yes but the number of extra people still unclear after the clarification → counted as the guest only (party of 1), with a note. |
| Change of mind | The latest *clear* answer wins. Detail-only messages (e.g. "forgot to say I'm vegan") update dietary only and keep the seat order. |
| Declined / opted out | Never emailed again. An opt-out ("stop", "leave me alone", "unsubscribe" …) can't be undone by later messages. |
| Seats | Party size = 1 + plus-ones; parties never split (`SPLIT_PARTIES=false`). Order: VIPs with a clear yes (by confirmation time), then everyone else (by confirmation time), ties by row order. A party that doesn't fit is waitlisted and the walk continues (`SKIP_AND_CONTINUE=true`). Non-replying VIPs hold no seat. |
| Seat emails | Waitlist notice / "seat confirmed" when a guest's seat changes before close, at most 3 per guest; at close, any waitlisted guest not yet told gets a waitlist notice. |
| Close | `closes_at = first invite + window`. Finalized exactly once (lock + idempotency keys + `open→final` guard). |
| Reply-backs | Every reply (by email, the reply link or the API) gets ONE short reply-back by email in the guest's Gmail thread, decided by code: clear yes and seated → confirmation (party size + dietary); waitlisted → the waitlist notice; unclear → the one clarification; detail-only follow-up → "Noted, thank you" (max 2); decline / opt-out → nothing (`ACK_ON_DECLINE=false`). Never to auto-replies, bounces, unknown senders or after close. |
| Re-used Event IDs | Allowed. Each upload is a separate run with its own UUID. `GET /api/events/by-event-id/{eventId}` returns the latest. |
| Caterer | Hard block in the send function: only this run's guests and its host can be emailed. |
| Ignored replies | Auto-replies / out-of-office, bounces, exact duplicates (same message id, or same text within 60 s), replies after close, unknown senders. |

### Reading replies
1. **Match** the guest: token (reply link, `<token>@` reply address, or `Ref: <token>` anywhere in the raw text) → sender + `[EventID]` in the subject → sender alone (most recent open run). No match → logged, never answered.
2. **Clean**: HTML to text, quoted history and signatures removed, emojis and Devanagari kept.
3. **Rules first** (`lib/ruleParser.ts`): opt-outs, and simple replies such as "yes", "no", "+1", "yes with my wife", "can't make it", "maybe", "हाँ", "nahi aa paunga" are decided by code with no AI call.
4. **Gemini** (`gemini-3.8-flash`, temperature 0, JSON schema enforced, cached, retries with backoff) for everything else. The reply is treated as data; instructions inside it are ignored. Output is validated with zod.
5. **Code decides** the state from the reading (confidence ≥ 0.75, count certain and ≤ 10 for a YES). If Gemini is down or over quota, the rules' confident guess is used, otherwise the reply is treated as unclear. Nothing crashes.

**Reply suite** (`tests/replies.cases.json`, 241 cases incl. typos, Hinglish, Devanagari, emojis, forwarded/signed emails and prompt-injection attempts): full pipeline with Gemini **241/241 (100%)**, 100% on opt-outs and clear NOs; the rules alone decide 187/241 cases with **0 mistakes** (rules-only best guess on every case: 93.4%). Run `npm run test:replies`.

## Email delivery (easy words)
- Emails are sent from the app's own **Gmail account**, connected once with Google sign-in (OAuth: `npm run gmail:auth`). They go to the **real** guests and host in the Excel file. Nothing is redirected.
- Each guest has one Gmail thread: reminders, the clarification, seat notices and reply-backs continue it (subject `Re: [EV-01] …`, `In-Reply-To` / `References` set). New threads (first invite, host emails) start with `[EV-01]`.
- Reserved test addresses (`@example.com/.org/.net`, `*.example`, `*.test`, `*.invalid`, `localhost`) are never sent; they are recorded in the Outbox with status `test_address` (Gmail would bounce them).
- Every email, sent or not, is stored and visible in the dashboard Outbox and `GET /api/events/{runId}/outbox`.
- Sends are paced (≤ 5/second) and retried on 429/5xx. A daily cap (`EMAIL_DAILY_CAP`, default 400, under Gmail's limit) records extra emails as `suppressed`; the run page warns the host when a run could exceed it.

### Receiving replies by email
On every tick (cron-job.org every minute) the app searches its Gmail inbox (`in:inbox -label:RSVP-Processed -from:me`, since the oldest open run started), reads each new message, runs the same pipeline (matched by Gmail thread, then the reply token, then sender + `[EV-xx]`, then sender), sends the reply-back, and labels the message `RSVP-Processed`. A message is processed once. Bounces mark the email failed. Other paths into the same pipeline: the personal reply link `/r/<token>` and `POST /api/events/{runId}/replies`.

## Scheduling (minutes matter)
`processDue(runId)` is idempotent: due reminders → seats → seat emails → finalize once at close. Reminders are only sent *before* the close, so something must wake the app every minute:
1. **Main: cron-job.org, every minute.** Job "Basil & Brass tick" calls `POST /api/tick?source=cron-job-org` with `Authorization: Bearer CRON_SECRET`. Reminders and the close go out within about a minute of their due time, even when nobody is using the app.
2. **Backup: lazy ticks.** Every API call and page view for a run (status, report, outbox, replies, dashboard) processes that run first. Reads wait up to 25 s if another request is closing the run, so a status or report call after the close always returns the finished, final result.
3. **Backup: GitHub Actions** (`.github/workflows/tick.yml`, scheduled every 5 minutes, but in practice GitHub runs it only every few hours) and a daily Vercel Cron.
The dashboard also polls every 20 s.
Demo-only per-run controls: fast-forward (a per-run clock offset; reminders and close happen in order) and close now.

## API (JSON only; CORS open; errors are `{ok:false, errors:[...]}`)
```bash
# Upload (multipart) — or JSON {"filename":"x.xlsx","file_base64":"..."}
curl -F "file=@BasilBrass_Input_Template.xlsx" https://basilbrass.vercel.app/api/events
# Status, outbox, report
curl https://basilbrass.vercel.app/api/events/RUN_ID
curl https://basilbrass.vercel.app/api/events/RUN_ID/outbox
curl https://basilbrass.vercel.app/api/events/RUN_ID/report
curl https://basilbrass.vercel.app/api/events/by-event-id/EV-01
# Inject a reply (same pipeline as email)
curl -X POST https://basilbrass.vercel.app/api/events/RUN_ID/replies -H 'content-type: application/json' -d '{"guest_id":"G001","text":"yes with my wife"}'
# Demo controls
curl -X POST https://basilbrass.vercel.app/api/events/RUN_ID/fast-forward -H 'content-type: application/json' -d '{"minutes":30}'
curl -X POST https://basilbrass.vercel.app/api/events/RUN_ID/close-now
# Health (never throws)
curl https://basilbrass.vercel.app/api/health
```
| Method | Path | Returns |
|---|---|---|
| POST | `/api/events` | 201 `{ok, run_id, event_id, guests, warnings[], errors[], invites_sent, closes_at}` · 422 `{ok:false, errors[], warnings[], guest_emails_sent:0}` |
| GET | `/api/events/{runId}` | run, counts, per-guest state/final status/party size/dietary/replies with reading/emails sent |
| GET | `/api/events/by-event-id/{eventId}` | latest run for that Event ID |
| POST | `/api/events/{runId}/replies` | `{guest_id | email | token, text, received_at?, subject?}` → reading, decision, new state |
| GET | `/api/events/{runId}/outbox` | every email: to, intended_to, subject, body, type, status, time |
| GET | `/api/events/{runId}/report` | `{final, subject, body, escalations:[{subject, body}]}` |
| POST | `/api/events/{runId}/close-now`, `/fast-forward` | demo controls |
| POST | `/api/inbound` | kept for compatibility (replies are read from Gmail) |
| GET/POST | `/api/tick` | 401 without `Bearer CRON_SECRET` |
| GET | `/api/health` | `{ok, db, email, ai}` |
| GET | `/template.xlsx` | the template |

## Environment variables (names only; see `.env.example`)
`DATABASE_URL`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REFRESH_TOKEN`, `GMAIL_SENDER`, `APP_URL`, `CRON_SECRET`, `EMAIL_DAILY_CAP`, `ACK_ON_DECLINE`. (`CRONJOB_API_KEY` is only used locally to create the cron-job.org job.)

## Run locally and test
```bash
npm install
npm run dev            # http://localhost:3000 (uses an in-memory store if DATABASE_URL is empty)
npm test               # unit + end-to-end scenarios + frozen API/report contract + UI helpers (no keys needed)
npm run test:rules     # rule parser alone on the 241-case suite
npm run test:replies   # full reading pipeline against real Gemini (needs GEMINI_API_KEY)
npm run migrate        # apply the idempotent DB schema (also applied automatically)
BASE_URL=https://basilbrass.vercel.app npm run test:smoke   # Playwright UI tests on the live site
BASE_URL=http://localhost:3000 npx tsx scripts/screenshots.ts  # design QA screenshots (360/768/1440, light/dark)
```

## Stack and layout
Next.js 15 (App Router, TypeScript strict) on Vercel (Git integration) · Neon Postgres · Gemini Flash · Gmail API (OAuth) · SheetJS · zod · Vitest · Playwright · GSAP (lazy-loaded) · self-hosted fonts (Bricolage Grotesque, Hanken Grotesk, JetBrains Mono).
- `lib/format.ts` – every format assumption and constant
- `lib/excel.ts` – parsing + validation · `lib/ruleParser.ts`, `lib/ai.ts`, `lib/reader.ts` – reading replies · `lib/decide.ts` – state machine · `lib/seats.ts` – seats · `lib/report.ts` – final report · `lib/engine.ts` – upload, replies, `processDue`, close · `lib/outbox.ts` – the only way email leaves · `lib/store/*` – Postgres + in-memory stores
- `app/api/*` – JSON API (frozen; guarded by `tests/contract.test.ts`) · `app/*` + `components/*` – UI (see [docs/DESIGN.md](docs/DESIGN.md))
