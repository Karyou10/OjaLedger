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
