# OjaLedger

WhatsApp AI bookkeeper for market traders in Ilorin, Nigeria. Traders send text or voice notes in English, Yoruba, or Pidgin to record sales, payments, and restocks, check stock or debtors, and view everything on a simple dashboard.

## Prerequisites

- Node.js 20+ (with `npm`)
- A [Supabase](https://supabase.com) project (Postgres database)
- A [Google AI Studio](https://aistudio.google.com) API key (Gemini)
- A [Twilio](https://console.twilio.com) account with the WhatsApp Sandbox activated
- A [Vercel](https://vercel.com) account for deployment

## Setup

1. Install dependencies:

   ```bash
   npm install
   ```

   > On Windows PowerShell where script execution is restricted, run `npm.cmd install` instead of `npm install`.

2. Create your local environment file from the template:

   ```bash
   cp .env.example .env.local
   ```

   On Windows PowerShell:

   ```powershell
   Copy-Item .env.example .env.local
   ```

3. Open `.env.local` and fill in your real keys (never commit `.env.local` to Git):

   - `NEXT_PUBLIC_SUPABASE_URL` — Supabase Project URL (**Project Settings** -> **API**)
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY` — Supabase `anon` public key
   - `SUPABASE_SERVICE_ROLE_KEY` — Supabase `service_role` key
   - `GEMINI_API_KEY` — Google AI Studio API key
   - `TWILIO_ACCOUNT_SID` — Twilio Account SID
   - `TWILIO_AUTH_TOKEN` — Twilio Auth Token
   - `TWILIO_WHATSAPP_NUMBER` — Twilio WhatsApp Sandbox number (e.g. `whatsapp:+14155238886`)

## Database Setup & Seed Data

1. Open your Supabase project -> **SQL Editor** -> **New query**.
2. Run `supabase/migrations/001_initial_schema.sql` and `supabase/migrations/002_pending_confirmations.sql`.
3. Seed fake test data (safe to re-run; clears and re-inserts demo rows):

   ```bash
   npm run seed
   ```

   (Or `npm.cmd run seed` on Windows PowerShell.)

## Run Locally

Start the development server:

```bash
npm run dev
```

(Or `npm.cmd run dev` on Windows PowerShell.)

Then open:

- Dashboard: http://localhost:3000
- Web Chat: http://localhost:3000/chat
- Database health check: http://localhost:3000/api/health

## Test Parser (Phase 2)

With the server running locally on port 3000, run the 13-message parser test suite:

```bash
npm run test:parser
```

## WhatsApp Webhook (Twilio Sandbox)

- Webhook endpoint: `POST /api/webhook/twilio` (validates `X-Twilio-Signature` via `TWILIO_AUTH_TOKEN` and shares the exact same `handleIncomingMessage()` backend as `/chat`).
- Local webhook test (uses signed requests without spending Twilio trial credits):

  ```bash
  npm run test:webhook
  ```

## Voice Notes (Phase 6)

- Single-call Gemini multimodal transcription + JSON extraction works on both:
  - **WhatsApp voice notes:** `POST /api/webhook/twilio` downloads `MediaUrl0` using Twilio Basic Auth (`TWILIO_ACCOUNT_SID` + `TWILIO_AUTH_TOKEN`).
  - **Web Chat (`/chat`):** click **Record Voice Note** (browser mic) or **Upload Audio** (`.ogg`, `.mp3`, `.wav`, `.m4a`, `.webm`), posting to `POST /api/chat/audio`.
- Every voice-note confirmation includes `Heard: "<transcript>"` so the trader can check for mistakes before replying `YES`.
- Test voice notes locally (synthesized English/Pidgin/Yoruba WAV clips, or pass a custom audio file path):

  ```bash
  npm run test:voice
  node scripts/test-voice.mjs path/to/voice-note.ogg
  ```

## Multilingual Evaluation Suite (Phase 7)

Run all 30 evaluation cases across English, Pidgin, Yoruba, and hard edge cases (`tests/eval-messages.json`) with the server running on port 3000:

```bash
npm run eval
```

- **Run 1 (baseline):** `23/30` (`76.7%`) — saved in `tests/eval-run1.json`
- **Run 2 (after approved fixes):** `28/30` (`93.3%`) — saved in `tests/eval-run2.json`

- **Twilio Sandbox limits to keep in mind:**
  - Max 1 outgoing message every 3 seconds.
  - Only phone numbers that joined the sandbox can receive messages.
  - Sandbox join expires after 3 days (re-send the join code if needed).
  - Free-form replies only work within 24 hours of the user's last incoming message.
  - Trial accounts have a limited free WhatsApp allowance—use `/chat` for bulk testing.

When `.env.local` has valid Supabase credentials, `/api/health` returns:

```json
{ "ok": true, "database": "connected", "keyType": "service_role" }
```

## Build & Lint

```bash
npm run lint
npm run build
```
