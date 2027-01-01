-- Match Wallet v3 — Hardened Security Schema (Supabase Auth + Strict RLS + Bcrypt PIN + Rate Limiting)
-- Requires Supabase Email/Auth enabled (`auth.uid()`). Zero USING(true), zero anon access.
-- Run inside Supabase Dashboard -> SQL Editor -> New Query -> Run

create extension if not exists pgcrypto with schema extensions;

-- 1. Multi-Team Ledger Table
create table if not exists public.match_wallet_teams (
  team_code text primary key,
  team_name text not null,
  admin_user_id uuid references auth.users(id) on delete set null,
  owner_email text not null default 'alimuaz952@gmail.com',
  admin_name text not null default 'Admin',
  join_locked boolean not null default false,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.match_wallet_teams
  add column if not exists admin_user_id uuid references auth.users(id) on delete set null,
  add column if not exists admin_name text not null default 'Admin',
  add column if not exists join_locked boolean not null default false,
  add column if not exists created_at timestamptz not null default now();

-- Remove any legacy plaintext admin_pin column if it existed previously
alter table public.match_wallet_teams drop column if exists admin_pin;
alter table public.match_wallet_teams drop column if exists admin_device_id;

create index if not exists idx_mw_teams_updated_at
  on public.match_wallet_teams (updated_at desc);

-- 2. Private Admin PIN Secrets & Rate-Limit Table (Zero client RLS policies — RPC-only!)
create table if not exists public.match_wallet_team_secrets (
  team_code text primary key references public.match_wallet_teams(team_code) on delete cascade,
  pin_hash text,
  failed_attempts int not null default 0,
  locked_until timestamptz,
  updated_at timestamptz not null default now()
);

-- 3. Authenticated Team Members & Granular Permissions Table
create table if not exists public.match_wallet_members (
  id uuid primary key default gen_random_uuid(),
  team_code text not null references public.match_wallet_teams(team_code) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  member_name text not null check (char_length(trim(member_name)) >= 1),
  access_role text not null default 'viewer' check (access_role in ('admin', 'editor', 'viewer')),
  permissions jsonb not null default '{"collectFees":false,"addExpenses":false,"managePlayers":false,"approveExpenses":false}'::jsonb,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  linked_player_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint uq_mw_member_team_user unique (team_code, user_id)
);

alter table public.match_wallet_members
  add column if not exists user_id uuid references auth.users(id) on delete cascade,
  add column if not exists permissions jsonb not null default '{"collectFees":false,"addExpenses":false,"managePlayers":false,"approveExpenses":false}'::jsonb,
  add column if not exists linked_player_id text,
  add column if not exists chat_last_seen_at timestamptz,
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists updated_at timestamptz not null default now();

-- Clean up legacy device_id rows/columns & ensure (team_code, user_id) unique constraint exists
do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'match_wallet_members' and column_name = 'device_id'
  ) then
    alter table public.match_wallet_members drop column device_id;
  end if;
  delete from public.match_wallet_members where user_id is null;
  if not exists (
    select 1 from pg_constraint where conname = 'uq_mw_member_team_user'
  ) then
    alter table public.match_wallet_members
      add constraint uq_mw_member_team_user unique (team_code, user_id);
  end if;
exception when others then null;
end $$;

create index if not exists idx_mw_members_team_status
  on public.match_wallet_members (team_code, status, created_at desc);

create index if not exists idx_mw_members_user
  on public.match_wallet_members (user_id);

