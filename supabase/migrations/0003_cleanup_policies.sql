-- ============================================================
-- ContextOS 0003: remove leftover access rules + repair the sign-up trigger
-- Run AFTER 0002. Safe to run more than once.
-- ============================================================

-- 1. Show which old rules exist (for your information; the next block removes them)
select tablename, policyname from pg_policies
where schemaname = 'public' and policyname not like 'cx\_%';

-- 2. Remove every rule on our tables that 0002 didn't create.
--    Older setups left "allow everything" rules behind, and Postgres lets a row through
--    if ANY rule allows it, so these leaked data to every signed-in user.
do $$ declare r record; begin
  for r in select policyname, tablename from pg_policies
           where schemaname = 'public'
             and policyname not like 'cx\_%'
             and tablename in ('profiles','meetings','meeting_participants','meeting_notes','tasks',
                               'decisions','broadcasts','transcript_lines','chat_messages','live_items','email_log') loop
    execute format('drop policy %I on public.%I', r.policyname, r.tablename);
  end loop;
end $$;

-- 3. Re-create the trigger that makes a profile for every new account
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, full_name, initials, avatar_url)
  values (
    new.id,
    lower(new.email),
    coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1)),
    upper(substring(coalesce(new.raw_user_meta_data->>'full_name', new.email), 1, 2)),
    new.raw_user_meta_data->>'avatar_url'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 4. Profiles for any accounts that were made while the trigger was missing
insert into public.profiles (id, email, full_name, initials)
select u.id, lower(u.email),
       coalesce(u.raw_user_meta_data->>'full_name', split_part(u.email, '@', 1)),
       upper(substring(coalesce(u.raw_user_meta_data->>'full_name', u.email), 1, 2))
from auth.users u
where not exists (select 1 from public.profiles p where p.id = u.id)
on conflict do nothing;
