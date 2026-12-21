-- Run in the Supabase SQL editor before implementing cloud sync.
-- Each authenticated user owns one versioned workspace snapshot.
create table if not exists public.finance_workspaces (
 user_id uuid primary key references auth.users(id) on delete cascade,
 data jsonb not null default '{}'::jsonb,
 revision bigint not null default 1,
 updated_at timestamptz not null default now()
);
alter table public.finance_workspaces enable row level security;
create policy "Read own workspace" on public.finance_workspaces for select to authenticated using (auth.uid() = user_id);
create policy "Insert own workspace" on public.finance_workspaces for insert to authenticated with check (auth.uid() = user_id);
create policy "Update own workspace" on public.finance_workspaces for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Delete own workspace" on public.finance_workspaces for delete to authenticated using (auth.uid() = user_id);
