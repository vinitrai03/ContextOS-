-- ============================================================
-- ContextOS 0009: RSVP / Collect replies for meetings
-- ============================================================

alter table public.meeting_participants
  add column if not exists rsvp text not null default 'pending'
  check (rsvp in ('pending', 'yes', 'no'));

update public.meeting_participants
set rsvp = 'yes'
where role = 'host' and rsvp = 'pending';
