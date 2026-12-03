-- ============================================================
-- ContextOS 0007: Waiting room admission status
-- ============================================================

alter table public.meeting_participants
  add column if not exists access_status text not null default 'admitted'
  check (access_status in ('pending', 'admitted', 'denied'));

create or replace function public.is_meeting_member(mid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from meetings where id = mid and host_id = auth.uid())
      or exists (select 1 from meeting_participants
                 where meeting_id = mid
                   and access_status = 'admitted'
                   and (user_id = auth.uid() or email = public.my_email()))
$$;
