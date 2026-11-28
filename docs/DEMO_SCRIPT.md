# Demo video script (3–4 minutes)

Before recording: have `public/samples/demo_10_guests_capacity_8.xlsx` and `public/samples/broken_guest_list.xlsx` on your desktop (download them from the repo), and your email inbox open in another tab.

---

**1. Open the live link (0:00–0:20)**
Open https://basilbrass.vercel.app in a private window.
Say: "This is the Basil & Brass RSVP Desk. There's no login. The host uploads one Excel file for one event and gets a reliable headcount back. Nobody has to chase guests."

**2. Upload (0:20–0:45)**
Click **Download template** to show it exists. Then drop `demo_10_guests_capacity_8.xlsx`.
Say: "This event has 10 guests but only 8 seats, and two VIPs. The file is checked, and every guest gets one invitation."
Point at the green box: invites sent, closing time. Click **Open the event dashboard**.

**3. Invites in the Outbox (0:45–1:00)**
Click the **Outbox** tab, open one invite.
Say: "Every subject starts with the event ID. The invite asks three things: are you coming, are you bringing anyone, any dietary needs. It has a personal reply link too."

**4. Simulate replies (1:00–2:00)**
Click **Demo controls**. For each, pick the guest, click the example button (or type), then **Send this reply**:
- G002 Rohan: "yes with my wife" → "Clear yes, party of 2."
- G003 Priya: "maybe, let me check" → "one clarification sent."
- G004 Arjun: "yess +1" (typo) → "Clear yes, party of 2."
- G005 Ananya: "leave me alone" → "Opted out, never emailed again."
- G006 Vikram: "Coming with my husband and two kids, all veg" → party of 4.
- G007 Kavya: "yes +2" → party of 3 → doesn't fit → waitlisted.
Say: "Simple replies are read by fixed rules. Anything fuzzy goes to the AI, but the AI only describes the reply — the code decides."
Click the **Guests** tab and show the "how we read it" column (AI vs rules, confidence, reason).

**5. Clarification and waitlist (2:00–2:30)**
Open **Outbox**: show "[EV-DEMO] Quick check about Winter Client Dinner" to Priya and "[EV-DEMO] You're on the waitlist…" to Kavya.
Say: "Unclear replies get exactly one clarifying email. If it's still unclear, the guest counts as not attending. When the venue is full, the guest is told clearly they're on the waitlist. The headcount never goes over capacity."

**6. Close now (2:30–3:05)**
In **Demo controls**, click **Close RSVP now and send the final report**. Open **Final report**.
Say: "At the close, each VIP who never replied is escalated to the host in a separate email — here Neha, G001 — and then the host gets one Final headcount email: one line per guest, the total including plus-ones, and the dietary counts."
Show the Outbox: ESCALATION first, then Final headcount. If you used a real email address, show it in your inbox too.

**7. Broken file (3:05–3:30)**
Go back to **Upload** and drop `broken_guest_list.xlsx`.
Say: "If the file has problems, every problem is listed at once — row number and guest ID — and no guest is emailed. The host gets one email listing the problems."

**8. Wrap up (3:30–3:50)**
Show the GitHub repo page.
Say: "The full code is public on GitHub, and Vercel deploys straight from this repo, so the live site runs the same code. The system only ever talks to guests and the host — it never contacts the caterer."
