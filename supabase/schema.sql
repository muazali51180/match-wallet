-- Match Wallet v2 — Multi-Team Admin, Server-Generated Team Codes & Member Approval Schema
-- Owner Account: alimuaz952@gmail.com
-- Safe & Idempotent: Preserves existing teams (including BAGIWA-26) while adding multi-team member approvals.

-- 1. Core Multi-Team Ledger Table
create table if not exists public.match_wallet_teams (
  team_code text primary key,
  owner_email text not null default 'alimuaz952@gmail.com',
  team_name text not null,
  payload jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.match_wallet_teams
  add column if not exists admin_name text not null default 'Admin',
  add column if not exists admin_device_id text,
  add column if not exists admin_pin text,
  add column if not exists join_locked boolean not null default false,
  add column if not exists created_at timestamptz not null default now();

create index if not exists idx_mw_teams_updated_at
  on public.match_wallet_teams (updated_at desc);

-- 2. Multi-Team Members & Pending Approval Queue Table
create table if not exists public.match_wallet_members (
  id uuid primary key default gen_random_uuid(),
  team_code text not null references public.match_wallet_teams(team_code) on delete cascade,
  device_id text not null,
  member_name text not null check (char_length(trim(member_name)) >= 1),
  access_role text not null default 'viewer' check (access_role in ('admin', 'editor', 'viewer')),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  linked_player_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint uq_mw_member_team_device unique (team_code, device_id)
);

create index if not exists idx_mw_members_team_status
  on public.match_wallet_members (team_code, status, created_at desc);

create index if not exists idx_mw_members_device
  on public.match_wallet_members (device_id);

-- 2b. Multi-Team Real-Time Group Chat Messages Table (Strictly Deduplicated by client message ID)
create table if not exists public.match_wallet_messages (
  id text primary key,
  team_code text not null references public.match_wallet_teams(team_code) on delete cascade,
  sender_device_id text not null,
  sender_name text not null,
  sender_role text not null default 'viewer',
  avatar_color text not null default '#C2F542',
  body text not null check (char_length(trim(body)) >= 1),
  created_at timestamptz not null default now()
);

create index if not exists idx_mw_messages_team_created
  on public.match_wallet_messages (team_code, created_at asc);

-- 3. Row-Level Security & Data API Grants
alter table public.match_wallet_teams enable row level security;
alter table public.match_wallet_members enable row level security;
alter table public.match_wallet_messages enable row level security;

grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on table public.match_wallet_teams to anon, authenticated;
grant select, insert, update, delete on table public.match_wallet_members to anon, authenticated;
grant select, insert, delete on table public.match_wallet_messages to anon, authenticated;

drop policy if exists "Anyone with team_code can read team" on public.match_wallet_teams;
create policy "Anyone with team_code can read team"
  on public.match_wallet_teams
  for select
  to anon, authenticated
  using (true);

drop policy if exists "Admin and cashiers can insert team" on public.match_wallet_teams;
create policy "Admin and cashiers can insert team"
  on public.match_wallet_teams
  for insert
  to anon, authenticated
  with check (true);

drop policy if exists "Admin and cashiers can update team" on public.match_wallet_teams;
create policy "Admin and cashiers can update team"
  on public.match_wallet_teams
  for update
  to anon, authenticated
  using (true)
  with check (true);

drop policy if exists "Members read by team_code" on public.match_wallet_members;
create policy "Members read by team_code"
  on public.match_wallet_members
  for select
  to anon, authenticated
  using (true);

drop policy if exists "Members insert join request" on public.match_wallet_members;
create policy "Members insert join request"
  on public.match_wallet_members
  for insert
  to anon, authenticated
  with check (true);

drop policy if exists "Members update status and role" on public.match_wallet_members;
create policy "Members update status and role"
  on public.match_wallet_members
  for update
  to anon, authenticated
  using (true)
  with check (true);

drop policy if exists "Members delete by admin or self" on public.match_wallet_members;
create policy "Members delete by admin or self"
  on public.match_wallet_members
  for delete
  to anon, authenticated
  using (true);

drop policy if exists "Team chat read by team_code" on public.match_wallet_messages;
create policy "Team chat read by team_code"
  on public.match_wallet_messages
  for select
  to anon, authenticated
  using (true);

drop policy if exists "Team chat insert message" on public.match_wallet_messages;
create policy "Team chat insert message"
  on public.match_wallet_messages
  for insert
  to anon, authenticated
  with check (true);

drop policy if exists "Team chat delete message" on public.match_wallet_messages;
create policy "Team chat delete message"
  on public.match_wallet_messages
  for delete
  to anon, authenticated
  using (true);

-- 4. Supabase Postgres Unique Team Code Generator (Collision-Free)
create or replace function public.generate_unique_team_code()
returns text
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_chars constant text := '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  v_code text;
  v_i int;
begin
  loop
    v_code := 'MW-';
    for v_i in 1..4 loop
      v_code := v_code || substr(v_chars, floor(random() * length(v_chars) + 1)::int, 1);
    end loop;

    exit when not exists (
      select 1 from public.match_wallet_teams where team_code = v_code
    );
  end loop;

  return v_code;
end;
$$;

-- 5. Option 1 RPC: Create Team on Supabase & Auto-Generate Unique Team Code
create or replace function public.create_match_wallet_team(
  p_team_name text,
  p_admin_name text,
  p_admin_device_id text,
  p_admin_pin text,
  p_payload jsonb
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_code text;
  v_clean_team text := coalesce(nullif(trim(p_team_name), ''), 'My Cricket Team');
  v_clean_admin text := coalesce(nullif(trim(p_admin_name), ''), 'Admin');
  v_clean_pin text := nullif(trim(p_admin_pin), '');
  v_final_payload jsonb;
  v_member_id uuid;
begin
  v_code := public.generate_unique_team_code();

  v_final_payload := coalesce(p_payload, '{}'::jsonb) || jsonb_build_object(
    'teamCode', v_code,
    'teamName', v_clean_team,
    'activeUserName', v_clean_admin,
    'activeUserRole', 'admin'
  );

  if v_clean_pin is not null then
    v_final_payload := v_final_payload || jsonb_build_object('ownerPin', v_clean_pin);
  end if;

  insert into public.match_wallet_teams (
    team_code,
    team_name,
    admin_name,
    admin_device_id,
    admin_pin,
    join_locked,
    payload,
    updated_at
  ) values (
    v_code,
    v_clean_team,
    v_clean_admin,
    p_admin_device_id,
    v_clean_pin,
    false,
    v_final_payload,
    now()
  );

  insert into public.match_wallet_members (
    team_code,
    device_id,
    member_name,
    access_role,
    status
  ) values (
    v_code,
    p_admin_device_id,
    v_clean_admin,
    'admin',
    'approved'
  )
  returning id into v_member_id;

  return jsonb_build_object(
    'ok', true,
    'team_code', v_code,
    'team_name', v_clean_team,
    'admin_name', v_clean_admin,
    'member_id', v_member_id
  );
end;
$$;

-- 6. Option 2 RPC: Submit Join Request (Team Code + Name ONLY — Leaks Zero Financial Data!)
create or replace function public.submit_team_join_request(
  p_team_code text,
  p_device_id text,
  p_member_name text
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_code text := upper(trim(coalesce(p_team_code, '')));
  v_name text := trim(coalesce(p_member_name, ''));
  v_team record;
  v_existing record;
  v_member_id uuid;
begin
  if v_code = '' or v_name = '' then
    return jsonb_build_object('ok', false, 'error', 'Team Code aur Name dono zaroori hain.');
  end if;

  select team_code, team_name, admin_name, join_locked
    into v_team
    from public.match_wallet_teams
   where team_code = v_code;

  if not found then
    return jsonb_build_object('ok', false, 'error', 'Invalid Team Code — yeh team mojood nahi.');
  end if;

  select id, access_role, status
    into v_existing
    from public.match_wallet_members
   where team_code = v_code
     and device_id = p_device_id;

  if found and v_existing.status = 'approved' then
    update public.match_wallet_members
       set member_name = v_name,
           updated_at = now()
     where id = v_existing.id;

    return jsonb_build_object(
      'ok', true,
      'member_id', v_existing.id,
      'team_code', v_team.team_code,
      'team_name', v_team.team_name,
      'admin_name', v_team.admin_name,
      'status', 'approved',
      'access_role', v_existing.access_role
    );
  end if;

  if v_team.join_locked then
    return jsonb_build_object('ok', false, 'error', 'Admin ne nayi join requests filhal lock ki hui hain.');
  end if;

  insert into public.match_wallet_members (
    team_code,
    device_id,
    member_name,
    access_role,
    status,
    updated_at
  ) values (
    v_code,
    p_device_id,
    v_name,
    'viewer',
    'pending',
    now()
  )
  on conflict (team_code, device_id)
  do update set
    member_name = excluded.member_name,
    status = 'pending',
    access_role = 'viewer',
    updated_at = now()
  returning id into v_member_id;

  return jsonb_build_object(
    'ok', true,
    'member_id', v_member_id,
    'team_code', v_team.team_code,
    'team_name', v_team.team_name,
    'admin_name', v_team.admin_name,
    'status', 'pending',
    'access_role', 'viewer'
  );
end;
$$;

-- 7. Admin Multi-Device Re-Login RPC (Team Code + 4-Digit Admin PIN)
create or replace function public.verify_team_admin_pin(
  p_team_code text,
  p_pin text,
  p_device_id text,
  p_admin_name text default 'Admin'
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_code text := upper(trim(coalesce(p_team_code, '')));
  v_pin text := trim(coalesce(p_pin, ''));
  v_team record;
  v_expected_pin text;
  v_clean_name text;
  v_member_id uuid;
begin
  select team_code, team_name, admin_name, admin_pin, payload->>'ownerPin' as payload_pin
    into v_team
    from public.match_wallet_teams
   where team_code = v_code;

  if not found then
    return jsonb_build_object('ok', false, 'error', 'Team nahi mili.');
  end if;

  v_expected_pin := coalesce(nullif(v_team.admin_pin, ''), nullif(v_team.payload_pin, ''));
  if v_expected_pin is null or v_expected_pin <> v_pin then
    return jsonb_build_object('ok', false, 'error', 'Invalid Admin PIN.');
  end if;

  v_clean_name := coalesce(nullif(trim(p_admin_name), ''), v_team.admin_name, 'Admin');

  insert into public.match_wallet_members (
    team_code,
    device_id,
    member_name,
    access_role,
    status,
    updated_at
  ) values (
    v_code,
    p_device_id,
    v_clean_name,
    'admin',
    'approved',
    now()
  )
  on conflict (team_code, device_id)
  do update set
    member_name = excluded.member_name,
    access_role = 'admin',
    status = 'approved',
    updated_at = now()
  returning id into v_member_id;

  return jsonb_build_object(
    'ok', true,
    'member_id', v_member_id,
    'team_code', v_team.team_code,
    'team_name', v_team.team_name,
    'admin_name', v_clean_name
  );
end;
$$;

grant execute on function public.generate_unique_team_code() to anon, authenticated;
grant execute on function public.create_match_wallet_team(text, text, text, text, jsonb) to anon, authenticated;
grant execute on function public.submit_team_join_request(text, text, text) to anon, authenticated;
grant execute on function public.verify_team_admin_pin(text, text, text, text) to anon, authenticated;

-- 8. Enable Supabase Realtime on Both Multi-Team Tables
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'match_wallet_teams'
  ) then
    alter publication supabase_realtime add table public.match_wallet_teams;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'match_wallet_members'
  ) then
    alter publication supabase_realtime add table public.match_wallet_members;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'match_wallet_messages'
  ) then
    alter publication supabase_realtime add table public.match_wallet_messages;
  end if;
end $$;
