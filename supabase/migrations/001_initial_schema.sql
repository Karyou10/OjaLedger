-- OjaLedger Phase 1: Initial Ledger Schema
-- Ledger design: customer debts are never stored; debt = SUM(sales) - SUM(payments).
-- Money is stored as whole naira integers.

create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  phone text,
  created_at timestamptz not null default now()
);

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  unit text not null,
  stock_quantity integer not null default 0 check (stock_quantity >= 0),
  low_stock_threshold integer not null default 5 check (low_stock_threshold >= 0)
);

create table if not exists public.entries (
  id uuid primary key default gen_random_uuid(),
  type text not null check (type in ('sale', 'payment', 'restock')),
  customer_id uuid references public.customers(id) on delete set null,
  product_id uuid references public.products(id) on delete set null,
  quantity integer check (quantity is null or quantity > 0),
  amount integer not null check (amount >= 0),
  created_at timestamptz not null default now(),
  raw_message text
);

-- Indexes for fast debt calculation, stock lookups, and daily sales summaries
create index if not exists idx_entries_customer_id on public.entries (customer_id);
create index if not exists idx_entries_product_id on public.entries (product_id);
create index if not exists idx_entries_created_at on public.entries (created_at desc);
create index if not exists idx_entries_type on public.entries (type);

-- Enable Row Level Security with no public anon policies so only server-side
-- API routes using the Supabase secret / service_role key can read or write.
alter table public.customers enable row level security;
alter table public.products enable row level security;
alter table public.entries enable row level security;
