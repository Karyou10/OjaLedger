# OjaLedger Development Log

## Phase 0: Setup

- **Phase name:** Phase 0 — Setup
- **What I asked for:** Read the workflow, confirm accounts/keys (Supabase, Google AI Studio / Gemini, Vercel, Twilio WhatsApp Sandbox), scaffold the Next.js TypeScript project, create `.env.example`, `.gitignore`, `README.md`, and `DEVLOG.md`, connect to Supabase, and stop for review.
- **What you built:**
  - Next.js 15 (App Router, TypeScript, Tailwind CSS v4, ESLint) project in the workspace root (`package.json`, `tsconfig.json`, `next.config.ts`, `postcss.config.mjs`, `eslint.config.mjs`).
  - `.env.example` with placeholder variable names only (Supabase, Gemini, Twilio) and `.gitignore` excluding `.env*`, `node_modules/`, and `.next/`.
  - Supabase server helper (`src/lib/supabase.ts`) and database health check route (`src/app/api/health/route.ts`).
  - Minimal Phase 0 home page (`src/app/page.tsx`, `src/app/layout.tsx`, `src/app/globals.css`).
  - `README.md` with install, `.env.local` setup, and run commands.
- **What failed or needed correcting:**
  - Windows PowerShell execution policy blocked `npm.ps1`; switched to `npm.cmd` and noted this in `README.md`.
  - First `npm.cmd install` attempt was blocked inside the network-isolated sandbox (HTTP 403); re-ran with network access and installed 335 packages cleanly.
  - Caught `twilio_2FA_recovery_code.txt` in `git status` before staging; added `*recovery_code*.txt` to `.gitignore` so it is never committed.
- **How you tested it, and the result:**
  - `npm.cmd run lint`: passed with 0 errors and 0 warnings.
  - `npm.cmd run build`: passed (TypeScript check, linting, static page generation, and `/api/health` route compiled cleanly).
  - Started the built server locally (`next start`) and probed `/` (HTTP 200, contains `OjaLedger`) and `/api/health`:
    - Before `.env.local` was filled: HTTP 503 with clear `not_configured` JSON error.
    - After adding Supabase credentials to `.env.local` (base project URL without `/rest/v1/`, publishable key, and secret key): HTTP 200 with `{"ok":true,"database":"connected","keyType":"service_role"}`.
- **Human decisions:**

## Phase 1: Database and Seed Data

- **Phase name:** Phase 1 — Database and Seed Data
- **What I asked for:** Create the Postgres ledger schema (`customers`, `products`, `entries`) without stored balances, plus a repeatable seed script with fake Ilorin market customers, products, and ledger entries.
- **What you built:**
  - SQL migration in `supabase/migrations/001_initial_schema.sql` creating `customers`, `products`, and `entries` with whole-naira integer amounts, type/range checks, foreign keys, indexes, and Row Level Security enabled for server-only access.
  - Shared TypeScript interfaces in `src/lib/types.ts`.
  - Repeatable fake-data seed script in `scripts/seed.mjs` (wired to `npm run seed` in `package.json`) inserting 5 fake customers (`2348000000001`–`2348000000005`), 5 market products (3 flagged low-stock), and 13 ledger entries (restocks, full sales, part-payment sale+payment pairs, and standalone debt payment).
  - Updated `README.md` with SQL migration and seed instructions.
- **What failed or needed correcting:**
  - User initially asked to proceed with Phase 2; clarified that Phase 1 (database schema and seed data) comes first and got plan approval before writing files.
  - First `npm.cmd run seed` attempt failed inside the network-isolated sandbox (`TypeError: fetch failed`); re-ran with network access and succeeded.
- **How you tested it, and the result:**
  - `npm.cmd run lint`: passed (`0` errors, `0` warnings).
  - `npm.cmd run build`: passed cleanly.
  - Applied `001_initial_schema.sql` in the live Supabase SQL Editor (succeeded).
  - Ran `npm.cmd run seed` against live Supabase: inserted 5 customers, 5 products, and 13 entries; verified dynamically calculated debts (`Mama Tunde` ₦25,000, `Baba Sikiru` ₦18,000, `Mama Tope` ₦12,000, `Alhaja Risikat` ₦0, `Chinedu Okafor` ₦0) and low-stock flags (`Garri`, `Beans`, `Noodles`).