-- 4. Multi-Team Real-Time Chat Messages (With Edit & Report metadata)
create table if not exists public.match_wallet_messages (
  id text primary key,
  team_code text not null references public.match_wallet_teams(team_code) on delete cascade,
  sender_user_id uuid not null references auth.users(id) on delete cascade,
  sender_name text not null,
  sender_role text not null default 'viewer',
  avatar_color text not null default '#C2F542',
  body text not null check (char_length(trim(body)) >= 1),
  edited_at timestamptz,
  reported_by jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

alter table public.match_wallet_messages
  add column if not exists sender_user_id uuid references auth.users(id) on delete cascade,
  add column if not exists edited_at timestamptz,
  add column if not exists reported_by jsonb not null default '[]'::jsonb;

do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'match_wallet_messages' and column_name = 'sender_device_id'
  ) then
    alter table public.match_wallet_messages drop column sender_device_id;
  end if;
  delete from public.match_wallet_messages where sender_user_id is null;
exception when others then null;
end $$;

create index if not exists idx_mw_messages_team_created
  on public.match_wallet_messages (team_code, created_at asc);

-- 5. Membership & Role Helper Checks (Authenticated `auth.uid()` Only)
create or replace function public.mw_is_approved_member(p_team_code text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select (select auth.uid()) is not null and (
    exists (
      select 1 from public.match_wallet_teams t
      where t.team_code = p_team_code
        and t.admin_user_id = (select auth.uid())
    )
    or exists (
      select 1 from public.match_wallet_members m
      where m.team_code = p_team_code
        and m.user_id = (select auth.uid())
        and m.status = 'approved'
    )
  );
$$;

create or replace function public.mw_can_edit_team(p_team_code text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select (select auth.uid()) is not null and (
    exists (
      select 1 from public.match_wallet_teams t
      where t.team_code = p_team_code
        and t.admin_user_id = (select auth.uid())
    )
    or exists (
      select 1 from public.match_wallet_members m
      where m.team_code = p_team_code
        and m.user_id = (select auth.uid())
        and m.status = 'approved'
        and m.access_role in ('admin', 'editor')
    )
  );
$$;

create or replace function public.mw_is_admin(p_team_code text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select (select auth.uid()) is not null and (
    exists (
      select 1 from public.match_wallet_teams t
      where t.team_code = p_team_code
        and t.admin_user_id = (select auth.uid())
    )
    or exists (
      select 1 from public.match_wallet_members m
      where m.team_code = p_team_code
        and m.user_id = (select auth.uid())
        and m.status = 'approved'
        and m.access_role = 'admin'
    )
  );
$$;

-- 6. Strict RLS Policies (Zero anon access, zero USING(true)!)
alter table public.match_wallet_teams enable row level security;
alter table public.match_wallet_team_secrets enable row level security;
alter table public.match_wallet_members enable row level security;
alter table public.match_wallet_messages enable row level security;

revoke all on table public.match_wallet_teams from anon, public;
revoke all on table public.match_wallet_team_secrets from anon, authenticated, public;
revoke all on table public.match_wallet_members from anon, public;
revoke all on table public.match_wallet_messages from anon, public;

grant usage on schema public to authenticated;
grant select, insert, update on table public.match_wallet_teams to authenticated;
grant select, insert, update, delete on table public.match_wallet_members to authenticated;
grant select, insert, update, delete on table public.match_wallet_messages to authenticated;

-- Clean drop of any legacy permissive policies
drop policy if exists "Anyone with team_code can read team" on public.match_wallet_teams;
drop policy if exists "Admin and cashiers can insert team" on public.match_wallet_teams;
drop policy if exists "Admin and cashiers can update team" on public.match_wallet_teams;
drop policy if exists "Members read by team_code" on public.match_wallet_members;
drop policy if exists "Members insert join request" on public.match_wallet_members;
drop policy if exists "Members update status and role" on public.match_wallet_members;
drop policy if exists "Members delete by admin or self" on public.match_wallet_members;
drop policy if exists "Team chat read by team_code" on public.match_wallet_messages;
drop policy if exists "Team chat insert message" on public.match_wallet_messages;
drop policy if exists "Team chat delete message" on public.match_wallet_messages;

-- Teams RLS
drop policy if exists "Approved members can read own team" on public.match_wallet_teams;
create policy "Approved members can read own team"
  on public.match_wallet_teams for select to authenticated
  using (public.mw_is_approved_member(team_code));

drop policy if exists "Authenticated users can create own team" on public.match_wallet_teams;
create policy "Authenticated users can create own team"
  on public.match_wallet_teams for insert to authenticated
  with check (admin_user_id = (select auth.uid()));

drop policy if exists "Approved editors and admins can update team" on public.match_wallet_teams;
create policy "Approved editors and admins can update team"
  on public.match_wallet_teams for update to authenticated
  using (public.mw_can_edit_team(team_code))
  with check (public.mw_can_edit_team(team_code));

-- Members RLS
drop policy if exists "Read own membership or team roster as approved member" on public.match_wallet_members;
create policy "Read own membership or team roster as approved member"
  on public.match_wallet_members for select to authenticated
  using (
    user_id = (select auth.uid())
    or public.mw_is_approved_member(team_code)
  );

drop policy if exists "User inserts own pending viewer join request" on public.match_wallet_members;
create policy "User inserts own pending viewer join request"
  on public.match_wallet_members for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and (
      (status = 'pending' and access_role = 'viewer')
      or exists (
        select 1 from public.match_wallet_teams t
        where t.team_code = match_wallet_members.team_code
          and t.admin_user_id = (select auth.uid())
      )
    )
  );

drop policy if exists "Only team admin updates member roles or approvals" on public.match_wallet_members;
create policy "Only team admin updates member roles or approvals"
  on public.match_wallet_members for update to authenticated
  using (public.mw_is_admin(team_code))
  with check (public.mw_is_admin(team_code));

drop policy if exists "Admin or self deletes membership" on public.match_wallet_members;
create policy "Admin or self deletes membership"
  on public.match_wallet_members for delete to authenticated
  using (user_id = (select auth.uid()) or public.mw_is_admin(team_code));

-- Chat Messages RLS
drop policy if exists "Approved members read team chat" on public.match_wallet_messages;
create policy "Approved members read team chat"
  on public.match_wallet_messages for select to authenticated
  using (public.mw_is_approved_member(team_code));

drop policy if exists "Approved members send team chat as themselves" on public.match_wallet_messages;
create policy "Approved members send team chat as themselves"
  on public.match_wallet_messages for insert to authenticated
  with check (
    sender_user_id = (select auth.uid())
    and public.mw_is_approved_member(team_code)
  );

drop policy if exists "Sender edits own chat or approved member reports" on public.match_wallet_messages;
drop policy if exists "Sender edits own chat message" on public.match_wallet_messages;
drop policy if exists "Sender or admin edits chat message" on public.match_wallet_messages;
create policy "Sender or admin edits chat message"
  on public.match_wallet_messages for update to authenticated
  using (
    (sender_user_id = (select auth.uid()) and public.mw_is_approved_member(team_code))
    or public.mw_is_admin(team_code)
  )
  with check (
    (sender_user_id = (select auth.uid()) and public.mw_is_approved_member(team_code))
    or public.mw_is_admin(team_code)
  );

-- Prevent spoofing sender metadata/ownership/timestamps when editing a message
create or replace function public.mw_guard_message_updates()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.id is distinct from old.id
     or new.team_code is distinct from old.team_code
     or new.sender_user_id is distinct from old.sender_user_id
     or new.sender_name is distinct from old.sender_name
     or new.sender_role is distinct from old.sender_role
     or new.avatar_color is distinct from old.avatar_color
     or new.created_at is distinct from old.created_at then
    raise exception 'Cannot modify message sender or metadata';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_mw_guard_message_updates on public.match_wallet_messages;
create trigger trg_mw_guard_message_updates
  before update on public.match_wallet_messages
  for each row execute function public.mw_guard_message_updates();

drop policy if exists "Sender or admin deletes chat message" on public.match_wallet_messages;
create policy "Sender or admin deletes chat message"
  on public.match_wallet_messages for delete to authenticated
  using (
    sender_user_id = (select auth.uid())
    or public.mw_is_admin(team_code)
  );

-- Atomic message report RPC (approved members can report without editing body/edited_at)
create or replace function public.report_team_chat_message(
  p_team_code text,
  p_message_id text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := (select auth.uid());
  v_code text := upper(trim(coalesce(p_team_code, '')));
  v_reports jsonb;
begin
  if v_uid is null or not public.mw_is_approved_member(v_code) then
    return jsonb_build_object('ok', false, 'error', 'Not authorized.');
  end if;

  update public.match_wallet_messages
     set reported_by = case
       when coalesce(reported_by, '[]'::jsonb) ? (v_uid::text) then coalesce(reported_by, '[]'::jsonb)
       else coalesce(reported_by, '[]'::jsonb) || to_jsonb(v_uid::text)
     end
   where team_code = v_code
     and id = p_message_id
  returning reported_by into v_reports;

  if not found then
    return jsonb_build_object('ok', false, 'error', 'Message not found.');
  end if;

  return jsonb_build_object('ok', true, 'reported_by', v_reports);
end;
$$;

grant execute on function public.report_team_chat_message(text, text) to authenticated;

-- Monotonic multi-device chat seen watermark for the authenticated member only
create or replace function public.mark_team_chat_seen(
  p_team_code text,
  p_seen_at timestamptz
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := (select auth.uid());
  v_code text := upper(trim(coalesce(p_team_code, '')));
  v_next timestamptz;
begin
  if v_uid is null or not public.mw_is_approved_member(v_code) then
    return jsonb_build_object('ok', false, 'error', 'Not authorized.');
  end if;

  update public.match_wallet_members
     set chat_last_seen_at = greatest(coalesce(chat_last_seen_at, p_seen_at), p_seen_at),
         updated_at = now()
   where team_code = v_code
     and user_id = v_uid
  returning chat_last_seen_at into v_next;

  if not found then
    return jsonb_build_object('ok', false, 'error', 'Member not found.');
  end if;

  return jsonb_build_object('ok', true, 'chat_last_seen_at', v_next);
end;
$$;

grant execute on function public.mark_team_chat_seen(text, timestamptz) to authenticated;

-- 2b. Per-User Admin PIN Attempt Tracker (Prevents global Admin lockout DoS — RPC-only!)
create table if not exists public.match_wallet_pin_attempts (
  team_code text not null references public.match_wallet_teams(team_code) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  failed_attempts int not null default 0,
  locked_until timestamptz,
  updated_at timestamptz not null default now(),
  primary key (team_code, user_id)
);

alter table public.match_wallet_pin_attempts enable row level security;
revoke all on table public.match_wallet_pin_attempts from anon, authenticated, public;

-- 7. Trigger: Prevent Non-Admin Editors from Tampering with Admin Columns or Active Role
create or replace function public.mw_guard_team_updates()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Strip any client-injected activeUserRole and plaintext ownerPin from shared JSON
  new.payload := (coalesce(new.payload, '{}'::jsonb) - 'activeUserRole' - 'ownerPin' - 'ownerPinHash' - 'chatMessages');

  if tg_op = 'UPDATE' then
    if old.team_code is distinct from new.team_code then
      raise exception 'Cannot change team_code';
    end if;

    if old.admin_user_id is distinct from new.admin_user_id and not public.mw_is_admin(old.team_code) then
      raise exception 'Only Admin can transfer team ownership';
    end if;

    if old.join_locked is distinct from new.join_locked and not public.mw_is_admin(old.team_code) then
      raise exception 'Only Admin can lock or open join requests';
    end if;

    -- Preserve admin-controlled metadata inside shared payload when updated by non-admin editors
    if not public.mw_is_admin(old.team_code) then
      if coalesce(old.payload, '{}'::jsonb) ? 'teamMembers' then
        new.payload := jsonb_set(new.payload, '{teamMembers}', old.payload->'teamMembers', true);
      end if;
      if coalesce(old.payload, '{}'::jsonb) ? 'requireExpenseApproval' then
        new.payload := jsonb_set(new.payload, '{requireExpenseApproval}', old.payload->'requireExpenseApproval', true);
      end if;
      if coalesce(old.payload, '{}'::jsonb) ? 'autoAddApprovedToSquad' then
        new.payload := jsonb_set(new.payload, '{autoAddApprovedToSquad}', old.payload->'autoAddApprovedToSquad', true);
      end if;
      if coalesce(old.payload, '{}'::jsonb) ? 'adminUserId' then
        new.payload := jsonb_set(new.payload, '{adminUserId}', old.payload->'adminUserId', true);
      end if;
      if coalesce(old.payload, '{}'::jsonb) ? 'hasAdminPin' then
        new.payload := jsonb_set(new.payload, '{hasAdminPin}', old.payload->'hasAdminPin', true);
      end if;
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_mw_guard_team_updates on public.match_wallet_teams;
create trigger trg_mw_guard_team_updates
  before insert or update on public.match_wallet_teams
  for each row execute function public.mw_guard_team_updates();

-- 8. Server-Side Unique Team Code Generator & Auth-Backed RPCs
create or replace function public.generate_unique_team_code()
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_chars constant text := '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  v_code text;
  v_i int;
begin
  if (select auth.uid()) is null then
    raise exception 'Authentication required';
  end if;
  loop
    v_code := 'MW-';
    for v_i in 1..4 loop
      v_code := v_code || substr(v_chars, floor(random() * length(v_chars) + 1)::int, 1);
    end loop;
    exit when not exists (select 1 from public.match_wallet_teams where team_code = v_code);
  end loop;
  return v_code;
end;
$$;

create or replace function public.create_match_wallet_team(
  p_team_name text,
  p_admin_name text,
  p_admin_pin text,
  p_payload jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_uid uuid := (select auth.uid());
  v_code text;
  v_clean_team text := coalesce(nullif(trim(p_team_name), ''), 'My Cricket Team');
  v_clean_admin text := coalesce(nullif(trim(p_admin_name), ''), 'Admin');
  v_clean_pin text := nullif(trim(p_admin_pin), '');
  v_pin_hash text;
  v_final_payload jsonb;
  v_member_id uuid;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'Please sign in first.');
  end if;

  v_code := public.generate_unique_team_code();
  v_final_payload := (coalesce(p_payload, '{}'::jsonb) - 'ownerPin' - 'ownerPinHash' - 'activeUserRole')
    || jsonb_build_object(
      'teamCode', v_code,
      'teamName', v_clean_team,
      'hasAdminPin', (v_clean_pin is not null)
    );

  insert into public.match_wallet_teams (
    team_code, team_name, admin_user_id, admin_name, join_locked, payload, updated_at
  ) values (
    v_code, v_clean_team, v_uid, v_clean_admin, false, v_final_payload, now()
  );

  if v_clean_pin is not null then
    v_pin_hash := extensions.crypt(v_clean_pin, extensions.gen_salt('bf'));
    insert into public.match_wallet_team_secrets (team_code, pin_hash, failed_attempts, locked_until)
    values (v_code, v_pin_hash, 0, null)
    on conflict (team_code) do update set pin_hash = excluded.pin_hash, failed_attempts = 0, locked_until = null;
  end if;

  insert into public.match_wallet_members (
    team_code, user_id, member_name, access_role,
    permissions, status
  ) values (
    v_code, v_uid, v_clean_admin, 'admin',
    '{"collectFees":true,"addExpenses":true,"managePlayers":true,"approveExpenses":true}'::jsonb,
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

-- Option 2 RPC: Authenticated Join Request (Leaks ZERO team ledger data until approved!)
create or replace function public.submit_team_join_request(
  p_team_code text,
  p_member_name text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := (select auth.uid());
  v_code text := upper(trim(coalesce(p_team_code, '')));
  v_name text := trim(coalesce(p_member_name, ''));
  v_team record;
  v_existing record;
  v_member_id uuid;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'Please sign in first.');
  end if;
  if v_code = '' or v_name = '' then
    return jsonb_build_object('ok', false, 'error', 'Team Code aur Name dono enter karein.');
  end if;

  select team_code, team_name, admin_user_id, admin_name, join_locked
    into v_team
    from public.match_wallet_teams
   where team_code = v_code;

  if not found then
    return jsonb_build_object('ok', false, 'error', 'Invalid Team Code — yeh team mojood nahi.');
  end if;

  if v_team.admin_user_id = v_uid then
    return jsonb_build_object(
      'ok', true,
      'team_code', v_team.team_code,
      'team_name', v_team.team_name,
      'status', 'approved',
      'access_role', 'admin'
    );
  end if;

  select id, access_role, status
    into v_existing
    from public.match_wallet_members
   where team_code = v_code and user_id = v_uid;

  if found and v_existing.status = 'approved' then
    return jsonb_build_object(
      'ok', true,
      'member_id', v_existing.id,
      'team_code', v_team.team_code,
      'team_name', v_team.team_name,
      'status', 'approved',
      'access_role', v_existing.access_role
    );
  end if;

  if found and v_existing.status = 'rejected' then
    return jsonb_build_object(
      'ok', false,
      'error', 'Admin ne aapki request reject ki hui hai. Dobara access ke liye Admin se rabta karein.'
    );
  end if;

  if v_team.join_locked then
    return jsonb_build_object('ok', false, 'error', 'Admin ne nayi join requests lock ki hui hain.');
  end if;

  insert into public.match_wallet_members (
    team_code, user_id, member_name, access_role, status, updated_at
  ) values (
    v_code, v_uid, v_name, 'viewer', 'pending', now()
  )
  on conflict (team_code, user_id)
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
    'status', 'pending',
    'access_role', 'viewer'
  );
end;
$$;

-- Set/Remove Hashed Admin PIN (Admin Only)
create or replace function public.set_team_admin_pin(
  p_team_code text,
  p_new_pin text
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_code text := upper(trim(coalesce(p_team_code, '')));
  v_pin text := nullif(trim(p_new_pin), '');
begin
  if not public.mw_is_admin(v_code) then
    return jsonb_build_object('ok', false, 'error', 'Sirf Admin PIN change kar sakta hai.');
  end if;

  if v_pin is null then
    delete from public.match_wallet_team_secrets where team_code = v_code;
    delete from public.match_wallet_pin_attempts where team_code = v_code;
    update public.match_wallet_teams
       set payload = coalesce(payload, '{}'::jsonb) || jsonb_build_object('hasAdminPin', false),
           updated_at = now()
     where team_code = v_code;
    return jsonb_build_object('ok', true, 'hasAdminPin', false);
  end if;

  insert into public.match_wallet_team_secrets (team_code, pin_hash, failed_attempts, locked_until, updated_at)
  values (v_code, extensions.crypt(v_pin, extensions.gen_salt('bf')), 0, null, now())
  on conflict (team_code)
  do update set pin_hash = excluded.pin_hash, failed_attempts = 0, locked_until = null, updated_at = now();
  delete from public.match_wallet_pin_attempts where team_code = v_code;

  update public.match_wallet_teams
     set payload = coalesce(payload, '{}'::jsonb) || jsonb_build_object('hasAdminPin', true),
         updated_at = now()
   where team_code = v_code;

  return jsonb_build_object('ok', true, 'hasAdminPin', true);
end;
$$;

-- Rate-Limited Hashed Admin PIN Verification (Per-user lock + FOR UPDATE race guard)
create or replace function public.verify_team_admin_pin(
  p_team_code text,
  p_pin text,
  p_admin_name text default 'Admin'
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_uid uuid := (select auth.uid());
  v_code text := upper(trim(coalesce(p_team_code, '')));
  v_pin text := trim(coalesce(p_pin, ''));
  v_secret record;
  v_attempt record;
  v_team record;
  v_clean_name text;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'Please sign in first.');
  end if;

  select team_code, team_name, admin_name
    into v_team
    from public.match_wallet_teams
   where team_code = v_code;

  if not found then
    return jsonb_build_object('ok', false, 'error', 'Team nahi mili.');
  end if;

  select * into v_secret
    from public.match_wallet_team_secrets
   where team_code = v_code;

  if not found or v_secret.pin_hash is null then
    return jsonb_build_object('ok', false, 'error', 'Is team par koi Admin PIN set nahi.');
  end if;

  -- Serialize concurrent attempts per (team_code, user_id) so parallel calls cannot bypass rate limit
  insert into public.match_wallet_pin_attempts (team_code, user_id, failed_attempts, locked_until, updated_at)
  values (v_code, v_uid, 0, null, now())
  on conflict (team_code, user_id) do nothing;

  select * into v_attempt
    from public.match_wallet_pin_attempts
   where team_code = v_code and user_id = v_uid
     for update;

  if v_attempt.locked_until is not null and v_attempt.locked_until > now() then
    return jsonb_build_object(
      'ok', false,
      'error', 'Zyada ghalat PIN attempts — 15 minute baad try karein.',
      'locked_until', v_attempt.locked_until
    );
  end if;

  if extensions.crypt(v_pin, v_secret.pin_hash) <> v_secret.pin_hash then
    update public.match_wallet_pin_attempts
       set failed_attempts = case when locked_until is not null and locked_until <= now() then 1 else failed_attempts + 1 end,
           locked_until = case
             when (case when locked_until is not null and locked_until <= now() then 1 else failed_attempts + 1 end) >= 5
             then now() + interval '15 minutes'
             else null
           end,
           updated_at = now()
     where team_code = v_code and user_id = v_uid
     returning failed_attempts into v_attempt.failed_attempts;

    return jsonb_build_object(
      'ok', false,
      'error', case when v_attempt.failed_attempts >= 5
        then '5 ghalat attempts — 15 minute ke liye aapke account par PIN lock ho gaya.'
        else 'Ghalat Admin PIN (' || (5 - v_attempt.failed_attempts) || ' tries baqi).'
      end
    );
  end if;

  -- Reset failed attempts on success
  update public.match_wallet_pin_attempts
     set failed_attempts = 0, locked_until = null, updated_at = now()
   where team_code = v_code and user_id = v_uid;

  v_clean_name := coalesce(nullif(trim(p_admin_name), ''), v_team.admin_name, 'Admin');

  insert into public.match_wallet_members (
    team_code, user_id, member_name, access_role,
    permissions, status, updated_at
  ) values (
    v_code, v_uid, v_clean_name, 'admin',
    '{"collectFees":true,"addExpenses":true,"managePlayers":true,"approveExpenses":true}'::jsonb,
    'approved', now()
  )
  on conflict (team_code, user_id)
  do update set access_role = 'admin', status = 'approved', updated_at = now();

  return jsonb_build_object(
    'ok', true,
    'team_code', v_team.team_code,
    'team_name', v_team.team_name,
    'admin_name', v_clean_name
  );
end;
$$;

grant execute on function public.generate_unique_team_code() to authenticated;
grant execute on function public.create_match_wallet_team(text, text, text, jsonb) to authenticated;
grant execute on function public.submit_team_join_request(text, text) to authenticated;
grant execute on function public.set_team_admin_pin(text, text) to authenticated;
grant execute on function public.verify_team_admin_pin(text, text, text) to authenticated;

-- 9. Enable Realtime on Core Authenticated Tables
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
