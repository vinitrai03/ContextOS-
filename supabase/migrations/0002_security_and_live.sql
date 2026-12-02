-- ============================================================
-- ContextOS 0002: secure access rules + tables for live meetings and email
-- Run AFTER 0001_foundation.sql. Safe to run more than once.
-- ============================================================

-- ---------- New columns ----------
alter table public.meetings   add column if not exists ended_at timestamptz;
alter table public.meetings   add column if not exists automation jsonb not null default '{}'::jsonb; -- which AI steps the host turned on
alter table public.broadcasts add column if not exists created_by uuid references public.profiles (id) default auth.uid();
alter table public.decisions  add column if not exists question text; -- the "why" question this answers, for suggestions

-- One row per person per meeting, so invites and joins can upsert
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'meeting_participants_meeting_email_key') then
    alter table public.meeting_participants
      add constraint meeting_participants_meeting_email_key unique (meeting_id, email);
  end if;
end $$;

-- ---------- New tables ----------
create table if not exists public.transcript_lines (
  id bigint generated always as identity primary key,
  meeting_id uuid not null references public.meetings (id) on delete cascade,
  speaker text not null,
  text text not null,
  highlight boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.chat_messages (
  id bigint generated always as identity primary key,
  meeting_id uuid not null references public.meetings (id) on delete cascade,
  user_id uuid references public.profiles (id) default auth.uid(),
  sender_name text not null,
  text text not null check (length(text) between 1 and 2000),
  created_at timestamptz not null default now()
);

-- Key points and action items picked out while the meeting runs
create table if not exists public.live_items (
  id bigint generated always as identity primary key,
  meeting_id uuid not null references public.meetings (id) on delete cascade,
  kind text not null check (kind in ('keypoint', 'action')),
  text text not null,
  created_at timestamptz not null default now()
);

-- Every email the app sends (invitations, broadcasts, recaps, reminders)
create table if not exists public.email_log (
  id bigint generated always as identity primary key,
  kind text not null check (kind in ('invitation', 'broadcast', 'recap', 'reminder')),
  ref_id uuid,                      -- meeting or broadcast id
  to_email text not null,
  subject text not null,
  status text not null check (status in ('sent', 'failed')),
  error text,
  created_by uuid references public.profiles (id) default auth.uid(),
  created_at timestamptz not null default now()
);

create index if not exists transcript_lines_meeting_idx on public.transcript_lines (meeting_id, id);
create index if not exists chat_messages_meeting_idx   on public.chat_messages (meeting_id, id);
create index if not exists live_items_meeting_idx      on public.live_items (meeting_id, id);
create index if not exists tasks_owner_idx             on public.tasks (owner_email);
create index if not exists participants_user_idx       on public.meeting_participants (user_id);
create index if not exists email_log_ref_idx           on public.email_log (ref_id);

alter table public.transcript_lines enable row level security;
alter table public.chat_messages    enable row level security;
alter table public.live_items       enable row level security;
alter table public.email_log        enable row level security;

-- ---------- Helpers (security definer avoids policy recursion) ----------
create or replace function public.my_email() returns text
language sql stable as $$ select lower(coalesce(auth.jwt() ->> 'email', '')) $$;

create or replace function public.is_meeting_host(mid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from meetings where id = mid and host_id = auth.uid())
$$;

create or replace function public.is_meeting_member(mid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from meetings where id = mid and host_id = auth.uid())
      or exists (select 1 from meeting_participants
                 where meeting_id = mid and (user_id = auth.uid() or email = public.my_email()))
$$;

-- ---------- Remove the old open policies ----------
drop policy if exists "Allow read access for authenticated users on profiles" on public.profiles;
drop policy if exists "Allow read access for authenticated users on meetings" on public.meetings;
drop policy if exists "Allow all access on meetings for authenticated users" on public.meetings;
drop policy if exists "Allow all access on tasks for authenticated users" on public.tasks;
drop policy if exists "Allow all access on meeting_notes for authenticated users" on public.meeting_notes;
drop policy if exists "Allow read access on decisions for authenticated users" on public.decisions;
drop policy if exists "Allow all access on broadcasts for authenticated users" on public.broadcasts;

-- Drop this file's own policies too, so re-running it works
do $$ declare r record; begin
  for r in select policyname, tablename from pg_policies
           where schemaname = 'public' and policyname like 'cx_%' loop
    execute format('drop policy %I on public.%I', r.policyname, r.tablename);
  end loop;
end $$;

-- ---------- New rules: signed-in users only, scoped to what they belong to ----------
-- Profiles: everyone signed in can see names; you edit only yours
create policy cx_profiles_read   on public.profiles for select to authenticated using (true);
create policy cx_profiles_update on public.profiles for update to authenticated using (id = auth.uid());

-- Meetings: anyone signed in can see the list and join by code; only the host changes it
create policy cx_meetings_read   on public.meetings for select to authenticated using (true);
create policy cx_meetings_insert on public.meetings for insert to authenticated with check (host_id = auth.uid());
create policy cx_meetings_update on public.meetings for update to authenticated using (host_id = auth.uid());
create policy cx_meetings_delete on public.meetings for delete to authenticated using (host_id = auth.uid());

-- Participants: members see each other; the host manages the list; you can add yourself (join)
create policy cx_part_read   on public.meeting_participants for select to authenticated
  using (public.is_meeting_member(meeting_id));
create policy cx_part_host   on public.meeting_participants for all to authenticated
  using (public.is_meeting_host(meeting_id)) with check (public.is_meeting_host(meeting_id));
create policy cx_part_join   on public.meeting_participants for insert to authenticated
  with check (user_id = auth.uid() and email = public.my_email());
create policy cx_part_self   on public.meeting_participants for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Notes and decisions: members read; host writes
create policy cx_notes_read  on public.meeting_notes for select to authenticated using (public.is_meeting_member(meeting_id));
create policy cx_notes_host  on public.meeting_notes for all to authenticated
  using (public.is_meeting_host(meeting_id)) with check (public.is_meeting_host(meeting_id));
create policy cx_dec_read    on public.decisions for select to authenticated using (public.is_meeting_member(meeting_id));
create policy cx_dec_host    on public.decisions for all to authenticated
  using (public.is_meeting_host(meeting_id)) with check (public.is_meeting_host(meeting_id));

-- Tasks: you see tasks you own and tasks from meetings you host or attended; owner or host ticks them
create policy cx_tasks_read   on public.tasks for select to authenticated
  using (owner_email = public.my_email() or public.is_meeting_member(meeting_id));
create policy cx_tasks_update on public.tasks for update to authenticated
  using (owner_email = public.my_email() or public.is_meeting_host(meeting_id));
create policy cx_tasks_host   on public.tasks for insert to authenticated with check (public.is_meeting_host(meeting_id));
create policy cx_tasks_delete on public.tasks for delete to authenticated using (public.is_meeting_host(meeting_id));

-- Live meeting data: members read; members chat as themselves; host writes transcript and items
create policy cx_tr_read    on public.transcript_lines for select to authenticated using (public.is_meeting_member(meeting_id));
create policy cx_tr_host    on public.transcript_lines for insert to authenticated with check (public.is_meeting_host(meeting_id));
create policy cx_chat_read  on public.chat_messages for select to authenticated using (public.is_meeting_member(meeting_id));
create policy cx_chat_write on public.chat_messages for insert to authenticated
  with check (user_id = auth.uid() and public.is_meeting_member(meeting_id));
create policy cx_items_read on public.live_items for select to authenticated using (public.is_meeting_member(meeting_id));
create policy cx_items_host on public.live_items for insert to authenticated with check (public.is_meeting_host(meeting_id));

-- Broadcasts and the email log: only the person who sent them
create policy cx_bc_own  on public.broadcasts for all to authenticated
  using (created_by = auth.uid()) with check (created_by = auth.uid());
create policy cx_log_own on public.email_log for all to authenticated
  using (created_by = auth.uid()) with check (created_by = auth.uid());

-- ---------- Let the app's roles use the tables (row level security above still decides which rows) ----------
-- Newer Supabase projects don't grant this automatically for tables made in the SQL Editor.
grant usage on schema public to authenticated, service_role;
grant select, insert, update, delete on all tables in schema public to authenticated, service_role;
grant usage, select on all sequences in schema public to authenticated, service_role;
grant execute on all functions in schema public to authenticated, service_role;
alter default privileges in schema public grant select, insert, update, delete on tables to authenticated, service_role;
alter default privileges in schema public grant usage, select on sequences to authenticated, service_role;
-- Signed-out visitors (anon) get nothing.
revoke all on all tables in schema public from anon;
