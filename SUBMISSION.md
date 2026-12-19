# OjaLedger — Hackathon Submission Materials

**Event:** Kwara AI Summit 2.0 Hackathon (18–19 December 2026, Build Track)  
**Repository:** https://github.com/Karyou10/OjaLedger  
**Live App (Vercel):** https://ojaledger.vercel.app (Dashboard `/` & Web Chat `/chat`)

---

## 1. Project Title (under 80 characters)

```text
OjaLedger: WhatsApp AI Bookkeeper for Ilorin Market Traders
```

*(59 characters)*

---

## 2. Project Description (under 600 characters)

```text
OjaLedger is an AI bookkeeper for market traders in Ilorin, Nigeria. Traders send text or voice notes in English, Yoruba, or Pidgin—like "Mama Tunde took 2 bags of rice, paid 40k, owes 25k"—and OjaLedger extracts strict JSON via Gemini, shows a plain-language confirmation with transcript before saving, and updates a Postgres ledger (never storing balances—debt is always sales minus payments). A live dashboard tracks daily sales, debtors with one-tap wa.me payment reminders, and low-stock alerts, backed by a 93.3% (28/30) multilingual evaluation score.
```

*(563 characters)*

---

## 3. Two-Minute Demo Script

### Before stepping on stage (30-second prep)
- Reset clean fake demo data: `npm.cmd run seed`
- Have two browser tabs open side-by-side:
  1. Dashboard (`https://ojaledger.vercel.app/` — or local fallback `http://127.0.0.1:3000/` if venue Wi-Fi drops)
  2. Web Chat (`https://ojaledger.vercel.app/chat` — or `http://127.0.0.1:3000/chat`)

### Live Script (`2:00` total)

- **`0:00 – 0:20` | The Problem**  
  "Market traders in Ilorin record credit sales in paper notebooks or from memory—between serving customers, debts get forgotten and fast-moving stock runs out. OjaLedger turns the WhatsApp-style messages and voice notes traders already send in English, Yoruba, or Pidgin into a live, error-checked ledger."

- **`0:20 – 0:55` | Multilingual Sale + Safety Confirmation (`/chat`)**  
  - Type a Pidgin/English or Yoruba sale into Web Chat, e.g.:  
    `"Mama Tunde took 2 bags of rice, paid 40k, owes 25k."` *(or Yoruba: `"Mama Tunde gba apo iresi meji, o san egberun ogoji, o ku egberun meedogun"`)*  
  - Point out the amber **Review before saving** bubble:  
    `"Mama Tunde, 2 bags of Rice, paid 40,000, owes 25,000. Reply YES to save or NO to cancel."`  
  - Say: "It never writes silently to the database. Only after I tap **YES, Save** does it record a full sale entry, a payment entry, and deduct stock."  
  - Click **YES, Save** -> point to the green **Saved to ledger** confirmation showing Mama Tunde's updated debt (`₦50,000`) and Rice remaining (`10 bags`).

- **`0:55 – 1:25` | Voice Note + Live Chat Questions (`/chat`)**  
  - Click **Record Voice Note** (or **Upload Audio** with a pre-tested Pidgin/English clip) and show `Heard: "<transcript>"` right above the confirmation:  
    "One Gemini multimodal call transcribes the audio and extracts strict JSON—and displays what it heard so the trader can catch mistakes and hit **NO, Cancel**."  
  - Type `"Who owes me?"` -> show the instant plain-language debtors list matching the database.

- **`1:25 – 1:45` | Live Dashboard + One-Tap Reminder (`/`)**  
  - Click **Dashboard**: point out **Today's Ledger** updated immediately, **Debtors** sorted by balance with days since last entry, **Stock Levels** flagging low stock (`Beans`, `Garri`, `Noodles`), and hover/click **Remind on WhatsApp** (`wa.me` link with a polite pre-written balance reminder—no paid API call needed).

- **`1:45 – 2:00` | Engineering Discipline & Close**  
  - "Every feature was built in 9 reviewed phases with an honest `DEVLOG.md`, a 30-message English/Pidgin/Yoruba evaluation suite that jumped from **76.7% to 93.3%** after targeted fixes, and a swappable WhatsApp channel adapter ready for production."

---

## 4. Five-Slide Deck Outline

### Slide 1: Problem
- **Headline:** Paper notebooks leak cash for Ilorin market traders.
- **3 Bullets:**
  - Credit sales ("paid 40k, owes 25k") happen fast in English, Yoruba, and Pidgin—not inside accounting spreadsheets.
  - Forgotten balances mean lost capital; unmonitored stock causes sudden stockouts.
  - Traders already live on WhatsApp and voice notes, not complex ERP apps.
- **Visual:** One realistic trader quote (`"Mama Tunde took 2 bags of rice, paid 40k, owes 25k."`) vs. a messy notebook.

### Slide 2: Demo
- **Headline:** Speak or text naturally -> Confirm -> Ledger updates live.
- **3 Bullets:**
  - Multilingual text & single-call voice notes with `Heard: "..."` transcript + `YES/NO` safety check.
  - Chat questions answered live (`"Who owes me?"`, `"How many bags of rice remain?"`).
  - Simple dashboard with today's sales, low-stock alerts, and one-tap `wa.me` payment reminders.
- **Visual:** Side-by-side screenshots (`docs/screenshots/02-web-chat-polished-confirm.png` and `docs/screenshots/01-dashboard-polished.png`).

