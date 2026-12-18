-- True Count: one row of synced progress per user.
-- Run this once in the Supabase SQL editor of your project.

create table if not exists public.user_state (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  data       jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.user_state enable row level security;

-- Each user can read and write their own row and nothing else.
drop policy if exists "read own state" on public.user_state;
create policy "read own state" on public.user_state
  for select using ((select auth.uid()) = user_id);

drop policy if exists "insert own state" on public.user_state;
create policy "insert own state" on public.user_state
  for insert with check ((select auth.uid()) = user_id);

drop policy if exists "update own state" on public.user_state;
create policy "update own state" on public.user_state
  for update using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

drop policy if exists "delete own state" on public.user_state;
create policy "delete own state" on public.user_state
  for delete using ((select auth.uid()) = user_id);
