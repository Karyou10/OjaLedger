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
