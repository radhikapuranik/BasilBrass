# Submission — Basil & Brass RSVP Desk

| What | Link |
|---|---|
| Live app | https://basilbrass.vercel.app |
| GitHub repo (public) | https://github.com/radhikapuranik/BasilBrass |
| Vercel production URL | https://basilbrass.vercel.app (deployed by Vercel Git integration from `main`) |
| API docs | https://basilbrass.vercel.app/api-docs |
| Health | https://basilbrass.vercel.app/api/health |
| Template | https://basilbrass.vercel.app/template.xlsx |
| Demo video | _add your link here_ |

## Checklist
- [ ] Opened the live app in an **incognito/private window**: upload page loads, no login.
- [ ] Opened the GitHub repo in an incognito window: it is **public** and shows the code.
- [ ] Vercel production commit = GitHub `main` latest commit (Vercel dashboard → Deployments → the Production deployment shows the commit hash).
- [ ] Uploaded the template on the live site; saw the dashboard; Close now → Final report shows `G001 | …`.
- [ ] Demo video uploaded and set to **"Anyone with the link can view"**; link pasted above and opened in incognito.
- [x] cron-job.org job "Basil & Brass tick" is active (every minute, POST, history shows 200) — the main scheduler. Backups: lazy ticks on every API call, GitHub Actions `tick` workflow (secrets `APP_URL`, `CRON_SECRET` set).


## Email (updated)
Emails go to the real guests from the app's Gmail account (Google sign-in, OAuth: `gmail.send` + `gmail.modify` only). Replies are read from that inbox every minute; every reply by email gets one reply-back in the same thread (confirmation, the one clarification, or "Noted, thank you"); declines get none by default. Subjects start with `[EV-01]` (threaded emails: `Re: [EV-01] …`).