- **Human decisions:**

## Phase 2: Parsing Pipeline (Text Only) & Web Chat

- **Phase name:** Phase 2 — Parsing Pipeline (Text Only) & Web Chat
- **What I asked for:** Build the message-to-JSON parser, YES/NO confirmation and ambiguous-name flow, ledger save + stock update logic, and `/chat` web interface sharing the exact same backend code; test with the example message plus 10+ variations.
- **What you built:**
  - `supabase/migrations/002_pending_confirmations.sql` to store pending confirmations and customer-choice follow-ups in Supabase (reliable across serverless requests on Vercel for both Web Chat and WhatsApp).
  - `src/lib/parser.ts` using `@google/genai` (`gemini-3.5-flash-lite`) with strict JSON schema output covering all 6 intents (`record_sale`, `record_payment`, `restock`, `query_debtors`, `query_stock`, `unclear`), English/Yoruba/Pidgin numbers, and runtime validation.
  - `src/lib/ledger.ts` with loose customer & product matching (detecting ambiguous names like `"Mama T"`), `total = paid + owed` resolution, plain-language confirmation formatting, ledger entry saving (`sale` + `payment` pairs on part payments), and stock updates.
  - `src/lib/chat-handler.ts` as the single shared backend entry point (`handleIncomingMessage`) for Web Chat now and Twilio WhatsApp in Phase 5.
  - `src/app/api/chat/route.ts`, `src/app/chat/page.tsx` (web chat UI with YES/NO quick buttons on confirmation), updated `src/app/page.tsx`, and `scripts/test-parser.mjs` (`npm run test:parser`).
- **What failed or needed correcting:**
  - Initial parser test returned HTTP 404 from Gemini API because `models/gemini-2.5-flash` is deprecated for new keys; switched the default model in `src/lib/parser.ts` to `gemini-3.5-flash-lite` (as recommended by the API error) and rebuilt.
  - First test run inside the network-isolated sandbox hit `fetch failed` reaching Supabase/Gemini; re-ran with network access and passed.
- **How you tested it, and the result:**
  - `npm.cmd run lint` and `npm.cmd run build`: passed with 0 errors and 0 warnings.
  - Applied `002_pending_confirmations.sql` in live Supabase SQL Editor (succeeded).
  - Ran `scripts/test-parser.mjs` against live `/api/chat` + Gemini + Supabase: **13/13 passed** (English part payment, spelled-out numbers + commas, `N56000` cash, Pidgin part payment, Pidgin full credit, Yoruba with Yoruba numbers, ambiguous `"Mama T"`, English payment, Yoruba/Pidgin payment, restock, `query_debtors`, `query_stock`, and unclear missing-amount message).
  - Tested `/chat` end-to-end in a real browser on `http://localhost:3000/chat`: sent `"Mama Tunde took 2 bags of rice, paid 40k, owes 25k."`, verified confirmation prompt and `YES, Save`/`NO, Cancel` buttons, clicked `YES, Save`, and confirmed reply `"Saved! Mama Tunde's total debt is now ₦50,000. Rice remaining: 10 bags."` with 0 console/network errors. Screenshot saved at `browser_evidence/14c6622b-875f-42bd-9bfc-f705c2535f36/final_step_6.png`.
- **Human decisions:**

## Phase 3: Dashboard

