# Input format

Every assumption below lives in one file: [`lib/format.ts`](../lib/format.ts). Change it there and only there.

The professor's template is served at `/template.xlsx` (copy in `public/template.xlsx`, original in `docs/brief/`).

## File
- One Excel file per event: `.xlsx` or `.xls`, at most 5 MB.
- Rejected: any other type, empty, corrupt, password-protected or unreadable files.

## Sheet names
`Guests` and `Event`. Matched ignoring case, spaces, `_`, `-`, `.` and brackets (so ` guests ` and `GUESTS` work). Other sheets are ignored with a warning. If two sheets match, the visible one wins.

## Guests sheet (one row per guest)
| Column (template name) | Also accepted | Rules |
|---|---|---|
| `guest_id` | Guest ID, GuestID, id | Required. Kept **exactly as written** (no re-padding or case change). Must be unique. |
| `name` | Guest name, Full name | Required. |
| `email` | Email address, E-mail | Required, valid format. Unique (compared in lowercase). The original spelling is kept for display. |
| `vip` | Is VIP | Optional column. Yes/No, Y/N, TRUE/FALSE, 1/0, "VIP", blank (= No). Anything else is a row error. |

- The header row is the first row (within the first 10) that matches at least 2 known columns.
- Fully blank rows are skipped. Unknown extra columns are ignored with a warning.
- Numbers stored as text are read as numbers; whitespace is trimmed; formulas use their computed value; merged cells take the merged value.
- 1 to 1,000 guests. The original row order is kept for the report.

## Event sheet (one data row)
| Column | Rules |
|---|---|
| `event_id` | Required. Used in every subject: `[EV-01] …`. May be re-used across uploads (each upload is its own run). |
| `event_name` | Optional (falls back to the Event ID). |
| `venue_capacity` | Required whole number > 0. |
| `host_email` | Required, valid email. |
| `reminder_gap_minutes` | Required number > 0. |
| `rsvp_window_minutes` | Required number > 0 (minutes after the first invitation). |

A vertical layout (labels in column A, values in column B) is also accepted. Two or more *different* event rows are an error; an exact duplicate row is ignored with a warning.

## Errors (block the upload; nobody is emailed)
All problems are listed together, e.g. `Row 7 (G007): email is missing.`, followed by `No emails have been sent to guests.` If the host email is valid, the host also gets one email `[EV-01] Problem with your guest list` (`[UNKNOWN-EVENT]` if the Event ID is missing). Every rejected upload is stored in the `uploads` table.

## Warnings (allowed)
Reminder gap ≥ window (no reminders), window > 120 minutes, more guests than seats, unknown columns/sheets ignored, host email also on the guest list.