### Slide 3: How It Works
- **Headline:** Strict JSON AI + Immutable Ledger + Swappable Channel Adapter.
- **Architecture Flow:**  
  `WhatsApp (Twilio Webhook) / Web Chat (/chat)` -> `Shared Backend (handleIncomingMessage)` -> `Gemini 3.5 Flash Lite (Strict JSON Schema + Single-Call Audio)` -> `Pending Confirmation (Supabase)` -> `Postgres Ledger (customers, products, entries)` -> `Live Dashboard (/)`
- **Key Decisions:**
  - **No stored balances:** Debt is always `SUM(sales) - SUM(payments)` in whole naira integers; part payments write 1 `sale` + 1 `payment` row.
  - **Swappable channel adapter:** `src/lib/channels/types.ts` isolates Twilio (`X-Twilio-Signature` HMAC validation + Basic Auth media download) so Meta Cloud API or another channel drops in cleanly.

### Slide 4: How I Directed and Tested the AI
- **Headline:** Human-in-the-loop engineering: plan, approve, test, measure.
- **Concrete Proof:**
  - **Phased gates (Phases 0–8):** Approved an implementation plan before code in every phase; every build, test, bug, and decision logged in `DEVLOG.md`.
  - **Real debugging caught live:** Fixed deprecated `gemini-2.5-flash` 404 -> `gemini-3.5-flash-lite`; caught `twilio_2FA_recovery_code.txt` before commit; diagnosed Twilio One Console free-trial `21654: ContentSid Required` via Vercel Logs; fixed mobile `390px` debtor truncation found in browser testing.
  - **Measured eval improvement (30-message suite):**  
    - **Run 1 (Baseline):** `23/30` (**76.7%**) — found unit-label leakage (`"Garri (bag)"`), 15 RPM rate limits, and double `503` spikes.  
    - **Run 2 (After 3 approved fixes):** **`28/30` (93.3%)** — English `100%`, Pidgin `100%`, Yoruba `100%`, Hard edge cases `75%` (remaining 2 edge cases reported honestly).
  - **Honest voice benchmark:** English & Pidgin voice notes passed (`2/3`); synthetic English TTS mispronounced tonal Yoruba (`ogoji` vs `ogun`), proving why showing `Heard: "..."` before `YES` is essential.

### Slide 5: Next Steps
- **Headline:** From Ilorin foodstuff prototype to every market stall in Kwara.
- **4 Concrete Upgrades (driven by product review):**
  1. **Multi-unit retail conversion:** Support wholesale-to-retail units (e.g. `1 bag -> 200 cups / mudus`, `1 keg -> 25 bottles`) and unit-mismatch guards for small-quantity traders.
  2. **Multi-category market shops:** Quick onboarding beyond foodstuff—fabric (`yards`), cosmetics (`pieces`), provisions (`packs`/`tins`), hardware, and electronics.
  3. **Dedicated Nigerian ASR (`9jaLingo`):** Plug in localized speech-to-text for tonal Yoruba, Hausa, Igbo, and Nigerian Pidgin voice notes before Gemini JSON extraction.
  4. **Production WhatsApp:** Upgrade Twilio or drop a Meta WhatsApp Cloud API adapter behind `MessagingChannelAdapter` to unlock unrestricted outbound replies (while keeping `/chat` as offline/low-bandwidth fallback).

---

## 5. Evidence Checklist (Screenshots, Logs & Pass Rates to Show Judges)

### Verified Screenshots (fake data only — zero personal info)
1. **Polished Dashboard (`1280x800`):** `docs/screenshots/01-dashboard-polished.png`
2. **Polished Web Chat (Live `"Who owes me?"` + Amber Confirmation + `YES/NO` Strip):** `docs/screenshots/02-web-chat-polished-confirm.png`
3. **End-to-End Sale Confirmation -> Saved Ledger Update:** `docs/screenshots/03-web-chat-sale-saved.png`
4. **Pidgin Voice Note -> `Heard: "..."` Transcript + Confirmation:** `docs/screenshots/04-voice-note-transcript-confirm.png`

### Measured Pass Rates & Test Logs
- **Phase 2 Parser Suite (`scripts/test-parser.mjs`):** `13/13` (**100%**)
- **Phase 4 Chat Queries (`scripts/test-queries.mjs`):** `7/7` (**100%**)
- **Phase 5 Signed Twilio Webhook (`scripts/test-twilio-webhook.mjs`):** `6/6` (**100%**, including `403` forged-signature rejection)
- **Phase 6 Voice Notes (`scripts/test-voice.mjs`):** `2/3` (**66.7%** — English PASS, Pidgin PASS, synthetic English-TTS Yoruba benchmark documented honestly)
- **Phase 7 Multilingual Evaluation (`tests/eval-messages.json`, 30 cases):**
  - **Run 1 Baseline (`tests/eval-run1.json`):** `23/30` (**76.7%**)
  - **Run 2 Post-Fix (`tests/eval-run2.json`):** **`28/30` (93.3%)** — English `8/8`, Pidgin `7/7`, Yoruba `7/7`, Hard `6/8`

### Logs & Artifacts
- Full phase-by-phase build log & human decisions: `DEVLOG.md`
- Complete setup & run documentation: `README.md`
- Secret-free environment template: `.env.example`
- Live Vercel webhook verification: `POST https://ojaledger.vercel.app/api/webhook/twilio` returned HTTP `200` in 1.97–3.36s with valid `X-Twilio-Signature` (Twilio One Console trial outbound block `21654: ContentSid Required` logged transparently in `DEVLOG.md`).
