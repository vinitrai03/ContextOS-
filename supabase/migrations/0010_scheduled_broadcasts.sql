-- ============================================================
-- ContextOS 0010: Scheduled broadcasts support
-- ============================================================

alter table public.broadcasts
  add column if not exists scheduled_at timestamptz,
  add column if not exists recipients jsonb not null default '[]'::jsonb;

create index if not exists broadcasts_scheduled_idx
  on public.broadcasts (status, scheduled_at)
  where status = 'scheduled';
