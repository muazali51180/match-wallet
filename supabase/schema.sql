-- Match Wallet — Supabase Postgres + Realtime Schema
-- Admin / Owner Account: alimuaz952@gmail.com
-- Organization: https://supabase.com/dashboard/org/mzadpvnlvqlbvrljpfpw
-- Run this once in Supabase Dashboard -> SQL Editor -> New Query -> Run

create table if not exists public.match_wallet_teams (
  team_code text primary key,
  owner_email text not null default 'alimuaz952@gmail.com',
  team_name text not null,
  payload jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.match_wallet_teams enable row level security;

grant usage on schema public to anon, authenticated;
grant select, insert, update on table public.match_wallet_teams to anon, authenticated;

drop policy if exists "Anyone with team_code can read team" on public.match_wallet_teams;
create policy "Anyone with team_code can read team"
  on public.match_wallet_teams
  for select
  using (true);

drop policy if exists "Admin and cashiers can insert team" on public.match_wallet_teams;
create policy "Admin and cashiers can insert team"
  on public.match_wallet_teams
  for insert
  with check (true);

drop policy if exists "Admin and cashiers can update team" on public.match_wallet_teams;
create policy "Admin and cashiers can update team"
  on public.match_wallet_teams
  for update
  using (true)
  with check (true);

do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'match_wallet_teams'
  ) then
    alter publication supabase_realtime add table public.match_wallet_teams;
  end if;
end $$;
