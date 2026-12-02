-- ============================================================
-- ContextOS: Supabase 0001 Foundation Schema
-- ============================================================

-- Enable pgcrypto for UUID generation
create extension if not exists "pgcrypto";

-- 1. Profiles (linked to Supabase Auth)
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text unique not null,
  full_name text not null default '',
  initials text not null default 'U',
  avatar_url text,
  role text not null default 'member',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Meetings
create table if not exists public.meetings (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  code text unique not null,
  starts_at timestamptz not null default now(),
  status text not null default 'upcoming' check (status in ('upcoming', 'live', 'past')),
  host_id uuid references public.profiles (id),
  attendees_count integer not null default 0,
  invite_prompt text,
  require_sign_in boolean not null default false,
  waiting_room boolean not null default false,
  expire_link boolean not null default true,
  created_at timestamptz not null default now()
);

-- 3. Meeting Participants
create table if not exists public.meeting_participants (
  id uuid primary key default gen_random_uuid(),
  meeting_id uuid not null references public.meetings (id) on delete cascade,
  user_id uuid references public.profiles (id),
  name text not null,
  initials text not null default '',
  email text not null check (email = lower(email)),
  role text not null default 'attendee',
  attended boolean not null default false,
  joined_at timestamptz,
  created_at timestamptz not null default now()
);

-- 4. Meeting Notes (from specification)
create table if not exists public.meeting_notes (
  meeting_id uuid primary key references public.meetings (id) on delete cascade,
  conclusion text not null default '',
  key_points jsonb not null default '[]'::jsonb,
  follow_up_subject text,
  follow_up_body text,
  status text not null default 'draft' check (status in ('draft', 'approved', 'sent')),
  ai_generated boolean not null default true,
  approved_by uuid references public.profiles (id),
  approved_at timestamptz,
  sent_at timestamptz,
  created_at timestamptz not null default now()
);

-- 5. Tasks & Commitments (from specification)
create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  meeting_id uuid not null references public.meetings (id) on delete cascade,
  title text not null,
  owner_email text not null check (owner_email = lower(owner_email)),
  owner_name text not null default '',
  due_at timestamptz,
  done boolean not null default false,
  reminded_at timestamptz,
  reminded_text text,
  created_by_ai boolean not null default true,
  created_at timestamptz not null default now()
);

-- 6. Knowledge Layer: Decisions & Reasoning (from specification)
create table if not exists public.decisions (
  id uuid primary key default gen_random_uuid(),
  meeting_id uuid not null references public.meetings (id) on delete cascade,
  decision text not null,
  why text not null default '',
  alternatives text not null default '',
  history jsonb not null default '[]'::jsonb,
  decided_at timestamptz not null default now()
);

-- 7. Broadcasts (Bulk AI emails)
create table if not exists public.broadcasts (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  subject text not null,
  body text not null,
  audience text not null default 'General',
  recipients_count integer not null default 0,
  status text not null default 'sent' check (status in ('draft', 'scheduled', 'sent')),
  sent_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

-- RLS (Row Level Security) Configuration
alter table public.profiles enable row level security;
alter table public.meetings enable row level security;
alter table public.meeting_participants enable row level security;
alter table public.meeting_notes enable row level security;
alter table public.tasks enable row level security;
alter table public.decisions enable row level security;
alter table public.broadcasts enable row level security;

-- Basic Read Policies (Authenticated & Service Role)
create policy "Allow read access for authenticated users on profiles" 
  on public.profiles for select using (true);

create policy "Allow read access for authenticated users on meetings" 
  on public.meetings for select using (true);

create policy "Allow all access on meetings for authenticated users" 
  on public.meetings for all using (true);

create policy "Allow all access on tasks for authenticated users" 
  on public.tasks for all using (true);

create policy "Allow all access on meeting_notes for authenticated users" 
  on public.meeting_notes for all using (true);

create policy "Allow read access on decisions for authenticated users" 
  on public.decisions for select using (true);

create policy "Allow all access on broadcasts for authenticated users" 
  on public.broadcasts for all using (true);

-- Trigger to auto-create profile on signup
create or replace function public.handle_new_user()
returns trigger as $$
begin
  insert into public.profiles (id, email, full_name, initials)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1)),
    upper(substring(coalesce(new.raw_user_meta_data->>'full_name', new.email), 1, 2))
  );
  return new;
end;
$$ language plpgsql security definer;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

