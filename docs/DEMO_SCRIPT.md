# Demo video script (3–4 minutes)

**Before recording**
- Download `demo_10_guests_capacity_8.xlsx` and `broken_guest_list.xlsx` from the live site (`/samples/…`) or the repo, and put them on your desktop.
- Open a **private window** at 1440 px wide or more. Light mode (warm paper) looks best on video; the moon button switches to dark.
- Speak slowly. Each block below says what to click (**bold**) and what to say (*italics*).

---

**1. The story in one screen (0:00–0:30)**
Open https://basilbrass.vercel.app. The headline slides up line by line, then the four numbered steps draw in.
*"This is the Basil & Brass RSVP Desk. There's no login. The host uploads one guest list, and gets a headcount they can trust. It works in four steps: upload the Excel, we email every guest, guests reply in their own words and we chase the quiet ones, and the host gets one Final headcount email."*
Point at the strip under the header: *"This strip always tells you where you are and what happens next. Right now: nothing has been sent yet."*

**2. The 30-second tour (0:30–0:50)**
Click **How this works**. Click **Next** through two or three steps, then **Got it**.
*"First-time visitors get this short tour. It's remembered, and you can reopen it any time."*
Hover over the dotted words "RSVP window" and "plus-ones" lower on the page: *"Every term explains itself."*

**3. A bad file first (0:50–1:15)**
Drop **broken_guest_list.xlsx** on the upload zone.
*"If the file has problems, every problem gets its own card: which row, which guest, and how to fix it. And this line is the important one: nothing was sent to any guest."*
Point at **Download the template**.

**4. Upload the real list (1:15–1:35)**
Drop **demo_10_guests_capacity_8.xlsx**. The check mark draws in.
*"Ten guests, but only eight seats, and two VIPs. The invitations are already on their way."* Click **Open the event dashboard**.

**5. The dashboard (1:35–2:05)**
*"At the top is the event's journey, in Indian time: uploaded, invites sent, reminder one, reminder two, window closes, final headcount. Next to it is a live countdown."*
Point at the ring: *"This ring is the headcount out of 8 seats. VIP seats are in brass. It can never go over capacity."*
Point at the counts: *"Attending, waitlisted, declined, no reply, and waiting for clarification."*
Click **Outbox**, open the first invite: *"Every email is here. The subject starts with the event ID."*

**6. Simulate replies (2:05–2:50)**
Click the **Demo** tab. *"These demo buttons use exactly the same pipeline as a real email reply."* For each line: pick the guest, click the example chip (or type the text), then click **Send this reply**. Read the toast out loud:
- G002 Rohan: "yes with my wife" → *"Coming, bringing 1."*
- G003 Priya: "maybe, let me check" → *"Not sure yet: she gets exactly one clarifying email."*
- G004 Arjun: "yess +1" (with the typo) → *"Coming, bringing 1."*
- G005 Ananya: "leave me alone" → *"Opted out. She will never be emailed again."*
- G006 Vikram: "Coming with my husband and two kids, all veg" → *"A party of 4."*
- G007 Kavya: "yes +2" → *"A party of 3 doesn't fit, so she's waitlisted and told clearly."*

Click **Guests**, then click **"We understood: …"** under Vikram's reply:
*"Here is the AI's reading: what it understood, how sure it was, and why. The AI only describes the reply. The code decides the seats and the emails."*

**7. Close and the final report (2:50–3:25)**
Click **Demo**, then **Close RSVP now and send the final report**. Read the toast. Click **Final report**: the receipt prints in.
*"At the close, each VIP who never replied (here Neha, G001) is escalated to the host in a separate email. Then the host gets one Final headcount: one line per guest, the total including plus-ones, and the dietary counts. You can copy it or download it as a text file."*
Point at the journey: every step is now ticked.

**8. Wrap up (3:25–3:50)**
Click **How it works** in the header and scroll a little. *"Every rule is written in plain words here."*
Then show the GitHub repo page. *"The code is public, and Vercel deploys straight from this repo. A cron job wakes the app every minute, so reminders and the close happen on time even when nobody is watching. And the system only ever talks to guests and the host. It never contacts the caterer."*


## Live email (Gmail)
*"The invites you just saw went to the real guests from our Gmail account. When a guest replies by email, the app reads the inbox every minute, decides what the reply means, and answers in the same thread: a confirmation with the party size and dietary notes, the one clarifying question, or 'Noted, thank you'. Someone who declines is never emailed again."*
