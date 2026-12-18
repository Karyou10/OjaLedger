-- OjaLedger Phase 2: Pending confirmations table
-- Stores multi-turn state (YES/NO confirmation or ambiguous customer choice)
-- per sender so both Web Chat and Twilio WhatsApp work reliably on serverless hosts.

create table if not exists public.pending_confirmations (
  sender_id text primary key,
  state text not null check (state in ('awaiting_confirmation', 'awaiting_customer_choice')),
  payload jsonb not null,
  raw_message text not null,
  created_at timestamptz not null default now()
);

alter table public.pending_confirmations enable row level security;