- **Phase name:** Phase 3 — Dashboard
- **What I asked for:** Build the live dashboard with debtors list (amount owed, days since last entry, one-tap `wa.me` reminder button), stock list with low-stock flags, and today's sales summary; verify in the browser that an entry made in Web Chat updates the dashboard.
- **What you built:**
  - `src/lib/dashboard.ts` computing live ledger aggregations from Supabase (Africa/Lagos UTC+1 calendar day for today's sales/collections, dynamic customer debts `SUM(sales) - SUM(payments)`, days since last entry, pre-filled polite `https://wa.me/<phone>?text=...` links, and low-stock flags).
  - `src/app/api/dashboard/route.ts` (`GET /api/dashboard`, `force-dynamic`, `no-store`).
  - Live server-rendered Dashboard on `src/app/page.tsx` (`force-dynamic`) with Today's Sales Summary, Debtors list with one-tap WhatsApp reminder links, and Stock Levels with `LOW STOCK` badges.
  - Updated `src/app/chat/page.tsx` header button label to `Dashboard` and updated `README.md`.
- **What failed or needed correcting:**
  - In the browser test, `http://localhost:3000` was intercepted by a stale PWA Service Worker from a previous unrelated app cached in the browser profile; switching to `http://127.0.0.1:3000` hit the running Next.js server cleanly.
  - One live `POST /api/chat` request hit a transient Gemini `503 UNAVAILABLE` ("high demand") error; the UI displayed a clear error without crashing, and retrying immediately succeeded (`HTTP 200`).
- **How you tested it, and the result:**
  - `npm.cmd run lint` and `npm.cmd run build`: passed (`0` errors, `0` warnings).
  - Reset fake seed data (`npm.cmd run seed`).
  - Browser end-to-end test on `http://127.0.0.1:3000/`:
    - Verified initial Dashboard: Today's Sales `₦102,000` (2 sales), Collected Today `₦90,000`, Total Owed `₦55,000` across 3 debtors, 3 Low Stock Alerts (Beans 4, Garri 3, Noodles 2), Rice `12 bags`.
    - Inspected Mama Tunde's reminder link `href`: confirmed `https://wa.me/2348000000001?text=Good%20day%20Mama%20Tunde...` with polite ₦25,000 balance reminder.
    - Clicked `Open Web Chat`, sent `"Baba Sikiru took 1 bag of rice, paid 20k, owes 15k."`, clicked `YES, Save` -> confirmed `"Saved! Baba Sikiru's total debt is now ₦33,000. Rice remaining: 11 bags."`.
    - Clicked `Dashboard` and verified immediate live update without manual reload: Today's Sales `₦137,000` (3 sales), Collected Today `₦110,000`, Total Owed `₦70,000`, Baba Sikiru `₦33,000` (`Last entry: Today`), Rice `11 bags`.
    - Screenshot saved at `browser_evidence/702fd6f2-c6dd-4b34-be23-53c78df81d29/final_step_20.png`.
- **Human decisions:**

## Phase 4: Questions in Chat

- **Phase name:** Phase 4 — Questions in Chat
- **What I asked for:** Handle `query_debtors` and `query_stock` in chat with clear, plain-language answers backed by the live ledger.
- **What you built:**
  - `src/lib/queries.ts` reusing `getDashboardData()` and loose customer/product matchers to answer general or customer-specific debtor queries (including paid-up `₦0` customers and ambiguous names like `"Mama T"`) and general or item-specific stock queries (including `[LOW STOCK]` flags).
  - Updated `src/lib/chat-handler.ts` to replace Phase 2 placeholders with `answerDebtorsQuery()` and `answerStockQuery()`.
  - Added a 1-retry guard (1.5s backoff) in `src/lib/parser.ts` strictly for transient Gemini `503 UNAVAILABLE` high-demand errors.
  - Added `scripts/test-queries.mjs` (`npm run test:queries`) to test 7 live chat query cases against `/api/chat` and `/api/dashboard`.
- **What failed or needed correcting:**
  - Nothing failed during Phase 4 implementation or testing.
- **How you tested it, and the result:**
  - `npm.cmd run lint` and `npm.cmd run build`: passed (`0` errors, `0` warnings).
  - Ran `node scripts/test-queries.mjs` against the live production server: **7/7 passed** (general `"Who owes me?"`, specific `"Mama Tunde"`, paid-up `"Alhaja Risikat"`, ambiguous `"Mama T"`, specific `"Rice"`, low-stock Pidgin `"Garri"`, and full stock check).
  - Tested `/chat` in a real browser (`http://127.0.0.1:3000/chat`): sent `"Who owes me?"` and `"How many bags of rice remain?"`, verified both plain-language replies rendered cleanly with no YES/NO buttons and HTTP `200` responses. Screenshot saved at `browser_evidence/ef91fd12-1181-4888-b674-c7ae194b1eae/final_step_6.png`.
- **Human decisions:**

## Phase 5: Real WhatsApp through Twilio Sandbox

- **Phase name:** Phase 5 — Real WhatsApp through Twilio Sandbox
- **What I asked for:** Add a Twilio WhatsApp Sandbox webhook route behind a swappable channel adapter reusing the exact same backend as Web Chat, validate `X-Twilio-Signature`, push/deploy to Vercel, and provide exact console steps for Vercel and Twilio.
- **What you built:**
  - `src/lib/channels/types.ts` defining the small swappable `MessagingChannelAdapter` interface.
  - `src/lib/channels/twilio.ts` implementing Twilio form parsing (`From`, `Body`, `NumMedia`, `MediaUrl0`, `MediaContentType0`), HMAC-SHA1 `X-Twilio-Signature` validation (using `node:crypto` with Vercel `x-forwarded-proto`/`x-forwarded-host` support), XML-escaped TwiML reply responses, and an outbound REST send helper.
  - `src/app/api/webhook/twilio/route.ts` delegating incoming WhatsApp messages directly to the shared `handleIncomingMessage()` function (same code as `/api/chat`), with clean Phase 6 notice for audio attachments and non-crashing error replies.
  - `scripts/test-twilio-webhook.mjs` (`npm run test:webhook`) testing signed local webhook calls without spending Twilio trial quota.
  - Updated `README.md` with webhook details and Twilio Sandbox limits.
- **What failed or needed correcting:**
  - `*.vercel.app` timed out on the local Nigerian ISP (known routing issue), while `ojaledger.vercel.app` loaded cleanly on another device and Vercel logs confirmed `POST /api/webhook/twilio` returned HTTP `200` in 1.97s.
  - Twilio One Console's WhatsApp Tryout number (`+1 737 250 8034`) did not deliver inline TwiML `<Response><Message>` replies back to WhatsApp (its own auto-reply used `Direction: Outbound API`). Updated `src/lib/channels/twilio.ts` and `src/app/api/webhook/twilio/route.ts` to send replies via Twilio's Messages REST API (using the incoming `AccountSid` and `To` sandbox number) and acknowledge the webhook with `<Response/>` (falling back to TwiML if REST fails), plus handled `join ...` sandbox handshakes cleanly.
  - Corrected `TWILIO_ACCOUNT_SID` in `.env.local` to the 34-character `AC...` Account SID.
- **How you tested it, and the result:**
  - `npm.cmd run lint` and `npm.cmd run build`: passed (`0` errors, `0` warnings).
  - Ran `scripts/test-twilio-webhook.mjs` against live `next start` + Supabase + Gemini: **6/6 passed** (`GET` readiness check, `403` rejection of forged signature, live signed `"Who owes me?"` TwiML reply, signed sale confirmation TwiML, signed `"NO"` cancel TwiML, and audio attachment Phase 6 placeholder).
  - Deployed to Vercel (`https://ojaledger.vercel.app`) and tested live end-to-end:
    - Live Dashboard (`/`) and Web Chat (`/chat` + `POST /api/chat`) returned HTTP `200` on production Vercel.
    - Real WhatsApp message from phone (`Who owes me`) reached `POST https://ojaledger.vercel.app/api/webhook/twilio`, passed `X-Twilio-Signature`, ran Gemini + Supabase in 1.97–3.36s, and returned HTTP `200`.
    - Outbound free-form WhatsApp replies were blocked by Twilio One Console's free trial account (`HTTP 400 — code 21654: ContentSid Required`), and Classic Sandbox URL redirected back to One Console. Verified `*.vercel.app` also timed out on the local Nigerian ISP while loading cleanly on another network.
- **Human decisions:** Chose Option 1 — keep the verified Twilio webhook, document the Twilio One Console free-trial `21654` restriction, and use `/chat` (adding voice recording/upload in Phase 6 alongside Twilio `MediaUrl0`) as the interactive demo fallback.

## Phase 6: Voice Notes

- **Phase name:** Phase 6 — Voice Notes
- **What I asked for:** Support voice notes via single-call audio transcription + JSON extraction, downloading protected Twilio `MediaUrl0` audio with Basic Auth, adding voice recording/upload to Web Chat, and showing the transcript in the confirmation reply so the trader can catch mistakes.
- **What you built:**
  - `src/lib/parser.ts`: added `parseTraderAudioMessage()` (single `gemini-3.5-flash-lite` multimodal call returning `transcript` + strict bookkeeping JSON), MIME normalization (stripping `;codecs=opus` params), and 10 MB size validation.
  - `src/lib/chat-handler.ts`: refactored shared pipeline into `processParsedMessage()` and added `handleIncomingAudioMessage()` so voice notes reuse 100% of the same confirmation, ambiguity, query, and save logic and always prepend `Heard: "<transcript>"`.
  - `src/lib/channels/twilio.ts` and `src/app/api/webhook/twilio/route.ts`: added `downloadTwilioMedia()` (HTTP Basic Auth with Account SID + Auth Token) and replaced the Phase 5 placeholder with live audio processing.
  - `src/app/api/chat/audio/route.ts` and `src/app/chat/page.tsx`: added multipart audio upload endpoint plus **Record Voice Note** (`MediaRecorder`) and **Upload Audio** buttons in `/chat`.
  - `scripts/test-voice.mjs` (`npm run test:voice`), updated `scripts/test-twilio-webhook.mjs`, and updated `README.md`.
- **What failed or needed correcting:**
  - Synthesizing Yoruba through Windows' built-in English TTS voice mispronounced `"egberun ogoji"` (40k) as `"egberun ogun"` (20k) and `"Mama Tunde"` as `"Mama Ton"`, causing the Yoruba synthetic TTS test to extract 20k instead of 40k; because the transcript was displayed (`Heard: "..."`) and ambiguous `"Mama T"` triggered disambiguation, the trader could spot the mistake before saving. Real native Yoruba human speech should still be spot-tested via `/chat`'s **Record Voice Note** button.
- **How you tested it, and the result:**
  - `npm.cmd run lint` and `npm.cmd run build`: passed (`0` errors, `0` warnings).
  - `node scripts/test-voice.mjs` against live `next start` + Gemini + Supabase (**2/3 passed**, honest benchmark):
    - **English voice note:** PASS — exact parse (`Mama Tunde`, `2 bags of Rice`, paid `40,000`, owes `25,000`) with `Heard: "..."` prefix.
    - **Pidgin voice note:** PASS — exact parse (`Chinedu Okafor`, `3 cartons of Noodles`, paid `15,000`, owes `12,000`) with `Heard: "..."` prefix.
    - **Yoruba voice note (Windows English TTS):** FAIL on amount/qty (`20,000` vs `40,000`, qty `1` vs `2`) due to English TTS pronunciation; correctly recognized `record_sale` of `Rice` and `15,000` owed, and displayed transcript + customer disambiguation so wrong values would not be saved.
  - `node scripts/test-twilio-webhook.mjs`: **6/6 passed** (including graceful non-crashing handling when a fake `MediaUrl0` download fails).
  - Browser UI test on `http://127.0.0.1:3000/chat`: uploaded `pidgin-sale.wav`, verified `Heard: "Chinedu carry three carton indomie, drop 15,000, remain 12,000"` + confirmation + `YES, Save`/`NO, Cancel` buttons, clicked `NO, Cancel` -> `Cancelled. Nothing was saved.`. Screenshot: `browser_evidence/fdb8fc3a-0c09-40b3-9385-a4207f554ca4/final_step_8.png`.
- **Human decisions:**

## Phase 7: Evaluation Set

- **Phase name:** Phase 7 — Evaluation Set
- **What I asked for:** Create `tests/eval-messages.json` with ~30 messages across English, Yoruba, Pidgin, and hard edge cases, run a baseline evaluation, propose fixes, apply only approved fixes, re-run, and record both pass rates.
- **What you built:**
  - `tests/eval-messages.json`: 30 labeled test cases (8 English, 7 Nigerian Pidgin, 7 Yoruba, 8 hard/mixed/edge cases including code-switching, spelled-out & Yoruba numbers, ambiguous `"Mama T"`, brand-new customer, missing amount, inconsistent math, unknown product, and non-bookkeeping chatter).
  - `scripts/run-eval.mjs` (`npm run eval`) executing all 30 cases against live `/api/chat` (cancelling pending actions with `NO` so ledger rows remain untouched) and saving JSON reports (`tests/eval-run1.json`, `tests/eval-run2.json`).
  - Applied 3 user-approved fixes between Run 1 and Run 2:
    1. `src/lib/parser.ts`: removed `(unit)` suffixes from the known-products prompt list, instructed bare product names, and stripped trailing `(...)` in `validateParsedMessage()`.
    2. `src/lib/parser.ts`: increased transient Gemini `503 UNAVAILABLE` retry budget from 1 retry (`1.5s`) to 3 retries with backoff (`1.5s`, `3s`, `5s`).
    3. `scripts/run-eval.mjs`: paced bulk eval calls at `4.5s` (~13 req/min, under Gemini's 15 RPM free-tier limit) with a 1-time 60s wait on `429`.
- **What failed or needed correcting:**
  - **Run 1 (`23/30`, `76.7%`):** 3 prompt-format leaks (`"Garri (bag)"`, `"Noodles (carton)"`), 3 free-tier 15 RPM `429` errors (`hd-02`, `hd-03`, `hd-05`), and 1 double-consecutive `503` spike (`hd-07`).
  - **Run 2 (`28/30`, `93.3%`):** 2 remaining failures:
    - `hd-06` (`"for 60k, paid 30k, owes 20k"`): Gemini silently changed `total_amount` to `50000` (`30k + 20k`) instead of keeping `60000` for our math-mismatch guard (the YES/NO confirmation still surfaces `paid 30,000, owes 20,000` before saving).
    - `hd-07` (`"2 bags of sugar"`): Gemini correctly set `intent: "unclear"` and asked `"Sugar is not a recognized product. Did you mean Beans, Garri, Groundnut Oil, Noodles, or Rice?"`, failing only our strict substring check for `"Available items"`.
- **How you tested it, and the result:**
  - `npm.cmd run lint` and `npm.cmd run build`: passed (`0` errors, `0` warnings).
  - **Run 1 (baseline, `tests/eval-run1.json`):** **`23/30` (`76.7%`)** — English `6/8` (`75.0%`), Pidgin `6/7` (`85.7%`), Yoruba `7/7` (`100.0%`), Hard `4/8` (`50.0%`).
  - **Run 2 (post-fix, `tests/eval-run2.json`):** **`28/30` (`93.3%`)** — English `8/8` (`100.0%`), Pidgin `7/7` (`100.0%`), Yoruba `7/7` (`100.0%`), Hard `6/8` (`75.0%`).
- **Human decisions:** Approved all 3 fixes between Run 1 and Run 2. Flagged two real market product gaps after reviewing the system: (1) small-quantity retail sales in cups/mudus/bottles vs. wholesale bags/kegs need unit conversion, and (2) market traders sell many non-food goods beyond the 5 seeded food items. Decided to keep the tested 93.3% codebase frozen for Day 2 submission and feature multi-unit retail conversion + multi-category onboarding on Slide 5 (Next Steps).

## UI Polish Pass: Dashboard & Web Chat (Impeccable + Emil Design Eng + Taste Skill)

- **Phase name:** Pre-Phase 8 UI Polish — Dashboard & Web Chat
- **What I asked for:** Install `impeccable`, `emilkowalski/skills`, and `Leonxlnx/taste-skill`, and apply them to refine the Dashboard (`/`) and Web Chat (`/chat`) design and feel before Phase 8 submission.
- **What you built:**
  - `src/app/layout.tsx` & `src/app/globals.css`: loaded `Plus Jakarta Sans` via `next/font/google`, added mobile-native viewport (`viewportFit: "cover"`, `interactiveWidget: "resizes-content"`, `themeColor: "#064E3B"`), eliminated 300ms tap delay (`touch-action: manipulation`) & tap flash (`-webkit-tap-highlight-color: transparent`), prevented iOS input focus zoom (`16px` on coarse pointers), added custom `--ease-out` tactile `.pressable` (`scale(0.97)` on `:active`), subtle `.msg-enter` bubble entrance with `prefers-reduced-motion` support, themed selection/focus rings, and `overscroll-behavior: contain` on the chat feed.
  - `src/app/page.tsx` & `src/components/RefreshButton.tsx`: unified the 4 floating KPI cards + eyebrow kicker into one crisp bordered `Today's Ledger` summary strip with `tabular-nums`, Lagos date/update timestamp, in-place `router.refresh()` button, consistent stroke inline SVG icons, subtle red row tint for low-stock items, and stacked mobile debtor rows so customer names never truncate on narrow screens.
  - `src/app/chat/page.tsx`: upgraded to a `100dvh` mobile-native shell with safe-area padding, visually distinct states (`Review before saving` amber draft vs. `Saved to ledger` emerald result), draft retention on network/API failure, live recording timer, and `44px` tactile YES/NO buttons.
  - `.gitignore`: ignored local AI skill folders (`.agent/`, `.agents/`, `.claude/`, `.cursor/`, `.gemini/`).
- **What failed or needed correcting:**
  - Initial ESLint check flagged `<a href="/">` (`@next/next/no-html-link-for-pages`); replaced with `src/components/RefreshButton.tsx` using `useRouter().refresh()`.
  - Mobile (`390x844`) browser inspection caught header brand truncation (`"OjaLed..."`) and debtor name truncation (`"Ma..."`), plus uneven desktop summary hairlines; fixed with responsive `"Chat"` mobile label, stacked mobile debtor cards, and explicit uniform borders.
- **How you tested it, and the result:**
  - `npm.cmd run lint`: passed (`0` errors, `0` warnings).
  - `npm.cmd run build`: passed cleanly with `Plus Jakarta Sans` bundled.
  - Browser verification at both mobile (`390x844`) and desktop (`1280x800`) on `http://127.0.0.1:3000/` and `/chat`: zero horizontal overflow, zero truncation, uniform summary hairlines, working in-place `Refresh`, crisp `Review before saving` amber bubble + `YES, Save`/`NO, Cancel` strip, and zero console errors.
  - Screenshots saved: Dashboard (`browser_evidence/ec66be7c-ad8f-4ca9-9f0a-7855d06ad7a6/final_step_25.png`), Web Chat (`browser_evidence/3b2143c8-27b8-401c-aac3-93c5f25fb6ae/final_step_8.png`).
  - Note: Real-phone hardware feel (sticky hover, tap flash, software keyboard resize on iOS/Android) must still be spot-checked on a physical phone.
- **Human decisions:**

## Phase 8: Submission Materials

- **Phase name:** Phase 8 — Submission Materials
- **What I asked for:** Draft the hackathon title (<80 chars), description (<600 chars), 2-minute demo script, 5-slide outline (problem, demo, how it works, how I directed and tested the AI, next steps), and collect all verified screenshots, logs, and pass rates.
- **What you built:**
  - `SUBMISSION.md` containing the verified 59-character title, 563-character description, timed 2-minute live demo script (with local fallback instructions), 5-slide deck outline (incorporating multi-unit retail conversion, multi-category shops, 9jaLingo ASR, and production WhatsApp), and complete evidence checklist.
  - Packaged 4 verified fake-data screenshots into `docs/screenshots/` (`01-dashboard-polished.png`, `02-web-chat-polished-confirm.png`, `03-web-chat-sale-saved.png`, `04-voice-note-transcript-confirm.png`).
  - Added `skills-lock.json` to `.gitignore` so `git status` stays spotless.
- **What failed or needed correcting:**
  - Initial manual character estimate for description was 558 vs. actual measured 563 characters; updated the note in `SUBMISSION.md` to match the verified count (`563 < 600`).
- **How you tested it, and the result:**
  - Programmatically verified character limits: Title = `59` chars (`< 80`), Description = `563` chars (`< 600`).
  - Ran a repo-wide secret and PII scan across all tracked files + `SUBMISSION.md`: `0` hits (no `.env.local`, no API keys, no real phone numbers).
  - Verified all Definition of Done artifacts exist: `README.md`, `.env.example`, `DEVLOG.md`, `SUBMISSION.md`, `tests/eval-messages.json`, `tests/eval-run1.json`, `tests/eval-run2.json`, and `docs/screenshots/*.png`.
- **Human decisions:**
